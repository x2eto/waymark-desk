import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DatabaseBackup } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatDate, getBackupStatus } from '@/utils/date';
import { readStorageItem, STORAGE_KEYS } from '@/utils/storage';

export function BackupReminderBanner() {
  const [lastBackupAt] = useState(() => readStorageItem(STORAGE_KEYS.lastBackupAt));
  const status = getBackupStatus(lastBackupAt);

  if (!status.isOverdue) {
    return null;
  }

  const message =
    status.lastBackupAt && status.daysSince !== null
      ? `距离上次备份已过去 ${status.daysSince} 天（上次：${formatDate(status.lastBackupAt)}），建议尽快导出 JSON 备份学习数据。`
      : '你还没有备份过学习数据。数据仅保存在当前浏览器中，建议导出 JSON 备份以防丢失。';

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <DatabaseBackup className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
      <Button asChild variant="outline" size="sm" className="shrink-0 self-start sm:self-auto">
        <Link to="/data">立即备份</Link>
      </Button>
    </div>
  );
}
