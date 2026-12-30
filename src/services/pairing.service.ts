import {
  normalizeS3Config,
  validateS3Config,
  type S3SyncConfig,
} from '@/services/s3-sync.service';

/**
 * 手机配对纯服务：
 * - PC 端把 S3 配置用 6 位配对码（PBKDF2-SHA256 + AES-GCM）加密成 token，放进二维码链接的 `#p=` 里
 * - hash 片段不会发送到服务端，也不会进访问日志；手机扫码后在浏览器本地解密
 * - 不依赖 React / DOM；WebCrypto 来自 globalThis.crypto（浏览器安全上下文 / Node 22 均可用）
 */

export const PAIRING_PIN_LENGTH = 6;
export const PAIRING_SALT_BYTES = 16;
export const PAIRING_IV_BYTES = 12;
export const PAIRING_PBKDF2_ITERATIONS = 150_000;

const TOKEN_PREFIX = 'wmp1';
const AAD = 'waymark-desk-pair-v1';
const MAX_TOKEN_LENGTH = 4096;
const MIN_ITERATIONS = 10_000;
const MAX_ITERATIONS = 1_000_000;

export type PairingErrorCode =
  | 'INVALID_PIN'
  | 'INVALID_CONFIG'
  | 'MALFORMED'
  | 'WRONG_PIN'
  | 'UNSUPPORTED'
  | 'CRYPTO';

export class PairingError extends Error {
  readonly code: PairingErrorCode;

  constructor(code: PairingErrorCode, message: string) {
    super(message);
    this.name = 'PairingError';
    this.code = code;
  }
}

export function describePairingError(error: unknown, fallback: string): string {
  return error instanceof PairingError ? error.message : fallback;
}

/** 只保留数字并截断为 6 位，供输入框复用 */
export function normalizePairingPin(value: string): string {
  return value.replace(/\D/g, '').slice(0, PAIRING_PIN_LENGTH);
}

export function isValidPairingPin(pin: string): boolean {
  return new RegExp(`^\\d{${PAIRING_PIN_LENGTH}}$`).test(pin);
}

