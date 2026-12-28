import { describe, expect, it } from 'vitest';
import { getTaskDueInfo, isPhaseOverdue, isTaskOverdue, diffCalendarDays, getTodayKey } from '@/services/time.service';
import type { Phase, Task } from '@/types/entities';

const NOW = new Date(2026, 11, 28, 10, 30, 0); // 2026-12-28 周一

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    roadmapId: 'roadmap-1',
    phaseId: 'phase-1',
    title: '任务',
    status: 'todo',
    priority: 'medium',
    sortOrder: 0,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function makePhase(overrides: Partial<Phase> = {}): Phase {
  return {
    id: 'phase-1',
    roadmapId: 'roadmap-1',
    title: '阶段',
    objectives: [],
    deliverables: [],
    acceptanceCriteria: [],
    sortOrder: 0,
    ...overrides,
  };
}

describe('time.service', () => {
  it('derives today key from local date', () => {
    expect(getTodayKey(NOW)).toBe('2026-12-28');
    expect(getTodayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('computes calendar day differences across month and DST boundaries', () => {
    expect(diffCalendarDays('2026-12-28', '2026-12-31')).toBe(3);
    expect(diffCalendarDays('2026-12-31', '2027-01-01')).toBe(1);
    expect(diffCalendarDays('2026-03-07', '2026-03-09')).toBe(2);
    expect(diffCalendarDays('bad', '2026-12-28')).toBeNull();
    expect(diffCalendarDays('2026-02-30', '2026-03-01')).toBeNull();
  });

  it('treats past planned todo/doing tasks as overdue only', () => {
    expect(isTaskOverdue(makeTask({ plannedDate: '2026-12-27' }), NOW)).toBe(true);
    expect(isTaskOverdue(makeTask({ plannedDate: '2026-12-27', status: 'doing' }), NOW)).toBe(true);
    expect(isTaskOverdue(makeTask({ plannedDate: '2026-12-28' }), NOW)).toBe(false);
    expect(isTaskOverdue(makeTask({ plannedDate: '2026-12-29' }), NOW)).toBe(false);
    expect(isTaskOverdue(makeTask({ plannedDate: '2026-12-27', status: 'done' }), NOW)).toBe(false);
    expect(isTaskOverdue(makeTask({ plannedDate: '2026-12-27', status: 'skipped' }), NOW)).toBe(false);
    expect(isTaskOverdue(makeTask(), NOW)).toBe(false);
  });

  it('returns due labels for overdue, today, upcoming and inactive tasks', () => {
    expect(getTaskDueInfo(makeTask({ plannedDate: '2026-12-25' }), NOW)).toMatchObject({
      state: 'overdue',
      overdueDays: 3,
      daysUntilDue: -3,
      label: '已逾期 3 天',
    });
    expect(getTaskDueInfo(makeTask({ plannedDate: '2026-12-28' }), NOW)).toMatchObject({
      state: 'today',
      label: '今天到期',
    });
    expect(getTaskDueInfo(makeTask({ plannedDate: '2026-12-30' }), NOW)).toMatchObject({
      state: 'upcoming',
      daysUntilDue: 2,
      label: '还剩 2 天',
    });
    expect(getTaskDueInfo(makeTask({ plannedDate: '2026-12-20', status: 'done' }), NOW)).toEqual({
      state: 'none',
      overdueDays: 0,
      daysUntilDue: null,
      label: '',
    });
    expect(getTaskDueInfo(makeTask(), NOW)).toEqual({
      state: 'none',
      overdueDays: 0,
      daysUntilDue: null,
      label: '',
    });
  });

  it('marks phase overdue only when end date passed and effective tasks remain', () => {
    const phase = makePhase({ endDate: '2026-12-27' });
    expect(isPhaseOverdue(phase, [makeTask()], NOW)).toBe(true);
    expect(isPhaseOverdue(phase, [makeTask({ status: 'done' })], NOW)).toBe(false);
    expect(isPhaseOverdue(phase, [makeTask({ status: 'skipped' })], NOW)).toBe(false);
    expect(isPhaseOverdue(phase, [], NOW)).toBe(false);
    expect(isPhaseOverdue(makePhase({ endDate: '2026-12-28' }), [makeTask()], NOW)).toBe(false);
    expect(isPhaseOverdue(makePhase(), [makeTask()], NOW)).toBe(false);
  });
});
