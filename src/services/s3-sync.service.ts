import { AwsV4Signer } from 'aws4fetch';
import { parseImportText } from '@/services/import-export.service';
import type { FullBackupPayload } from '@/types/schemas';

/**
 * S3 兼容存储同步（一期）纯服务：
 * - 浏览器直连 S3，使用 SigV4 签名（aws4fetch，约 3KB）
 * - 全量备份 JSON 快照：<prefix>/latest.json + <prefix>/history/<exportedAt>.json
 * - 单写端约定：配对的手机端写入 <prefix>/mobile/latest.json 与 mobile/history/，不覆盖电脑端备份
 * - 覆盖本地数据前可写入 pre-restore-* 历史快照（自动备份）
 * - 通过 ETag（If-Match）与云端 exportedAt 判定并发冲突
 * 不依赖 React / DOM，便于 Vitest 单测；网络调用可通过 deps.fetchImpl 注入。
 */

export interface S3SyncConfig {
  /** 自定义 S3 兼容 Endpoint；AWS 官方留空 */
  endpoint: string;
  region: string;
  bucket: string;
  /** 对象前缀，默认 waymark-desk */
  prefix: string;
  accessKey: string;
  secretKey: string;
}

/** 单写端角色：primary=电脑端（自己配置），companion=通过配对二维码接入的手机端 */
export type SyncRole = 'primary' | 'companion';

export interface S3SyncState {
  lastSyncedAt: string;
  /** 最近一次成功上传/恢复后云端的 ETag（已去掉引号） */
  lastEtag: string | null;
  /** 最近一次与本地对齐的备份 exportedAt */
  lastExportedAt: string | null;
}

export type S3SyncErrorCode =
  | 'CONFIG'
  | 'AUTH'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'NETWORK'
  | 'SERVER'
  | 'HTTP'
  | 'VALIDATION';

export class S3SyncError extends Error {
  readonly code: S3SyncErrorCode;
  readonly status?: number;

  constructor(code: S3SyncErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'S3SyncError';
    this.code = code;
    this.status = status;
  }
}

export interface S3SyncDeps {
  fetchImpl?: (request: Request) => Promise<Response>;
  /** 读写角色，默认 primary；companion 使用 mobile/ 独立目录，避免覆盖电脑端备份 */
  role?: SyncRole;
}

export interface RemoteHead {
  exists: boolean;
  etag: string | null;
}

export interface RemoteBackup {
  payload: FullBackupPayload;
  etag: string | null;
  size: number;
}

export interface UploadBackupResult {
  etag: string | null;
  exportedAt: string;
  size: number;
}

export interface UploadConflictResult {
  conflict: boolean;
  remoteEtag: string | null;
  remoteExportedAt: string | null;
}

export const DEFAULT_S3_PREFIX = 'waymark-desk';
const LATEST_FILE = 'latest.json';
const PROBE_FILE = '.waymark-probe';
const COMPANION_DIR = 'mobile';
const PRE_RESTORE_FILE_PREFIX = 'pre-restore-';

/** 规范化配置：去首尾空白、默认前缀、去掉前缀首尾斜杠 */
export function normalizeS3Config(config: S3SyncConfig): S3SyncConfig {
  const prefix = config.prefix.trim().replace(/^\/+|\/+$/g, '') || DEFAULT_S3_PREFIX;
  return {
    endpoint: config.endpoint.trim().replace(/\/+$/, ''),
    region: config.region.trim(),
    bucket: config.bucket.trim(),
    prefix,
    accessKey: config.accessKey.trim(),
    secretKey: config.secretKey.trim(),
  };
}

/** 校验配置，返回中文错误列表；为空表示通过 */
export function validateS3Config(config: S3SyncConfig): string[] {
  const errors: string[] = [];
  if (!config.bucket.trim()) {
    errors.push('请填写 Bucket 名称');
  } else if (/[\\/]/.test(config.bucket.trim())) {
    errors.push('Bucket 名称不能包含斜杠');
  }
  if (!config.region.trim()) {
    errors.push('请填写 Region（Cloudflare R2 填 auto）');
  }
  if (!config.accessKey.trim()) {
    errors.push('请填写 Access Key');
  }
  if (!config.secretKey.trim()) {
    errors.push('请填写 Secret Key');
  }
  const endpoint = config.endpoint.trim();
  if (endpoint) {
    try {
      const url = new URL(endpoint);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        errors.push('Endpoint 需以 http:// 或 https:// 开头');
      }
    } catch {
      errors.push('Endpoint 格式不正确，应形如 https://s3.example.com');
    }
  }
  return errors;
}

