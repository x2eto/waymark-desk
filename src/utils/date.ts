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

/** 本地日期 → YYYY-MM-DD（不走 UTC，避免跨时区日期偏移） */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 解析 YYYY-MM-DD 为本地零点；非法输入返回 null */
export function parseDateKey(value: string): Date | null {
  const parts = dateParts(value);
  if (!parts) {
    return null;
  }
  const [year, month, day] = parts;
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

/** 日期加减天数（返回新的 Date，不修改原对象） */
export function addDays(date: Date, amount: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + amount);
  return next;
}

/** 所在周的周一（本地零点），周一作为一周起点 */
export function startOfWeekMonday(date: Date): Date {
  const day = date.getDay();
  const offset = (day + 6) % 7;
  return addDays(date, -offset);
}

/** YYYY-MM-DD → MM/DD（用于图表坐标轴短标签） */
export function formatMonthDay(value?: string): string {
  const parts = value ? dateParts(value) : null;
  if (!parts) {
    return value ?? '';
  }
  return `${pad(parts[1])}/${pad(parts[2])}`;
}
