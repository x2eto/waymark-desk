const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function dateParts(value: string): [number, number, number] | null {
  const match = DATE_ONLY_PATTERN.exec(value);
  if (!match) {
    return null;
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** YYYY-MM-DD 或 ISO 字符串 → YYYY/MM/DD */
export function formatDate(value?: string): string {
  if (!value) {
    return '';
  }
  const parts = dateParts(value);
  if (!parts) {
    return value;
  }
  return `${parts[0]}/${pad(parts[1])}/${pad(parts[2])}`;
}

/** ISO 字符串 → 本地时间 YYYY-MM-DD HH:mm */
export function formatDateTime(value?: string): string {
  if (!value) {
    return '';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** 日期区间展示，如 2026/01/01 – 2026/02/01 */
export function formatDateRange(start?: string, end?: string): string {
  if (start && end) {
    return `${formatDate(start)} – ${formatDate(end)}`;
  }
  if (start) {
    return `${formatDate(start)} 起`;
  }
  if (end) {
    return `截止 ${formatDate(end)}`;
  }
  return '';
}

/** 计算从 value 至今经过的完整天数；无法解析返回 null */
export function daysSince(value: string, now: Date = new Date()): number | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const diff = now.getTime() - date.getTime();
  if (diff < 0) {
    return 0;
  }
  return Math.floor(diff / 86_400_000);
}

export interface BackupStatus {
  lastBackupAt: string | null;
  daysSince: number | null;
  /** 从未备份或超过 7 天未备份 */
  isOverdue: boolean;
}

export const BACKUP_REMINDER_DAYS = 7;

export function getBackupStatus(
  lastBackupAt: string | null,
  now: Date = new Date(),
): BackupStatus {
  if (!lastBackupAt) {
    return { lastBackupAt: null, daysSince: null, isOverdue: true };
  }
  const days = daysSince(lastBackupAt, now);
  return {
    lastBackupAt,
    daysSince: days,
    isOverdue: days === null || days >= BACKUP_REMINDER_DAYS,
  };
}
