import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  DatabaseBackup,
  Download,
  FileJson,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { ClearDataDialog } from '@/modules/data-management/components/ClearDataDialog';
import { ImportDialog } from '@/modules/data-management/components/ImportDialog';
import { SyncPanel } from '@/modules/data-management/components/SyncPanel';
import { collectExportData } from '@/database/repositories/backup.repo';
import { importSampleRoadmap } from '@/database/seed';
import { useDataSummary } from '@/hooks/useDataSummary';
import { AI_ROADMAP_PROMPT } from '@/services/ai-prompt.template';
import {
  buildBackupFilename,
  buildBackupPayload,
  serializeBackup,
} from '@/services/import-export.service';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/date';
import { readStorageItem, STORAGE_KEYS, writeStorageItem } from '@/utils/storage';
import { getUserFacingError } from '@/utils/errors';

interface StorageInfo {
  supported: boolean;
  persisted: boolean;
  usage?: number;
  quota?: number;
}

async function readStorageInfo(): Promise<StorageInfo> {
  if (!navigator.storage?.persisted) {
    return { supported: false, persisted: false };
  }
  const persisted = await navigator.storage.persisted();
  let usage: number | undefined;
  let quota: number | undefined;
  if (navigator.storage.estimate) {
    try {
      const estimate = await navigator.storage.estimate();
      usage = estimate.usage;
      quota = estimate.quota;
    } catch {
      // 某些浏览器可能拒绝 estimate，忽略即可
    }
  }
  return { supported: true, persisted, usage, quota };
}

