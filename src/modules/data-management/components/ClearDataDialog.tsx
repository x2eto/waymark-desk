import { useEffect, useState } from 'react';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { clearAllData } from '@/database/repositories/backup.repo';
import { removeStorageItem, STORAGE_KEYS, writeStorageItem } from '@/utils/storage';
import { getUserFacingError } from '@/utils/errors';

const CONFIRM_TEXT = '清空';

interface ClearDataDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCleared?: () => void;
}

/** 清空全部本地数据：需要输入确认文字后才允许执行 */
export function ClearDataDialog({ open, onOpenChange, onCleared }: ClearDataDialogProps) {
  const [confirmText, setConfirmText] = useState('');
  const [clearing, setClearing] = useState(false);
  const canClear = confirmText.trim() === CONFIRM_TEXT;

  useEffect(() => {
    if (open) {
      setConfirmText('');
      setClearing(false);
    }
  }, [open]);

  async function handleClear() {
    if (!canClear || clearing) {
      return;
    }
    setClearing(true);
    try {
      await clearAllData();
      // 防止刷新后再次自动注入示例路线；同时清除备份时间
      writeStorageItem(STORAGE_KEYS.seedInitialized, 'true');
      removeStorageItem(STORAGE_KEYS.lastBackupAt);
      toast.success('本地数据已清空');
      onOpenChange(false);
      onCleared?.();
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '清空数据失败，请重试'));
    } finally {
      setClearing(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !clearing && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>清空全部本地数据？</DialogTitle>
          <DialogDescription>
            将永久删除当前浏览器中的全部路线、阶段、任务、笔记、资料与项目成果，且刷新后不会重新注入示例路线。此操作无法撤销。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <Label htmlFor="clear-data-confirm">请输入「{CONFIRM_TEXT}」以确认</Label>
          <Input
            id="clear-data-confirm"
            value={confirmText}
            onChange={(event) => setConfirmText(event.target.value)}
            placeholder={CONFIRM_TEXT}
            autoComplete="off"
            disabled={clearing}
          />
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={clearing}
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={!canClear || clearing}
            onClick={() => void handleClear()}
          >
            {clearing ? '清空中…' : '确认清空'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
