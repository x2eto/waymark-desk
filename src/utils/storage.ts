/** localStorage 键名统一管理，供 seed / 导入导出 / 备份提醒共用 */
export const STORAGE_KEYS = {
  lastBackupAt: 'lastBackupAt',
  seedInitialized: 'seedInitialized',
  s3SyncConfig: 's3SyncConfig',
  s3SyncState: 's3SyncState',
} as const;

/** 安全读取 localStorage：隐私模式或禁用站点数据时返回 null 而不抛错 */
export function readStorageItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** 安全写入 localStorage：失败（配额不足 / 被禁用）返回 false */
export function writeStorageItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** 安全删除 localStorage 键：失败返回 false */
export function removeStorageItem(key: string): boolean {
  try {
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
