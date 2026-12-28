import { calculateProgress } from '@/services/progress.service';
import type { Phase, Task } from '@/types/entities';
import { parseDateKey, toDateKey } from '@/utils/date';

export type TaskDueState = 'overdue' | 'today' | 'upcoming' | 'none';

export interface TaskDueInfo {
  state: TaskDueState;
  /** 已逾期天数，未逾期为 0 */
  overdueDays: number;
  /** 距计划日期的日历天数：0 为今天，正数为剩余天数，负数为已逾期天数；未设置日期为 null */
  daysUntilDue: number | null;
  /** 展示文案，如「已逾期 3 天」「今天到期」「还剩 2 天」 */
  label: string;
}

const NO_DUE: TaskDueInfo = {
  state: 'none',
  overdueDays: 0,
  daysUntilDue: null,
  label: '',
};

/** 本地日期键 YYYY-MM-DD */
export function getTodayKey(now: Date = new Date()): string {
  return toDateKey(now);
}

/**
 * 计算两个 YYYY-MM-DD 日期键之间的日历天差（to - from）。
 * 通过 UTC 构造避免夏令时导致的 23/25 小时偏移；非法输入返回 null。
 */
export function diffCalendarDays(fromKey: string, toKey: string): number | null {
  const from = parseDateKey(fromKey);
  const to = parseDateKey(toKey);
  if (!from || !to) {
    return null;
  }
  const fromUtc = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const toUtc = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

/**
 * 任务是否已逾期：只针对未完成的有效待办（todo / doing），
 * 计划日期严格早于今天；done / skipped 或未设置计划日期均不算逾期。
 */
export function isTaskOverdue(task: Pick<Task, 'status' | 'plannedDate'>, now: Date = new Date()): boolean {
  if (!task.plannedDate) {
    return false;
  }
  if (task.status !== 'todo' && task.status !== 'doing') {
    return false;
  }
  return task.plannedDate < getTodayKey(now);
}

/** 计算任务的到期状态与展示文案 */
export function getTaskDueInfo(
  task: Pick<Task, 'status' | 'plannedDate'>,
  now: Date = new Date(),
): TaskDueInfo {
  if (!task.plannedDate) {
    return NO_DUE;
  }
  const isActiveStatus = task.status === 'todo' || task.status === 'doing';
  if (!isActiveStatus) {
    return NO_DUE;
  }
  const diff = diffCalendarDays(getTodayKey(now), task.plannedDate);
  if (diff === null) {
    return NO_DUE;
  }
  if (diff < 0) {
    const overdueDays = -diff;
    return {
      state: 'overdue',
      overdueDays,
      daysUntilDue: diff,
      label: `已逾期 ${overdueDays} 天`,
    };
  }
  if (diff === 0) {
    return { state: 'today', overdueDays: 0, daysUntilDue: 0, label: '今天到期' };
  }
  return {
    state: 'upcoming',
    overdueDays: 0,
    daysUntilDue: diff,
    label: `还剩 ${diff} 天`,
  };
}

/**
 * 阶段是否已逾期：设置了结束日期且已过期，同时存在未完成的有效任务。
 */
export function isPhaseOverdue(phase: Phase, tasks: readonly Task[], now: Date = new Date()): boolean {
  if (!phase.endDate || phase.endDate >= getTodayKey(now)) {
    return false;
  }
  const progress = calculateProgress(tasks);
  return progress.effectiveCount > 0 && progress.doneCount < progress.effectiveCount;
}
