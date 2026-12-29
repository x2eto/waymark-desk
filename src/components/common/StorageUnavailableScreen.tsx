import { AlertOctagon, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { StorageHealthFailure } from '@/database/storage-health';

interface StorageUnavailableScreenProps {
  status: StorageHealthFailure;
}

/** 启动阶段发现 IndexedDB 不可用时的全屏降级页，避免应用白屏或无限加载 */
export function StorageUnavailableScreen({ status }: StorageUnavailableScreenProps) {
  return (
    <div
      role="alert"
      className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12 text-center text-foreground"
    >
      <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <AlertOctagon className="size-6" />
      </div>
      <h1 className="text-lg font-semibold">本地存储不可用</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">{status.message}</p>
      <p className="mt-1 max-w-md text-xs text-muted-foreground">
        Waymark Desk 的数据全部保存在浏览器本地（IndexedDB），无法使用本地存储时应用无法可靠运行。
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <Button type="button" size="sm" onClick={() => window.location.reload()}>
          <RefreshCw data-icon="inline-start" />
          刷新重试
        </Button>
      </div>
      <p className="mt-6 text-[11px] text-muted-foreground">
        错误类型：{status.reason === 'unsupported' ? '浏览器不支持' : status.reason === 'timeout' ? '打开超时' : '打开失败'}
      </p>
    </div>
  );
}