function encodeKey(key: string): string {
  return key
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function normalizePrefix(prefix: string): string {
  return prefix.trim().replace(/^\/+|\/+$/g, '') || DEFAULT_S3_PREFIX;
}

/** 角色对应的对象目录：手机端（companion）统一写入 <prefix>/mobile/ 下，单写端互不覆盖 */
function roleBase(prefix: string, role: SyncRole): string {
  const base = normalizePrefix(prefix);
  return role === 'companion' ? `${base}/${COMPANION_DIR}` : base;
}

function stamp(exportedAt: string): string {
  return exportedAt.replace(/[:.]/g, '-');
}

export function buildLatestKey(prefix: string, role: SyncRole = 'primary'): string {
  return `${roleBase(prefix, role)}/${LATEST_FILE}`;
}

export function buildHistoryKey(
  prefix: string,
  exportedAt: string,
  role: SyncRole = 'primary',
): string {
  return `${roleBase(prefix, role)}/history/${stamp(exportedAt)}.json`;
}

/** 覆盖本地数据前的自动历史备份对象键（与普通历史快照区分） */
export function buildPreRestoreBackupKey(
  prefix: string,
  exportedAt: string,
  role: SyncRole = 'primary',
): string {
  return `${roleBase(prefix, role)}/history/${PRE_RESTORE_FILE_PREFIX}${stamp(exportedAt)}.json`;
}

/**
 * 对象 URL：
 * - 填了自定义 Endpoint → path-style：<endpoint>/<bucket>/<key>（兼容 MinIO / R2 / 多数兼容服务）
 * - 留空（AWS 官方）→ virtual-hosted：https://<bucket>.s3.<region>.amazonaws.com/<key>
 */
export function buildObjectUrl(config: S3SyncConfig, key: string): string {
  const normalized = normalizeS3Config(config);
  if (normalized.endpoint) {
    return `${normalized.endpoint}/${encodeURIComponent(normalized.bucket)}/${encodeKey(key)}`;
  }
  return `https://${normalized.bucket}.s3.${normalized.region}.amazonaws.com/${encodeKey(key)}`;
}

/** 去掉 W/ 前缀与首尾引号，便于比较；发请求时再补回引号 */
export function normalizeEtag(etag: string | null | undefined): string | null {
  if (!etag) {
    return null;
  }
  const cleaned = etag.trim().replace(/^W\//, '').replace(/^"|"$/g, '');
  return cleaned || null;
}

function formatIfMatch(etag: string): string {
  const normalized = normalizeEtag(etag) ?? etag;
  return `"${normalized}"`;
}

async function mapErrorResponse(response: Response, action: string): Promise<never> {
  const { status } = response;
  if (status === 412) {
    throw new S3SyncError('CONFLICT', '云端备份已被其他设备更新，请确认后再决定是否覆盖。', status);
  }
  if (status === 401 || status === 403) {
    throw new S3SyncError(
      'AUTH',
      'S3 鉴权失败（403）：请检查 Access Key / Secret Key、Region 以及 Bucket 读写权限。',
      status,
    );
  }
  if (status === 404) {
    throw new S3SyncError('NOT_FOUND', '未找到目标 Bucket 或对象（404）：请检查 Bucket 名称与 Endpoint。', status);
  }
  if (status >= 500) {
    throw new S3SyncError('SERVER', `S3 服务暂时不可用（HTTP ${status}），请稍后重试。`, status);
  }
  throw new S3SyncError('HTTP', `${action}失败（HTTP ${status}）。`, status);
}

async function sendSigned(
  config: S3SyncConfig,
  init: { method: string; key: string; headers?: Record<string, string>; body?: string },
  deps: S3SyncDeps,
): Promise<Response> {
  const normalized = normalizeS3Config(config);
  const signer = new AwsV4Signer({
    method: init.method,
    url: buildObjectUrl(normalized, init.key),
    headers: init.headers,
    body: init.body ?? null,
    accessKeyId: normalized.accessKey,
    secretAccessKey: normalized.secretKey,
    service: 's3',
    region: normalized.region || 'us-east-1',
  });
  const signed = await signer.sign();
  const request = new Request(signed.url, {
    method: signed.method,
    headers: signed.headers,
    body: init.body ?? undefined,
  });
  const fetchImpl = deps.fetchImpl ?? ((input: Request) => fetch(input));
  try {
    return await fetchImpl(request);
  } catch (error) {
    console.error(error);
    throw new S3SyncError(
      'NETWORK',
      '无法连接 S3：请检查网络与 Endpoint，并确认 Bucket 已配置允许本站点跨域的 CORS 规则。',
    );
  }
}

/** 测试连接：向 <prefix>/.waymark-probe 写入探针后尽力删除，用于同时验证凭据、桶与写权限 */
export async function testS3Connection(config: S3SyncConfig, deps: S3SyncDeps = {}): Promise<void> {
  const errors = validateS3Config(config);
  if (errors.length > 0) {
    throw new S3SyncError('CONFIG', errors.join('；'));
  }
  const normalized = normalizeS3Config(config);
  const probeKey = `${normalized.prefix}/${PROBE_FILE}`;
  const response = await sendSigned(
    normalized,
    {
      method: 'PUT',
      key: probeKey,
      headers: { 'content-type': 'text/plain' },
      body: 'waymark-desk probe',
    },
    deps,
  );
  if (!response.ok) {
    await mapErrorResponse(response, '连接测试');
  }
  try {
    await sendSigned(normalized, { method: 'DELETE', key: probeKey }, deps);
  } catch {
    // 删除探针失败不影响连接成功的结论
  }
}

/** 查询云端 latest.json 是否存在及其 ETag（CORS 未暴露 ETag 时为 null） */
export async function headLatestBackup(config: S3SyncConfig, deps: S3SyncDeps = {}): Promise<RemoteHead> {
  const normalized = normalizeS3Config(config);
  const response = await sendSigned(
    normalized,
    { method: 'HEAD', key: buildLatestKey(normalized.prefix, deps.role ?? 'primary') },
    deps,
  );
  if (response.status === 404) {
    return { exists: false, etag: null };
  }
  if (!response.ok) {
    await mapErrorResponse(response, '检查云端备份');
  }
  return { exists: true, etag: normalizeEtag(response.headers.get('etag')) };
}

/** 下载并校验云端 latest.json；不存在返回 null，格式不合法抛 VALIDATION */
export async function downloadLatestBackup(
  config: S3SyncConfig,
  deps: S3SyncDeps = {},
): Promise<RemoteBackup | null> {
  const normalized = normalizeS3Config(config);
  const response = await sendSigned(
    normalized,
    { method: 'GET', key: buildLatestKey(normalized.prefix, deps.role ?? 'primary') },
    deps,
  );
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    await mapErrorResponse(response, '下载云端备份');
  }
  const text = await response.text();
  const parsed = parseImportText(text);
  if (!parsed.ok) {
    throw new S3SyncError('VALIDATION', `云端备份校验失败：${parsed.errors.join('；')}`);
  }
  if (parsed.format !== 'backup') {
    throw new S3SyncError('VALIDATION', '云端对象不是 Waymark Desk 全量备份格式。');
  }
  return {
    payload: parsed.payload,
    etag: normalizeEtag(response.headers.get('etag')),
    size: new TextEncoder().encode(text).length,
  };
}

/**
 * 上传前冲突检查：
 * - 云端不存在 → 无冲突
 * - ETag 与本地记录一致 → 无冲突
 * - 否则下载云端备份比对 exportedAt：与本地最近同步版本一致则无冲突，否则判定冲突
 */
export async function checkUploadConflict(
  config: S3SyncConfig,
  state: S3SyncState | null,
  deps: S3SyncDeps = {},
): Promise<UploadConflictResult> {
  const head = await headLatestBackup(config, deps);
  if (!head.exists) {
    return { conflict: false, remoteEtag: null, remoteExportedAt: null };
  }
  if (head.etag && state?.lastEtag && head.etag === state.lastEtag) {
    return {
      conflict: false,
      remoteEtag: head.etag,
      remoteExportedAt: state.lastExportedAt ?? null,
    };
  }
  const remote = await downloadLatestBackup(config, deps);
  if (!remote) {
    return { conflict: false, remoteEtag: head.etag, remoteExportedAt: null };
  }
  const remoteEtag = remote.etag ?? head.etag;
  if (state?.lastExportedAt && remote.payload.exportedAt === state.lastExportedAt) {
    return { conflict: false, remoteEtag, remoteExportedAt: remote.payload.exportedAt };
  }
  return {
    conflict: true,
    remoteEtag,
    remoteExportedAt: remote.payload.exportedAt,
  };
}

/**
 * 上传全量备份到 latest.json，并尽力写入 history/ 快照。
 * options.ifMatch 传入云端当前 ETag，使用 If-Match 防止检查后被其他设备抢先写入。
 */
export async function uploadLatestBackup(
  config: S3SyncConfig,
  payload: FullBackupPayload,
  options: { ifMatch?: string | null } = {},
  deps: S3SyncDeps = {},
): Promise<UploadBackupResult> {
  const normalized = normalizeS3Config(config);
  const role = deps.role ?? 'primary';
  const body = JSON.stringify(payload);
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (options.ifMatch) {
    headers['if-match'] = formatIfMatch(options.ifMatch);
  }

  const response = await sendSigned(
    normalized,
    { method: 'PUT', key: buildLatestKey(normalized.prefix, role), headers, body },
    deps,
  );
  if (!response.ok) {
    await mapErrorResponse(response, '上传云端备份');
  }

  let etag = normalizeEtag(response.headers.get('etag'));
  if (!etag) {
    try {
      const head = await headLatestBackup(normalized, deps);
      etag = head.etag;
    } catch {
      // ETag 仅用于冲突判断，获取失败不阻断上传成功
    }
  }

  try {
    const historyResponse = await sendSigned(
      normalized,
      {
        method: 'PUT',
        key: buildHistoryKey(normalized.prefix, payload.exportedAt, role),
        headers: { 'content-type': 'application/json' },
        body,
      },
      deps,
    );
    if (!historyResponse.ok) {
      console.warn('写入云端历史版本失败', historyResponse.status);
    }
  } catch (error) {
    console.warn('写入云端历史版本失败', error);
  }

  return {
    etag,
    exportedAt: payload.exportedAt,
    size: new TextEncoder().encode(body).length,
  };
}

export interface PreRestoreBackupResult {
  key: string;
  size: number;
}

/**
 * 覆盖本地数据前，将本机当前全量数据写入云端历史快照（pre-restore-*.json）。
 * 与普通上传不同：写入失败会抛出 S3SyncError，由调用方决定是否继续覆盖。
 */
export async function uploadPreRestoreBackup(
  config: S3SyncConfig,
  payload: FullBackupPayload,
  deps: S3SyncDeps = {},
): Promise<PreRestoreBackupResult> {
  const errors = validateS3Config(config);
  if (errors.length > 0) {
    throw new S3SyncError('CONFIG', errors.join('；'));
  }
  const normalized = normalizeS3Config(config);
  const role = deps.role ?? 'primary';
  const key = buildPreRestoreBackupKey(normalized.prefix, payload.exportedAt, role);
  const body = JSON.stringify(payload);
  const response = await sendSigned(
    normalized,
    { method: 'PUT', key, headers: { 'content-type': 'application/json' }, body },
    deps,
  );
  if (!response.ok) {
    await mapErrorResponse(response, '写入覆盖前历史备份');
  }
  return { key, size: new TextEncoder().encode(body).length };
}

/** 将任意错误转换为可展示的中文提示 */
export function describeS3Error(error: unknown, fallback: string): string {
  if (error instanceof S3SyncError) {
    return error.message;
  }
  return fallback;
}