function formatBytes(value?: number): string {
  if (value === undefined) {
    return '';
  }
  if (value < 1024) {
    return `${value} B`;
  }
  const units = ['KB', 'MB', 'GB'];
  let size = value / 1024;
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[index]}`;
}

export default function DataManagementPage() {
  const { roadmaps, phases, tasks, notes, resources, projects, isLoading } = useDataSummary();
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() =>
    readStorageItem(STORAGE_KEYS.lastBackupAt),
  );
  const [exporting, setExporting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importingSample, setImportingSample] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [promptExpanded, setPromptExpanded] = useState(false);
  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
  const [requestingPersist, setRequestingPersist] = useState(false);

  useEffect(() => {
    let cancelled = false;
    readStorageInfo()
      .then((info) => {
        if (!cancelled) {
          setStorageInfo(info);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStorageInfo({ supported: false, persisted: false });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const countItems = [
    { label: '路线', value: roadmaps },
    { label: '阶段', value: phases },
    { label: '任务', value: tasks },
    { label: '笔记', value: notes },
    { label: '资料', value: resources },
    { label: '项目成果', value: projects },
  ];

  async function handleExport() {
    setExporting(true);
    try {
      const data = await collectExportData();
      const payload = buildBackupPayload(data);
      const filename = buildBackupFilename();
      const blob = new Blob([serializeBackup(payload)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      const now = new Date().toISOString();
      writeStorageItem(STORAGE_KEYS.lastBackupAt, now);
      setLastBackupAt(now);
      toast.success(`备份已导出：${filename}`);
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '导出备份失败，请重试'));
    } finally {
      setExporting(false);
    }
  }

  async function handleImportSample() {
    setImportingSample(true);
    try {
      const result = await importSampleRoadmap();
      toast.success(`示例路线已导入（${result.phaseCount} 个阶段、${result.taskCount} 个任务）`);
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '导入示例路线失败，请重试'));
    } finally {
      setImportingSample(false);
    }
  }

  async function handleCopyPrompt() {
    try {
      await navigator.clipboard.writeText(AI_ROADMAP_PROMPT);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      toast.success('AI Prompt 已复制到剪贴板');
    } catch (error) {
      console.error(error);
      setPromptExpanded(true);
      toast.error(getUserFacingError(error, '自动复制失败，已展开 Prompt，请手动选择复制'));
    }
  }

  async function handleRequestPersist() {
    if (!navigator.storage?.persist) {
      return;
    }
    setRequestingPersist(true);
    try {
      const granted = await navigator.storage.persist();
      setStorageInfo(await readStorageInfo());
      if (granted) {
        toast.success('已启用持久化存储');
      } else {
        toast.info('浏览器暂未授予持久化存储，数据仍会保存在本地');
      }
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '申请持久化存储失败，请重试'));
    } finally {
      setRequestingPersist(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">数据管理</h1>
        <p className="text-sm text-muted-foreground">
          所有学习数据仅保存在当前浏览器的 IndexedDB 中，建议定期导出 JSON 备份，或配置 S3 兼容存储同步到云端；手机端可在下方「手机配对」扫码免手输配置接入。
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DatabaseBackup className="size-4" />
              本地数据概览
            </CardTitle>
            <CardDescription>当前浏览器内存储的学习数据统计。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isLoading ? (
              <div className="grid grid-cols-3 gap-2">
                {countItems.map((item) => (
                  <div key={item.label} className="h-14 animate-pulse rounded-lg bg-muted/60" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {countItems.map((item) => (
                  <div key={item.label} className="rounded-lg border bg-muted/30 px-3 py-2">
                    <p className="text-xs text-muted-foreground">{item.label}</p>
                    <p className="text-lg font-semibold tabular-nums">{item.value}</p>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between gap-2 border-t pt-3 text-xs">
              <span className="text-muted-foreground">上次备份</span>
              <span>{lastBackupAt ? formatDateTime(lastBackupAt) : '尚未备份'}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HardDrive className="size-4" />
              存储与持久化
            </CardTitle>
            <CardDescription>查看浏览器是否承诺不自动清理本站点数据。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {storageInfo === null ? (
              <>
                <div className="h-5 w-2/3 animate-pulse rounded bg-muted" />
                <div className="h-5 w-1/2 animate-pulse rounded bg-muted" />
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">持久化存储</span>
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    {storageInfo.supported ? (
                      storageInfo.persisted ? (
                        <>
                          <ShieldCheck className="size-4 text-emerald-500" />
                          已启用
                        </>
                      ) : (
                        '未启用'
                      )
                    ) : (
                      '当前浏览器不支持'
                    )}
                  </span>
                </div>
                {storageInfo.usage !== undefined && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">已用空间</span>
                    <span className="tabular-nums">
                      {formatBytes(storageInfo.usage)}
                      {storageInfo.quota ? ` / ${formatBytes(storageInfo.quota)}` : ''}
                    </span>
                  </div>
                )}
                {storageInfo.supported && !storageInfo.persisted && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={requestingPersist}
                    onClick={() => void handleRequestPersist()}
                  >
                    {requestingPersist ? '申请中…' : '申请持久化存储'}
                  </Button>
                )}
                <p className="text-xs text-muted-foreground">
                  未启用持久化时，浏览器在磁盘空间紧张时可能清理本地数据；定期导出备份仍然是最稳妥的做法。
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Download className="size-4" />
              导出备份
            </CardTitle>
            <CardDescription>
              将全部路线、阶段、任务及扩展数据导出为一个 JSON 文件。
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">
              文件名格式：waymark-desk-backup-YYYYMMDD.json；导出成功后会自动更新备份提醒时间。
            </p>
            <Button onClick={() => void handleExport()} disabled={exporting}>
              <Download data-icon="inline-start" />
              {exporting ? '导出中…' : '导出 JSON 备份'}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileJson className="size-4" />
              导入数据
            </CardTitle>
            <CardDescription>支持全量备份覆盖恢复，以及 AI 树形 JSON 追加导入。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
              <li>
                全量备份（含 schemaVersion 与 data）会先校验结构与引用完整性，二次确认后覆盖现有数据。
              </li>
              <li>
                AI 树形路线（含 title 与 phases）校验通过后作为一条新路线追加，不影响现有路线。
              </li>
            </ul>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Upload data-icon="inline-start" />
              导入 JSON 数据
            </Button>
          </CardContent>
        </Card>
      </div>

      <SyncPanel onBackupUpdated={(at) => setLastBackupAt(at)} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="size-4" />
            AI 辅助生成路线
          </CardTitle>
          <CardDescription>
            复制内置 Prompt 发给任意大模型，让它输出符合导入格式的树形 JSON，再回到上方「导入数据」一键导入。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => void handleCopyPrompt()}>
              {copied ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
              {copied ? '已复制' : '复制 AI Prompt'}
            </Button>
            <Button
              variant="outline"
              aria-expanded={promptExpanded}
              onClick={() => setPromptExpanded((value) => !value)}
            >
              <ChevronDown className={cn('transition-transform', promptExpanded && 'rotate-180')} />
              {promptExpanded ? '收起 Prompt 模板' : '查看 Prompt 模板'}
            </Button>
          </div>
          {promptExpanded && (
            <pre className="max-h-80 overflow-auto rounded-lg border bg-muted/30 p-3 text-xs break-words whitespace-pre-wrap">
              {AI_ROADMAP_PROMPT}
            </pre>
          )}
          <p className="text-xs text-muted-foreground">
            使用提示：在 Prompt 末尾补充你的学习主题、当前基础与期望周期，生成效果会更好。
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>示例数据与清理</CardTitle>
          <CardDescription>重新导入官方示例路线，或清空当前浏览器中的全部学习数据。</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium">重新导入示例路线</p>
              <p className="text-xs text-muted-foreground">
                追加一条「AI 全栈工程师学习路线」示例，不影响现有数据。
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 self-start sm:self-auto"
              disabled={importingSample}
              onClick={() => void handleImportSample()}
            >
              <RefreshCw data-icon="inline-start" />
              {importingSample ? '导入中…' : '导入示例路线'}
            </Button>
          </div>
          <div className="flex flex-col gap-2 rounded-lg border border-destructive/30 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-destructive">清空全部本地数据</p>
              <p className="text-xs text-muted-foreground">
                删除全部路线、阶段、任务、笔记、资料与项目成果，需输入确认文字。
              </p>
            </div>
            <Button
              variant="destructive"
              size="sm"
              className="shrink-0 self-start sm:self-auto"
              onClick={() => setClearOpen(true)}
            >
              <Trash2 data-icon="inline-start" />
              清空本地数据
            </Button>
          </div>
        </CardContent>
      </Card>

      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />
      <ClearDataDialog
        open={clearOpen}
        onOpenChange={setClearOpen}
        onCleared={() => setLastBackupAt(null)}
      />
    </div>
  );
}
