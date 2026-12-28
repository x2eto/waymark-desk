import { describe, expect, it } from 'vitest';
import {
  daysSince,
  formatDate,
  formatDateRange,
  formatDateTime,
  getBackupStatus,
} from '@/utils/date';

describe('date utils', () => {
  it('formats date-only and ISO strings as YYYY/MM/DD', () => {
    expect(formatDate('2026-01-05')).toBe('2026/01/05');
    expect(formatDate('2026-12-28T09:30:00.000Z')).toBe('2026/12/28');
    expect(formatDate(undefined)).toBe('');
  });

  it('formats date ranges with open ends', () => {
    expect(formatDateRange('2026-01-01', '2026-02-01')).toBe('2026/01/01 – 2026/02/01');
    expect(formatDateRange('2026-01-01', undefined)).toBe('2026/01/01 起');
    expect(formatDateRange(undefined, '2026-02-01')).toBe('截止 2026/02/01');
    expect(formatDateRange(undefined, undefined)).toBe('');
  });

  it('formats local date time', () => {
    const iso = new Date(2026, 0, 5, 8, 7).toISOString();
    expect(formatDateTime(iso)).toBe('2026-01-05 08:07');
  });

  it('computes elapsed whole days and clamps future dates to 0', () => {
    const now = new Date('2026-12-28T12:00:00.000Z');
    expect(daysSince('2026-12-20T12:00:00.000Z', now)).toBe(8);
    expect(daysSince('2026-12-28T18:00:00.000Z', now)).toBe(0);
    expect(daysSince('not-a-date', now)).toBeNull();
  });

  it('marks backup overdue when never backed up or over 7 days ago', () => {
    const now = new Date('2026-12-28T12:00:00.000Z');

    expect(getBackupStatus(null, now)).toEqual({
      lastBackupAt: null,
      daysSince: null,
      isOverdue: true,
    });

    const recent = getBackupStatus('2026-12-25T12:00:00.000Z', now);
    expect(recent.daysSince).toBe(3);
    expect(recent.isOverdue).toBe(false);

    const overdue = getBackupStatus('2026-12-21T12:00:00.000Z', now);
    expect(overdue.daysSince).toBe(7);
    expect(overdue.isOverdue).toBe(true);

    const invalid = getBackupStatus('broken', now);
    expect(invalid.isOverdue).toBe(true);
  });
});
