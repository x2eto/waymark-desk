import { useCallback, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, KeyRound, RefreshCw, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { AppLogo } from '@/components/common/AppLogo';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Badge } from '@/components/ui/badge';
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
import { Toaster } from '@/components/ui/sonner';
import { useTheme } from '@/app/providers/ThemeProvider';
import { applyRemoteRestore, backupLocalBeforeOverwrite } from '@/database/cloud-restore';
import { summarizeBackup } from '@/services/import-export.service';
import {
  describePairingError,
  decryptPairingConfig,
  isValidPairingPin,
  normalizePairingPin,
  parsePairingHash,
  PAIRING_PIN_LENGTH,
} from '@/services/pairing.service';
import {
  describeS3Error,
  downloadLatestBackup,
  type RemoteBackup,
  type S3SyncConfig,
} from '@/services/s3-sync.service';
import { saveS3Config } from '@/utils/sync-storage';
import { formatDateTime } from '@/utils/date';

type RemoteStatus = 'loading' | 'ready' | 'empty' | 'error';

/**
 * 手机配对页（/pair#p=<token>）：
 * 1. 输入电脑端显示的 6 位配对码，在浏览器本地解密并保存 S3 配置（角色=companion，单写端）
 * 2. 读取电脑端 latest.json 并展示摘要，确认后先把本机数据自动备份到云端历史，再覆盖本机
 */
