import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { AlertTriangle, FileUp, ShieldAlert, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import {
  parseImportText,
  summarizeBackup,
  type ImportValidationResult,
} from '@/services/import-export.service';
import { importAiRoadmap, restoreFullBackup } from '@/database/repositories/backup.repo';
import type { FullBackupPayload } from '@/types/schemas';
import { formatDateTime } from '@/utils/date';
import { STORAGE_KEYS, writeStorageItem } from '@/utils/storage';
import { getUserFacingError } from '@/utils/errors';

const MAX_FILE_SIZE = 20 * 1024 * 1024;

export type ImportOutcome =
  | { format: 'backup' }
  | { format: 'ai'; roadmapId: string };

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 路线列表页入口仅允许 AI 树形路线；全量备份请前往数据管理页 */
  aiOnly?: boolean;
  onImported?: (outcome: ImportOutcome) => void;
}

type AiPayload = Extract<ImportValidationResult, { ok: true; format: 'ai' }>['payload'];

/**
 * 导入数据弹窗：支持上传文件或粘贴 JSON 文本，自动识别全量备份与 AI 树形路线。
 * 全量备份会在弹窗内二次确认「覆盖现有数据」后再执行事务恢复。
 */
export function ImportDialog({ open, onOpenChange, aiOnly = false, onImported }: ImportDialogProps) {
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [pendingBackup, setPendingBackup] = useState<FullBackupPayload | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setText('');
      setFileName(null);
      setErrors([]);
      setPendingBackup(null);
      setImporting(false);
    }
  }, [open]);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setErrors([
        `文件过大（${(file.size / 1024 / 1024).toFixed(1)} MB），最大支持 20 MB 的 JSON 文件。`,
      ]);
      return;
    }
    try {
      const content = await file.text();
      setText(content);
      setFileName(file.name);
      setErrors([]);
      setPendingBackup(null);
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '读取文件失败，请重试'));
    }
  }

  async function runAiImport(payload: AiPayload) {
    setImporting(true);
    try {
      const result = await importAiRoadmap(payload);
      writeStorageItem(STORAGE_KEYS.seedInitialized, 'true');
      toast.success(`已导入路线「${result.roadmap.title}」`, {
        description: `包含 ${result.phaseCount} 个阶段、${result.taskCount} 个任务。`,
      });
      onOpenChange(false);
      onImported?.({ format: 'ai', roadmapId: result.roadmap.id });
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '导入路线失败，请重试'));
    } finally {
      setImporting(false);
    }
  }

  function handleValidate() {
    const result = parseImportText(text);
    if (!result.ok) {
      setErrors(result.errors);
      setPendingBackup(null);
      return;
    }
    if (aiOnly && result.format === 'backup') {
      setErrors([
        '当前入口仅支持导入 AI 树形路线 JSON；如需恢复全量备份，请前往「数据管理」页。',
      ]);
      setPendingBackup(null);
      return;
    }
    setErrors([]);
    if (result.format === 'backup') {
      setPendingBackup(result.payload);
      return;
    }
    void runAiImport(result.payload);
  }

  async function handleConfirmBackup() {
    if (!pendingBackup || importing) {
      return;
    }
    setImporting(true);
    try {
      const summary = summarizeBackup(pendingBackup);
      await restoreFullBackup(pendingBackup);
      writeStorageItem(STORAGE_KEYS.seedInitialized, 'true');
      toast.success(
        `已从备份恢复 ${summary.roadmapCount} 条路线、${summary.taskCount} 个任务`,
      );
      onOpenChange(false);
      onImported?.({ format: 'backup' });
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '恢复备份失败，请重试'));
    } finally {
      setImporting(false);
    }
  }

  const backupSummary = pendingBackup ? summarizeBackup(pendingBackup) : null;
  const backupCounts = backupSummary
    ? [
        { label: '路线', value: backupSummary.roadmapCount },
        { label: '阶段', value: backupSummary.phaseCount },
        { label: '任务', value: backupSummary.taskCount },
        { label: '笔记', value: backupSummary.noteCount },
        { label: '资料', value: backupSummary.resourceCount },
        { label: '项目成果', value: backupSummary.projectCount },
      ]
    : [];

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!importing) {
          onOpenChange(next);
        }
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {pendingBackup && backupSummary ? (
          <>
            <DialogHeader>
              <DialogTitle>确认覆盖现有数据？</DialogTitle>
              <DialogDescription>
                导入全量备份会先清空当前浏览器中的全部学习数据，再写入备份内容。
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3">
              <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
                <p>此操作无法撤销，建议先返回导出一份当前数据作为保险。</p>
              </div>
              <dl className="space-y-2 rounded-lg border bg-muted/30 p-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">备份时间</dt>
                  <dd>{formatDateTime(backupSummary.exportedAt)}</dd>
                </div>
                <div className="grid grid-cols-3 gap-2 border-t pt-2">
                  {backupCounts.map((item) => (
                    <div key={item.label}>
                      <dt className="text-xs text-muted-foreground">{item.label}</dt>
                      <dd className="text-base font-semibold tabular-nums">{item.value}</dd>
                    </div>
                  ))}
                </div>
              </dl>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={importing}
                onClick={() => setPendingBackup(null)}
              >
                返回修改
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={importing}
                onClick={() => void handleConfirmBackup()}
              >
                {importing ? '导入中…' : '覆盖现有数据并导入'}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form
            className="space-y-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              handleValidate();
            }}
          >
            <DialogHeader>
              <DialogTitle>{aiOnly ? 'AI 导入学习路线' : '导入数据'}</DialogTitle>
              <DialogDescription>
                {aiOnly
                  ? '粘贴大模型生成的树形 JSON，校验通过后作为一条新路线追加导入。'
                  : '上传 JSON 文件或粘贴 JSON 文本，系统会自动识别「全量备份」或「AI 树形路线」。'}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={importing}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <FileUp data-icon="inline-start" />
                  选择 JSON 文件
                </Button>
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {fileName ? `已读取：${fileName}` : '或直接粘贴到下方文本框'}
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  aria-label="选择 JSON 文件"
                  onChange={(event) => void handleFileChange(event)}
                />
              </div>

              <Textarea
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  if (errors.length > 0) {
                    setErrors([]);
                  }
                }}
                rows={10}
                placeholder={
                  aiOnly
                    ? '粘贴 AI 返回的树形路线 JSON…'
                    : '粘贴全量备份或 AI 树形路线 JSON（支持 Markdown 代码块）…'
                }
                aria-label="导入 JSON 内容"
                className="max-h-[45vh] min-h-40 font-mono text-xs"
                disabled={importing}
              />

              {errors.length > 0 && (
                <div
                  role="alert"
                  className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive"
                >
                  <p className="flex items-center gap-1.5 font-medium">
                    <AlertTriangle className="size-3.5 shrink-0" />
                    校验未通过（{errors.length} 项）
                  </p>
                  <ul className="list-disc space-y-0.5 pl-4">
                    {errors.map((error, index) => (
                      <li key={`${error}-${index}`} className="break-words">
                        {error}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={importing}
                onClick={() => onOpenChange(false)}
              >
                取消
              </Button>
              <Button type="submit" disabled={importing || !text.trim()}>
                <Upload data-icon="inline-start" />
                {importing ? '导入中…' : aiOnly ? '校验并导入路线' : '校验并导入'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