/** 生成 6 位随机配对码（均匀取模误差可忽略） */
export function generatePairingPin(): string {
  const buffer = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buffer);
  return String(buffer[0] % 1_000_000).padStart(PAIRING_PIN_LENGTH, '0');
}

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new PairingError(
      'CRYPTO',
      '当前页面不是安全上下文（需 HTTPS 或 localhost），无法加解密配对二维码。',
    );
  }
  return subtle;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(value: string, field: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new PairingError('MALFORMED', `配对数据格式不正确（${field}）`);
  }
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    throw new PairingError('MALFORMED', `配对数据格式不正确（${field}）`);
  }
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function deriveAesKey(
  pin: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<CryptoKey> {
  const subtle = getSubtle();
  const material = await subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt,
      iterations,
    },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

interface ParsedToken {
  iterations: number;
  salt: Uint8Array<ArrayBuffer>;
  iv: Uint8Array<ArrayBuffer>;
  cipher: Uint8Array<ArrayBuffer>;
}

function parseToken(token: string): ParsedToken {
  if (!token || token.length > MAX_TOKEN_LENGTH) {
    throw new PairingError('MALFORMED', '配对数据为空或过长');
  }
  const parts = token.split('.');
  if (parts.length !== 5) {
    throw new PairingError('MALFORMED', '配对数据格式不正确');
  }
  const [prefix, rawIterations, rawSalt, rawIv, rawCipher] = parts;
  if (prefix !== TOKEN_PREFIX) {
    throw new PairingError('UNSUPPORTED', '不支持的配对数据版本，请更新页面后重新扫码');
  }
  if (!/^\d+$/.test(rawIterations)) {
    throw new PairingError('MALFORMED', '配对数据格式不正确（iter）');
  }
  const iterations = Number(rawIterations);
  if (
    !Number.isSafeInteger(iterations) ||
    iterations < MIN_ITERATIONS ||
    iterations > MAX_ITERATIONS
  ) {
    throw new PairingError('MALFORMED', '配对数据格式不正确（iter）');
  }
  const salt = base64UrlToBytes(rawSalt, 'salt');
  const iv = base64UrlToBytes(rawIv, 'iv');
  const cipher = base64UrlToBytes(rawCipher, 'ct');
  if (salt.length !== PAIRING_SALT_BYTES || iv.length !== PAIRING_IV_BYTES || cipher.length < 16) {
    throw new PairingError('MALFORMED', '配对数据格式不正确（长度）');
  }
  return { iterations, salt, iv, cipher };
}

function parseDecryptedConfig(raw: unknown): S3SyncConfig {
  if (typeof raw !== 'object' || raw === null) {
    throw new PairingError('MALFORMED', '配对数据内容不正确');
  }
  const record = raw as Record<string, unknown>;
  const config = record.config;
  if (typeof config !== 'object' || config === null) {
    throw new PairingError('MALFORMED', '配对数据缺少 S3 配置');
  }
  const fields = config as Record<string, unknown>;
  const keys = ['endpoint', 'region', 'bucket', 'prefix', 'accessKey', 'secretKey'] as const;
  for (const key of keys) {
    if (typeof fields[key] !== 'string') {
      throw new PairingError('MALFORMED', `配对数据缺少字段：${key}`);
    }
  }
  const normalized = normalizeS3Config({
    endpoint: fields.endpoint as string,
    region: fields.region as string,
    bucket: fields.bucket as string,
    prefix: fields.prefix as string,
    accessKey: fields.accessKey as string,
    secretKey: fields.secretKey as string,
  });
  const errors = validateS3Config(normalized);
  if (errors.length > 0) {
    throw new PairingError('INVALID_CONFIG', `配对数据中的 S3 配置无效：${errors.join('；')}`);
  }
  return normalized;
}

/** 把 S3 配置加密成可放进二维码链接 hash 的 token */
export async function encryptPairingConfig(config: S3SyncConfig, pin: string): Promise<string> {
  if (!isValidPairingPin(pin)) {
    throw new PairingError('INVALID_PIN', '配对码必须是 6 位数字');
  }
  const normalized = normalizeS3Config(config);
  const errors = validateS3Config(normalized);
  if (errors.length > 0) {
    throw new PairingError('INVALID_CONFIG', errors.join('；'));
  }
  const subtle = getSubtle();
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(PAIRING_SALT_BYTES));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(PAIRING_IV_BYTES));
  const key = await deriveAesKey(pin, salt, PAIRING_PBKDF2_ITERATIONS);
  const plaintext = new TextEncoder().encode(
    JSON.stringify({ v: 1, config: normalized }),
  );
  const cipher = await subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(AAD) },
    key,
    plaintext,
  );
  return [
    TOKEN_PREFIX,
    String(PAIRING_PBKDF2_ITERATIONS),
    bytesToBase64Url(salt),
    bytesToBase64Url(iv),
    bytesToBase64Url(new Uint8Array(cipher)),
  ].join('.');
}

/** 用配对码解密 token；配对码错误或数据损坏统一抛 WRONG_PIN（不泄露具体原因） */
export async function decryptPairingConfig(token: string, pin: string): Promise<S3SyncConfig> {
  if (!isValidPairingPin(pin)) {
    throw new PairingError('INVALID_PIN', '请输入 6 位数字配对码');
  }
  const parsed = parseToken(token);
  const subtle = getSubtle();
  const key = await deriveAesKey(pin, parsed.salt, parsed.iterations);
  let plain: ArrayBuffer;
  try {
    plain = await subtle.decrypt(
      { name: 'AES-GCM', iv: parsed.iv, additionalData: new TextEncoder().encode(AAD) },
      key,
      parsed.cipher,
    );
  } catch {
    throw new PairingError('WRONG_PIN', '配对码不正确，或二维码数据已损坏');
  }
  let payload: unknown;
  try {
    payload = JSON.parse(new TextDecoder().decode(plain));
  } catch {
    throw new PairingError('MALFORMED', '配对数据内容已损坏');
  }
  return parseDecryptedConfig(payload);
}

/** 生成配对页链接：token 放在 hash 中（不会发送到服务端） */
export function buildPairingLink(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, '')}/pair#p=${token}`;
}

/** 从 location.hash 解析配对 token；无则返回 null */
export function parsePairingHash(hash: string): string | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!raw) {
    return null;
  }
  const token = new URLSearchParams(raw).get('p');
  const trimmed = token?.trim();
  return trimmed ? trimmed : null;
}
