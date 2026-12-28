/** localStorage 键名统一管理，供 seed / 导入导出 / 备份提醒共用 */
export const STORAGE_KEYS = {
  lastBackupAt: 'lastBackupAt',
  seedInitialized: 'seedInitialized',
} as const;
