import { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  PlugZap,
  Trash2,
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { collectExportData, restoreFullBackup } from '@/database/repositories/backup.repo';
import {
  buildBackupPayload,
  summarizeBackup,
} from '@/services/import-export.service';
import {
  DEFAULT_S3_PREFIX,
  checkUploadConflict,
  describeS3Error,
  downloadLatestBackup,
  normalizeS3Config,
  testS3Connection,
  uploadLatestBackup,
  validateS3Config,
  type RemoteBackup,
  type S3SyncConfig,
  type S3SyncState,
} from '@/services/s3-sync.service';
import { formatDateTime } from '@/utils/date';
import { STORAGE_KEYS, writeStorageItem } from '@/utils/storage';
import {
  clearS3Config,
  clearSyncState,
  loadS3Config,
  loadSyncState,
  saveS3Config,
  saveSyncState,
} from '@/utils/sync-storage';

interface SyncPanelProps {
  onBackupUpdated?: (at: string) => void;
}

interface ConflictInfo {
  remoteEtag: string | null;
  remoteExportedAt: string | null;
}

const EMPTY_CONFIG: S3SyncConfig = {
  endpoint: '',
  region: '',
  bucket: '',
  prefix: DEFAULT_S3_PREFIX,
  accessKey: '',
  secretKey: '',
};

function formatSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ['KB', 'MB'];
  let size = bytes / 1024;
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[index]}`;
}

function buildCorsSnippet(origin: string): string {
  return JSON.stringify(
    [
      {
        AllowedOrigins: [origin],
        AllowedMethods: ['GET', 'PUT', 'HEAD', 'DELETE'],
        AllowedHeaders: ['authorization', 'x-amz-*', 'content-type', 'if-match'],
        ExposeHeaders: ['ETag'],
        MaxAgeSeconds: 3600,
      },
    ],
    null,
    2,
  );
}

const IAM_POLICY_SNIPPET = JSON.stringify(
  {
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Action: ['s3:GetObject', 's3:PutObject', 's3:DeleteObject'],
        Resource: 'arn:aws:s3:::你的Bucket/waymark-desk/*',
      },
    ],
  },
  null,
  2,
);

/** S3 云同步面板：配置、测试连接、上传快照、从云端恢复（含冲突确认） */
export function SyncPanel({ onBackupUpdated }: SyncPanelProps) {
  const [config, setConfig] = useState<S3SyncConfig>(EMPTY_CONFIG);
  const [remember, setRemember] = useState(true);
  const [syncState, setSyncState] = useState<S3SyncState | null>(null);
  const [testing, setTesting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [conflict, setConflict] = useState<ConflictInfo | null>(null);
  const [pendingRestore, setPendingRestore] = useState<RemoteBackup | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const stored = loadS3Config();
    if (stored) {
      const { remember: storedRemember, ...rest } = stored;
      setConfig(rest);
      setRemember(storedRemember);
    }
    setSyncState(loadSyncState());
  }, []);

  const origin = typeof window === 'undefined' ? 'http://localhost:5173' : window.location.origin;
  const corsSnippet = buildCorsSnippet(origin);

  function updateField<K extends keyof S3SyncConfig>(key: K, value: string) {
    setConfig((prev) => ({ ...prev, [key]: value }));
  }

  function getValidatedConfig(): S3SyncConfig | null {
    const errors = validateS3Config(config);
    if (errors.length > 0) {
      toast.error(errors[0]);
      return null;
    }
    return normalizeS3Config(config);
  }

  function markSynced(etag: string | null, exportedAt: string) {
    const now = new Date().toISOString();
    const nextState: S3SyncState = {
      lastSyncedAt: now,
      lastEtag: etag,
      lastExportedAt: exportedAt,
    };
    saveSyncState(nextState);
    setSyncState(nextState);
    writeStorageItem(STORAGE_KEYS.lastBackupAt, now);
    onBackupUpdated?.(now);
  }

  function handleSave() {
    const normalized = getValidatedConfig();
    if (!normalized) {
      return;
    }
    setConfig(normalized);
    const saved = saveS3Config({ ...normalized, remember });
    if (!saved) {
      toast.error('保存配置失败：浏览器存储不可用');
      return;
    }
    toast.success(remember ? 'S3 配置已保存' : 'S3 配置已保存（仅本次会话有效）');
  }

  async function handleTest() {
    const normalized = getValidatedConfig();
    if (!normalized) {
      return;
    }
    setTesting(true);
    try {
      await testS3Connection(normalized);
      toast.success('连接成功：S3 配置与写入权限可用');
    } catch (error) {
      console.error(error);
      toast.error(describeS3Error(error, '连接失败，请检查网络与 CORS 配置'));
    } finally {
      setTesting(false);
    }
  }

  async function performUpload(
    normalized: S3SyncConfig,
    ifMatch: string | null,
    force: boolean,
  ): Promise<void> {
    const data = await collectExportData();
    const payload = buildBackupPayload(data);
    const result = await uploadLatestBackup(normalized, payload, { ifMatch });
    markSynced(result.etag, payload.exportedAt);
    toast.success(
      force
        ? `已用本地数据覆盖云端备份（${formatSize(result.size)}）`
        : `已上传到 S3（${formatSize(result.size)}）`,
    );
  }

  async function handleUpload() {
    const normalized = getValidatedConfig();
    if (!normalized) {
      return;
    }
    setUploading(true);
    try {
      const check = await checkUploadConflict(normalized, syncState);
      if (check.conflict) {
        setConflict({
          remoteEtag: check.remoteEtag,
          remoteExportedAt: check.remoteExportedAt,
        });
        return;
      }
      await performUpload(normalized, check.remoteEtag, false);
    } catch (error) {
      console.error(error);
      toast.error(describeS3Error(error, '上传失败，请检查网络或 CORS 配置'));
    } finally {
      setUploading(false);
    }
  }

  async function handleForceUpload() {
    if (!conflict) {
      return;
    }
    const normalized = getValidatedConfig();
    if (!normalized) {
      return;
    }
    setUploading(true);
    try {
      await performUpload(normalized, conflict.remoteEtag, true);
      setConflict(null);
    } catch (error) {
      console.error(error);
      toast.error(describeS3Error(error, '覆盖上传失败，请重试'));
      throw error;
    } finally {
      setUploading(false);
    }
  }

  async function handleFetchRemote() {
    const normalized = getValidatedConfig();
    if (!normalized) {
      return;
    }
    setRestoring(true);
    try {
      const remote = await downloadLatestBackup(normalized);
      if (!remote) {
        toast.info('云端暂无备份，请先上传一次');
        return;
      }
      setPendingRestore(remote);
    } catch (error) {
      console.error(error);
      toast.error(describeS3Error(error, '读取云端备份失败，请检查配置与网络'));
    } finally {
      setRestoring(false);
    }
  }

  async function handleConfirmRestore() {
    if (!pendingRestore) {
      return;
    }
    try {
      await restoreFullBackup(pendingRestore.payload);
      markSynced(pendingRestore.etag, pendingRestore.payload.exportedAt);
      setPendingRestore(null);
      toast.success('已从云端恢复全部数据');
    } catch (error) {
      console.error(error);
      toast.error('恢复失败：本地数据未被修改，请重试');
      throw error;
    }
  }

  function handleClear() {
    clearS3Config();
    clearSyncState();
    setConfig(EMPTY_CONFIG);
    setRemember(true);
    setSyncState(null);
    toast.success('已清除 S3 配置与同步记录');
  }

  async function handleCopyCors() {
    try {
      await navigator.clipboard.writeText(corsSnippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      toast.success('CORS 配置已复制');
    } catch (error) {
      console.error(error);
      toast.error('复制失败，请手动选择下方配置复制');
    }
  }

  const restoreSummary = pendingRestore ? summarizeBackup(pendingRestore.payload) : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Cloud className="size-4" />
          S3 云同步
        </CardTitle>
        <CardDescription>
          填写你自己的 S3 兼容存储（AWS S3 / Cloudflare R2 / MinIO 等），手动将全量备份上传到云端，或在新设备上从云端恢复。
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="s3-endpoint">Endpoint（选填）</Label>
            <Input
              id="s3-endpoint"
              value={config.endpoint}
              onChange={(event) => updateField('endpoint', event.target.value)}
              placeholder="https://s3.example.com（AWS 官方留空）"
              autoComplete="off"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s3-region">Region</Label>
            <Input
              id="s3-region"
              value={config.region}
              onChange={(event) => updateField('region', event.target.value)}
              placeholder="us-east-1（R2 填 auto）"
              autoComplete="off"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s3-bucket">Bucket</Label>
            <Input
              id="s3-bucket"
              value={config.bucket}
              onChange={(event) => updateField('bucket', event.target.value)}
              placeholder="my-waymark-backup"
              autoComplete="off"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s3-prefix">对象前缀（Prefix）</Label>
            <Input
              id="s3-prefix"
              value={config.prefix}
              onChange={(event) => updateField('prefix', event.target.value)}
              placeholder={DEFAULT_S3_PREFIX}
              autoComplete="off"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s3-access-key">Access Key</Label>
            <Input
              id="s3-access-key"
              value={config.accessKey}
              onChange={(event) => updateField('accessKey', event.target.value)}
              placeholder="AKIA..."
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="s3-secret-key">Secret Key</Label>
            <Input
              id="s3-secret-key"
              type="password"
              value={config.secretKey}
              onChange={(event) => updateField('secretKey', event.target.value)}
              placeholder="仅保存在当前浏览器"
              autoComplete="new-password"
              spellCheck={false}
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
          />
          记住配置与密钥（取消勾选则仅本次会话有效，关闭标签页后失效）
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleSave}>
            保存配置
          </Button>
          <Button variant="outline" size="sm" disabled={testing} onClick={() => void handleTest()}>
            <PlugZap data-icon="inline-start" />
            {testing ? '测试中…' : '测试连接'}
          </Button>
          <Button size="sm" disabled={uploading} onClick={() => void handleUpload()}>
            <CloudUpload data-icon="inline-start" />
            {uploading ? '上传中…' : '立即上传'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={restoring}
            onClick={() => void handleFetchRemote()}
          >
            <CloudDownload data-icon="inline-start" />
            {restoring ? '读取中…' : '从云端恢复'}
          </Button>
          <Button variant="ghost" size="sm" onClick={handleClear}>
            <Trash2 data-icon="inline-start" />
            清除配置
          </Button>
        </div>

        {syncState && (
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
            <span>上次同步：{formatDateTime(syncState.lastSyncedAt)}</span>
            {syncState.lastExportedAt && (
              <span>云端版本导出时间：{formatDateTime(syncState.lastExportedAt)}</span>
            )}
          </div>
        )}

        <p className="text-xs text-muted-foreground">
          上传会写入 <code>&lt;prefix&gt;/latest.json</code> 并保留{' '}
          <code>&lt;prefix&gt;/history/</code> 历史快照；恢复前会校验备份格式，确认后覆盖本地全部数据。
          多设备场景下若云端版本已被其他设备更新，上传时会先提示冲突，不会静默覆盖。
        </p>

        <details className="rounded-lg border bg-muted/30 p-3 text-xs">
          <summary className="cursor-pointer font-medium text-foreground">
            Bucket 需要怎么配置？（CORS 与最小权限）
          </summary>
          <div className="mt-3 space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  CORS 规则（已填入当前站点 Origin，粘贴到 Bucket 的 CORS 配置中）：
                </span>
                <Button variant="outline" size="sm" onClick={() => void handleCopyCors()}>
                  {copied ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
                  {copied ? '已复制' : '复制 CORS'}
                </Button>
              </div>
              <pre className="max-h-60 overflow-auto rounded-md border bg-background p-2 whitespace-pre-wrap break-all">
                {corsSnippet}
              </pre>
            </div>
            <div className="space-y-1.5">
              <span className="text-muted-foreground">
                建议为应用单独创建最小权限密钥（仅限该 Bucket 的 waymark-desk 前缀）：
              </span>
              <pre className="max-h-60 overflow-auto rounded-md border bg-background p-2 whitespace-pre-wrap break-all">
                {IAM_POLICY_SNIPPET}
              </pre>
            </div>
            <p className="text-muted-foreground">
              Access Key / Secret Key 保存在当前浏览器中，请勿在公共设备上勾选「记住配置与密钥」；Bucket 请保持私有读写。
            </p>
          </div>
        </details>
      </CardContent>

      <ConfirmDialog
        open={Boolean(conflict)}
        onOpenChange={(open) => {
          if (!open) {
            setConflict(null);
          }
        }}
        title="云端备份已更新，确认覆盖？"
        description={
          <div className="space-y-1.5">
            <p>云端版本与本地记录不一致，直接上传会覆盖云端较新的备份。</p>
            {conflict?.remoteExportedAt && (
              <p>云端版本导出时间：{formatDateTime(conflict.remoteExportedAt)}</p>
            )}
            <p>建议先点击「从云端恢复」查看云端数据，或先导出本地 JSON 备份再覆盖。</p>
          </div>
        }
        confirmLabel={uploading ? '覆盖中…' : '用本地覆盖云端'}
        cancelLabel="取消"
        onConfirm={handleForceUpload}
      />

      <ConfirmDialog
        open={Boolean(pendingRestore)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingRestore(null);
          }
        }}
        title="从云端恢复备份"
        description={
          <div className="space-y-1.5">
            {restoreSummary && (
              <>
                <p>云端版本导出时间：{formatDateTime(restoreSummary.exportedAt)}</p>
                <p>
                  包含：路线 {restoreSummary.roadmapCount}、阶段 {restoreSummary.phaseCount}、任务{' '}
                  {restoreSummary.taskCount}、笔记 {restoreSummary.noteCount}、资料{' '}
                  {restoreSummary.resourceCount}、成果 {restoreSummary.projectCount}
                </p>
              </>
            )}
            <p className="text-destructive">恢复会覆盖当前浏览器中的全部学习数据，且不可撤销。</p>
          </div>
        }
        confirmLabel="覆盖本地并恢复"
        cancelLabel="取消"
        onConfirm={handleConfirmRestore}
      />
    </Card>
  );
}
