import { useState } from 'react';
import { Check, Copy, QrCode, RefreshCw, Smartphone } from 'lucide-react';
import qrcode from 'qrcode-generator';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  buildPairingLink,
  describePairingError,
  encryptPairingConfig,
  generatePairingPin,
  isValidPairingPin,
  normalizePairingPin,
  PAIRING_PIN_LENGTH,
} from '@/services/pairing.service';
import { summarizeBackup } from '@/services/import-export.service';
import {
  describeS3Error,
  downloadLatestBackup,
  normalizeS3Config,
  validateS3Config,
  type RemoteBackup,
  type S3SyncConfig,
} from '@/services/s3-sync.service';
import { formatDateTime } from '@/utils/date';

interface PhonePairingSectionProps {
  /** 表单当前值（未保存也可生成配对码） */
  config: S3SyncConfig;
  /** 电脑端请求用手机快照替换本机（确认与覆盖前备份由父组件处理） */
  onAdoptCompanion: (remote: RemoteBackup) => void;
}

interface PairingQr {
  url: string;
  svg: string;
  pin: string;
}

/**
 * 电脑端「手机配对」区块：
 * - 把当前 S3 配置用 6 位配对码加密后生成二维码 / 链接，手机扫码即可免手输配置接入
 * - 提供「手机端快照」检查入口，用于把手机端（mobile/latest.json）的打卡结果带回电脑端
 */
