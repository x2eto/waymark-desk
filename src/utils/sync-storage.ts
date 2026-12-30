import type { S3SyncConfig, S3SyncState, SyncRole } from '@/services/s3-sync.service';
import {
  readStorageItem,
  removeStorageItem,
  STORAGE_KEYS,
  writeStorageItem,
} from '@/utils/storage';

export interface StoredS3Config extends S3SyncConfig {
  /** true 持久化到 localStorage；false 仅保存在 sessionStorage（关闭标签页即失效） */
  remember: boolean;
  /** 单写端角色：primary=电脑端（自己配置），companion=配对二维码接入的手机端 */
  role: SyncRole;
}

function readSessionItem(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSessionItem(key: string, value: string): boolean {
  try {
    sessionStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function removeSessionItem(key: string): boolean {
  try {
    sessionStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseStoredConfig(raw: string | null): StoredS3Config | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) {
      return null;
    }
    const { endpoint, region, bucket, prefix, accessKey, secretKey, remember, role } = parsed;
    if (
      typeof endpoint !== 'string' ||
      typeof region !== 'string' ||
      typeof bucket !== 'string' ||
      typeof prefix !== 'string' ||
      typeof accessKey !== 'string' ||
      typeof secretKey !== 'string'
    ) {
      return null;
    }
    return {
      endpoint,
      region,
      bucket,
      prefix,
      accessKey,
      secretKey,
      remember: remember !== false,
      role: role === 'companion' ? 'companion' : 'primary',
    };
  } catch {
    return null;
  }
}

export function loadS3Config(): StoredS3Config | null {
  return (
    parseStoredConfig(readStorageItem(STORAGE_KEYS.s3SyncConfig)) ??
    parseStoredConfig(readSessionItem(STORAGE_KEYS.s3SyncConfig))
  );
}

export function saveS3Config(config: StoredS3Config): boolean {
  const serialized = JSON.stringify(config);
  if (config.remember) {
    removeSessionItem(STORAGE_KEYS.s3SyncConfig);
    return writeStorageItem(STORAGE_KEYS.s3SyncConfig, serialized);
  }
  removeStorageItem(STORAGE_KEYS.s3SyncConfig);
  return writeSessionItem(STORAGE_KEYS.s3SyncConfig, serialized);
}

export function clearS3Config(): void {
  removeStorageItem(STORAGE_KEYS.s3SyncConfig);
  removeSessionItem(STORAGE_KEYS.s3SyncConfig);
}

export function loadSyncState(): S3SyncState | null {
  const raw = readStorageItem(STORAGE_KEYS.s3SyncState);
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || typeof parsed.lastSyncedAt !== 'string') {
      return null;
    }
    return {
      lastSyncedAt: parsed.lastSyncedAt,
      lastEtag: typeof parsed.lastEtag === 'string' ? parsed.lastEtag : null,
      lastExportedAt: typeof parsed.lastExportedAt === 'string' ? parsed.lastExportedAt : null,
    };
  } catch {
    return null;
  }
}

export function saveSyncState(state: S3SyncState): boolean {
  return writeStorageItem(STORAGE_KEYS.s3SyncState, JSON.stringify(state));
}

export function clearSyncState(): void {
  removeStorageItem(STORAGE_KEYS.s3SyncState);
}
