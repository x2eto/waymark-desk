import {
  collectExportData,
  countAllData,
  restoreFullBackup,
} from '@/database/repositories/backup.repo';
import { buildBackupPayload } from '@/services/import-export.service';
import {
  headLatestBackup,
  uploadPreRestoreBackup,
  type RemoteBackup,
  type S3SyncConfig,
  type S3SyncDeps,
  type S3SyncState,
  type SyncRole,
} from '@/services/s3-sync.service';
import { saveSyncState } from '@/utils/sync-storage';
import { STORAGE_KEYS, writeStorageItem } from '@/utils/storage';

export interface PreRestoreBackup {
  key: string;
  size: number;
}

export interface ApplyRestoreOptions {
  /** 提供 config 时，会校准同步状态里本角色 latest 的 ETag，避免下次上传把自己的旧快照误判为冲突 */
  config?: S3SyncConfig;
  role?: SyncRole;
  /** cloud=从本角色/电脑端 latest 恢复；companion=电脑端采用手机端快照 */
  sourceKind?: 'cloud' | 'companion';
  deps?: S3SyncDeps;
}

/** 本机是否存在可备份的学习数据（空库则无需写覆盖前历史快照） */
export async function hasLocalLearningData(): Promise<boolean> {
  const counts = await countAllData();
  return Object.values(counts).some((count) => count > 0);
}

/**
 * 覆盖本地数据前，自动把本机当前全量数据上传为云端历史快照（pre-restore-*.json）。
 * - 返回 null 表示本机没有数据，无需备份
 * - 上传失败会抛出 S3SyncError，调用方必须中止覆盖或让用户二次确认
 */
export async function backupLocalBeforeOverwrite(
  config: S3SyncConfig,
  role: SyncRole,
  deps: S3SyncDeps = {},
): Promise<PreRestoreBackup | null> {
  if (!(await hasLocalLearningData())) {
    return null;
  }
  const data = await collectExportData();
  const payload = buildBackupPayload(data);
  return uploadPreRestoreBackup(config, payload, { ...deps, role });
}

/**
 * 用远端快照覆盖本机，并记录同步状态与备份时间。
 * 覆盖动作本身在 restoreFullBackup 内以单一事务完成，失败不会改动本机数据。
 *
 * 同步状态里的 lastEtag 始终表示「本角色 latest 对象在最近一次同步时的 ETag」：
 * - 电脑端从自己的 latest.json 恢复：直接沿用远端 ETag，不额外请求
 * - 手机端从电脑端 latest.json 恢复 / 电脑端采用 mobile/latest.json：读取自己 latest 的 ETag，
 *   这样手机端下次上传不会把自己上一次的快照误判为「云端被其他设备更新」
 */
export async function applyRemoteRestore(
  remote: RemoteBackup,
  options: ApplyRestoreOptions = {},
): Promise<S3SyncState> {
  await restoreFullBackup(remote.payload);
  const now = new Date().toISOString();
  const role = options.role ?? 'primary';
  const sourceKind = options.sourceKind ?? 'cloud';
  let lastEtag = remote.etag;

  const isOwnLatest = sourceKind === 'cloud' && role === 'primary';
  if (options.config && !isOwnLatest) {
    try {
      const ownHead = await headLatestBackup(options.config, { ...options.deps, role });
      lastEtag = ownHead.exists ? ownHead.etag : null;
    } catch (error) {
      console.warn('查询本角色 latest 的 ETag 失败，下次上传会重新校验云端版本', error);
      lastEtag = null;
    }
  }

  const state: S3SyncState = {
    lastSyncedAt: now,
    lastEtag,
    lastExportedAt: remote.payload.exportedAt,
  };
  saveSyncState(state);
  writeStorageItem(STORAGE_KEYS.lastBackupAt, now);
  return state;
}