export function PhonePairingSection({ config, onAdoptCompanion }: PhonePairingSectionProps) {
  const [pin, setPin] = useState(() => generatePairingPin());
  const [generating, setGenerating] = useState(false);
  const [pairing, setPairing] = useState<PairingQr | null>(null);
  const [copied, setCopied] = useState(false);
  const [checking, setChecking] = useState(false);
  const [companionRemote, setCompanionRemote] = useState<RemoteBackup | null | undefined>(undefined);
  const [companionError, setCompanionError] = useState<string | null>(null);

  function handleRandomPin() {
    setPin(generatePairingPin());
    setPairing(null);
  }

  async function handleGenerate() {
    if (!isValidPairingPin(pin)) {
      toast.error(`配对码必须是 ${PAIRING_PIN_LENGTH} 位数字`);
      return;
    }
    const errors = validateS3Config(config);
    if (errors.length > 0) {
      toast.error(errors[0]);
      return;
    }
    setGenerating(true);
    try {
      const token = await encryptPairingConfig(config, pin);
      const url = buildPairingLink(window.location.origin, token);
      const qr = qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      setPairing({ url, svg: qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true }), pin });
      setCopied(false);
    } catch (error) {
      console.error(error);
      toast.error(describePairingError(error, '生成配对二维码失败，请重试'));
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopyLink() {
    if (!pairing) {
      return;
    }
    try {
      await navigator.clipboard.writeText(pairing.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      toast.success('配对链接已复制');
    } catch (error) {
      console.error(error);
      toast.error('复制失败，请手动选择链接复制');
    }
  }

  async function handleCheckCompanion() {
    const errors = validateS3Config(config);
    if (errors.length > 0) {
      toast.error(errors[0]);
      return;
    }
    setChecking(true);
    setCompanionError(null);
    try {
      const remote = await downloadLatestBackup(normalizeS3Config(config), { role: 'companion' });
      setCompanionRemote(remote);
    } catch (error) {
      console.error(error);
      setCompanionError(describeS3Error(error, '读取手机端快照失败，请检查网络、配置或 CORS 规则'));
    } finally {
      setChecking(false);
    }
  }

  const companionSummary = companionRemote ? summarizeBackup(companionRemote.payload) : null;

  return (
    <div className="space-y-4 border-t pt-4">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="flex items-center gap-2 text-sm font-medium">
            <Smartphone className="size-4" />
            手机配对
          </h3>
          <Badge variant="secondary">免手输 S3 配置</Badge>
          <Badge variant="outline">单写端</Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          用手机相机扫描下方二维码，输入 6 位配对码即可在手机端自动填入当前 S3
          配置并恢复电脑端最新备份；密钥仅在二维码中加密传输、手机浏览器本地解密，不会上传服务器。
          单写端约定：手机端上传写入独立的 <code>mobile/</code> 目录，不会覆盖电脑端备份；同一时间只在一端修改。
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1.5">
            <Label htmlFor="pairing-pin">配对码（6 位数字）</Label>
            <Input
              id="pairing-pin"
              value={pin}
              inputMode="numeric"
              maxLength={PAIRING_PIN_LENGTH}
              autoComplete="off"
              onChange={(event) => setPin(normalizePairingPin(event.target.value))}
              className="w-36 font-mono tracking-[0.3em]"
            />
          </div>
          <Button variant="outline" size="sm" onClick={handleRandomPin}>
            随机
          </Button>
          <Button size="sm" disabled={generating} onClick={() => void handleGenerate()}>
            <QrCode data-icon="inline-start" />
            {generating ? '生成中…' : '生成配对二维码'}
          </Button>
        </div>

        {pairing && (
          <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-3 sm:flex-row sm:items-start">
            <div
              role="img"
              aria-label="配对二维码"
              className="w-40 shrink-0 self-center rounded-lg bg-white p-2 [&>svg]:block [&>svg]:h-auto [&>svg]:w-full sm:self-start"
              // 二维码 SVG 由本地 qrcode-generator 根据当前站点 origin + token 生成，不含外部输入
              dangerouslySetInnerHTML={{ __html: pairing.svg }}
            />
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-xs text-muted-foreground">
                手机扫码（或复制链接在手机浏览器打开），输入配对码{' '}
                <span className="font-mono font-medium tracking-widest text-foreground">
                  {pairing.pin}
                </span>{' '}
                完成配对，即可恢复本机备份。
              </p>
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  aria-label="配对链接"
                  value={pairing.url}
                  className="h-8 min-w-0 flex-1 text-xs"
                  onFocus={(event) => event.currentTarget.select()}
                />
                <Button variant="outline" size="sm" onClick={() => void handleCopyLink()}>
                  {copied ? <Check data-icon="inline-start" /> : <Copy data-icon="inline-start" />}
                  {copied ? '已复制' : '复制'}
                </Button>
              </div>
              <p className="text-xs text-amber-600 dark:text-amber-400">
                二维码包含加密后的 S3 密钥，请勿截图外传；用完后可在手机端「清除配置」，或点「随机」更换配对码重新生成。
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <p className="text-sm font-medium">手机端快照</p>
            <p className="text-xs text-muted-foreground">
              手机端上传的备份位于 <code>&lt;prefix&gt;/mobile/latest.json</code>
              ；采用前会自动把本机现有数据备份到云端历史，再覆盖本机。
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={checking}
            onClick={() => void handleCheckCompanion()}
          >
            <RefreshCw data-icon="inline-start" />
            {checking ? '检查中…' : '检查手机端快照'}
          </Button>
        </div>
        {companionError && <p className="text-xs text-destructive">{companionError}</p>}
        {companionRemote === null && (
          <p className="text-xs text-muted-foreground">未发现手机端上传的快照。</p>
        )}
        {companionRemote && companionSummary && (
          <div className="space-y-2 border-t pt-2">
            <p className="text-xs text-muted-foreground">
              手机端快照导出时间：{formatDateTime(companionSummary.exportedAt)}
            </p>
            <p className="text-xs text-muted-foreground">
              包含：路线 {companionSummary.roadmapCount}、阶段 {companionSummary.phaseCount}、任务{' '}
              {companionSummary.taskCount}、笔记 {companionSummary.noteCount}、资料{' '}
              {companionSummary.resourceCount}、成果 {companionSummary.projectCount}
            </p>
            <Button size="sm" onClick={() => onAdoptCompanion(companionRemote)}>
              用手机快照替换本机
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