export default function PairPage() {
  const navigate = useNavigate();
  const { resolvedTheme } = useTheme();
  const [token] = useState<string | null>(() => parsePairingHash(window.location.hash));
  const [pin, setPin] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [config, setConfig] = useState<S3SyncConfig | null>(null);
  const [remoteStatus, setRemoteStatus] = useState<RemoteStatus>('loading');
  const [remote, setRemote] = useState<RemoteBackup | null>(null);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [restored, setRestored] = useState(false);
  const [backupWarning, setBackupWarning] = useState<string | null>(null);

  const loadRemote = useCallback(async (cfg: S3SyncConfig) => {
    setRemoteStatus('loading');
    setRemoteError(null);
    try {
      // 手机端读取电脑端主备份：默认 primary 角色的 latest.json
      const fetched = await downloadLatestBackup(cfg);
      if (fetched) {
        setRemote(fetched);
        setRemoteStatus('ready');
      } else {
        setRemote(null);
        setRemoteStatus('empty');
      }
    } catch (error) {
      console.error(error);
      setRemote(null);
      setRemoteError(describeS3Error(error, '读取电脑端备份失败，请检查网络与 Bucket 的 CORS 配置'));
      setRemoteStatus('error');
    }
  }, []);

  async function handleUnlock(event: FormEvent) {
    event.preventDefault();
    if (!token) {
      return;
    }
    if (!isValidPairingPin(pin)) {
      setUnlockError(`请输入 ${PAIRING_PIN_LENGTH} 位数字配对码`);
      return;
    }
    setUnlocking(true);
    setUnlockError(null);
    try {
      const cfg = await decryptPairingConfig(token, pin);
      const saved = saveS3Config({ ...cfg, remember: true, role: 'companion' });
      if (!saved) {
        setUnlockError('浏览器存储不可用，无法保存配对配置；请关闭无痕模式或允许站点存储后重试');
        return;
      }
      // token 只在内存中使用，配对成功后从地址栏与历史记录中去掉
      window.history.replaceState(null, '', window.location.pathname);
      setConfig(cfg);
      toast.success('配对成功，已连接电脑端备份');
      void loadRemote(cfg);
    } catch (error) {
      console.error(error);
      setUnlockError(describePairingError(error, '配对失败，请确认配对码与二维码后重试'));
    } finally {
      setUnlocking(false);
    }
  }

  async function runRestore(activeConfig: S3SyncConfig, activeRemote: RemoteBackup) {
    // 覆盖前自动把本机现有数据写入云端历史快照（手机端写入 mobile/history/pre-restore-*.json）
    try {
      await backupLocalBeforeOverwrite(activeConfig, 'companion');
    } catch (error) {
      console.error(error);
      setBackupWarning(describeS3Error(error, '请检查网络、写入权限或 CORS 配置'));
      setConfirmOpen(false);
      return;
    }
    await performRestore(activeConfig, activeRemote);
  }

  async function performRestore(activeConfig: S3SyncConfig, activeRemote: RemoteBackup) {
    try {
      await applyRemoteRestore(activeRemote, { config: activeConfig, role: 'companion' });
      setConfirmOpen(false);
      setBackupWarning(null);
      setRestored(true);
      toast.success('已恢复电脑端备份');
    } catch (error) {
      console.error(error);
      toast.error('恢复失败：本机数据未被修改，请重试');
      throw error;
    }
  }

  async function handleForceRestore() {
    if (!config || !remote) {
      return;
    }
    await performRestore(config, remote);
  }

  const summary = remote ? summarizeBackup(remote.payload) : null;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10 text-foreground">
      <div className="w-full max-w-md space-y-4">
        <div className="flex flex-col items-center gap-2 text-center">
          <AppLogo className="size-10" />
          <h1 className="text-lg font-semibold tracking-tight">手机配对</h1>
          <p className="text-xs text-muted-foreground">
            扫描电脑端「数据管理 → 手机配对」的二维码即可进入本页，免手输 S3 配置查看并恢复学习数据。
          </p>
        </div>

        {!token ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">配对链接无效</CardTitle>
              <CardDescription>
                当前地址缺少配对数据，可能是复制链接时被截断了。
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">
                请回到电脑端打开「数据管理 → S3 云同步 → 手机配对」，重新生成二维码或复制完整链接。
              </p>
              <Button variant="outline" size="sm" asChild>
                <Link to="/data">前往数据管理</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Smartphone className="size-4" />
                {restored ? '恢复完成' : config ? '已连接电脑端备份' : '输入配对码'}
                <Badge variant="outline">单写端</Badge>
              </CardTitle>
              <CardDescription>
                {restored
                  ? '电脑端的学习数据已恢复到本机，可以正常查看与打卡。'
                  : config
                    ? `Bucket：${config.bucket} · 前缀：${config.prefix}`
                    : '配对码在电脑端「手机配对」区块显示，手机端只在本机解密并保存配置。'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {!config && (
                <form className="space-y-3" onSubmit={(event) => void handleUnlock(event)}>
                  <div className="space-y-1.5">
                    <Label htmlFor="pair-pin">配对码（6 位数字）</Label>
                    <Input
                      id="pair-pin"
                      value={pin}
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={PAIRING_PIN_LENGTH}
                      autoFocus
                      onChange={(event) => setPin(normalizePairingPin(event.target.value))}
                      placeholder="电脑端显示的 6 位数字"
                      className="font-mono tracking-[0.3em]"
                    />
                  </div>
                  {unlockError && (
                    <p role="alert" className="text-xs text-destructive">
                      {unlockError}
                    </p>
                  )}
                  <Button type="submit" disabled={unlocking} className="w-full">
                    <KeyRound data-icon="inline-start" />
                    {unlocking ? '验证中…' : '解锁并连接'}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    配对后本机将作为「手机端（单写端）」运行：上传会写入独立的{' '}
                    <code>mobile/</code> 目录，不会覆盖电脑端备份；覆盖本机前会自动把本机数据备份到云端历史。
                  </p>
                </form>
              )}

              {config && !restored && remoteStatus === 'loading' && (
                <p className="text-sm text-muted-foreground">正在读取电脑端备份…</p>
              )}

              {config && !restored && remoteStatus === 'empty' && (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    配对已成功，但电脑端还没有上传过备份。请先在电脑端「数据管理 → S3
                    云同步」点击「立即上传」，再回到这里重试。
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={() => void loadRemote(config)}>
                      <RefreshCw data-icon="inline-start" />
                      重新检查
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => navigate('/')}>
                      先进入应用
                    </Button>
                  </div>
                </div>
              )}

              {config && !restored && remoteStatus === 'error' && (
                <div className="space-y-3">
                  <p role="alert" className="text-xs text-destructive">
                    {remoteError}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={() => void loadRemote(config)}>
                      <RefreshCw data-icon="inline-start" />
                      重试
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => navigate('/')}>
                      先进入应用
                    </Button>
                  </div>
                </div>
              )}

              {config && !restored && remoteStatus === 'ready' && remote && summary && (
                <div className="space-y-3">
                  <div className="space-y-1 rounded-lg border bg-muted/30 p-3 text-xs">
                    <p className="text-muted-foreground">
                      电脑端备份导出时间：{formatDateTime(summary.exportedAt)}
                    </p>
                    <p className="text-muted-foreground">
                      包含：路线 {summary.roadmapCount}、阶段 {summary.phaseCount}、任务{' '}
                      {summary.taskCount}、笔记 {summary.noteCount}、资料 {summary.resourceCount}
                      、成果 {summary.projectCount}
                    </p>
                  </div>
                  <p className="text-xs text-destructive">
                    恢复会覆盖本机当前的全部学习数据；恢复前会自动把本机现有数据备份到云端历史（{' '}
                    <code>mobile/history/pre-restore-*.json</code>）。
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => setConfirmOpen(true)}>恢复电脑端备份</Button>
                    <Button variant="ghost" onClick={() => navigate('/')}>
                      稍后再说，先进入应用
                    </Button>
                  </div>
                </div>
              )}

              {restored && summary && (
                <div className="space-y-3">
                  <p className="flex items-center gap-2 text-sm">
                    <CheckCircle2 className="size-4 text-emerald-500" />
                    已恢复电脑端备份（{formatDateTime(summary.exportedAt)}）
                  </p>
                  <p className="text-xs text-muted-foreground">
                    包含：路线 {summary.roadmapCount}、阶段 {summary.phaseCount}、任务{' '}
                    {summary.taskCount}、笔记 {summary.noteCount}、资料 {summary.resourceCount}
                    、成果 {summary.projectCount}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    本机现为「手机端（单写端）」：打卡等修改只保存在本机，在「数据管理 → S3
                    云同步」点击「立即上传」会写入 <code>mobile/latest.json</code>，不会覆盖电脑端备份。
                  </p>
                  <Button className="w-full" onClick={() => navigate('/')}>
                    进入应用
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="从电脑端恢复备份"
        description={
          <div className="space-y-1.5">
            {summary && (
              <p>
                电脑端备份导出时间：{formatDateTime(summary.exportedAt)}；包含路线{' '}
                {summary.roadmapCount}、任务 {summary.taskCount}。
              </p>
            )}
            <p className="text-destructive">恢复会覆盖本机当前的全部学习数据。</p>
            <p>恢复前会自动把本机现有数据备份到云端历史（mobile/history/pre-restore-*.json）。</p>
          </div>
        }
        confirmLabel="覆盖本机并恢复"
        cancelLabel="取消"
        onConfirm={async () => {
          if (config && remote) {
            await runRestore(config, remote);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(backupWarning)}
        onOpenChange={(open) => {
          if (!open) {
            setBackupWarning(null);
          }
        }}
        title="覆盖前自动备份失败"
        description={
          <div className="space-y-1.5">
            <p>未能把本机当前数据写入云端历史快照：{backupWarning}</p>
            <p className="text-destructive">
              继续恢复会直接覆盖本机数据，且无法从云端历史回滚；建议先取消并导出 JSON 备份。
            </p>
          </div>
        }
        confirmLabel="仍要覆盖"
        cancelLabel="取消"
        onConfirm={handleForceRestore}
      />

      <Toaster theme={resolvedTheme} />
    </div>
  );
}
