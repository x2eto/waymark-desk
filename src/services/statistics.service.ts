import { calculateProgress, type ProgressStats } from '@/services/progress.service';
import { diffCalendarDays, getTodayKey, isTaskOverdue } from '@/services/time.service';
import type { Roadmap, RoadmapStatus, Task, TaskPriority, TaskStatus } from '@/types/entities';
import { addDays, formatMonthDay, startOfWeekMonday, toDateKey } from '@/utils/date';
import { TASK_STATUS_LABELS } from '@/utils/labels';

export const TREND_WEEKS = 8;
export const DUE_SOON_DAYS = 7;

const STATUS_ORDER: readonly TaskStatus[] = ['todo', 'doing', 'done', 'skipped'];
const PRIORITY_RANK: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };

export interface WeeklyCompletionPoint {
  /** 周一 YYYY-MM-DD */
  weekStart: string;
  /** 周日 YYYY-MM-DD */
  weekEnd: string;
  /** 图表坐标轴短标签 MM/DD（周一日期） */
  label: string;
  /** 区间文案，如 11/30 – 12/06 */
  rangeLabel: string;
  /** 该周完成（completedAt 落在区间内）的任务数 */
  count: number;
  isCurrentWeek: boolean;
}

export interface StatusDistributionItem {
  status: TaskStatus;
  label: string;
  count: number;
}

export interface RoadmapProgressItem {
  roadmapId: string;
  title: string;
  status: RoadmapStatus;
  progress: ProgressStats;
}

export interface OverdueTaskEntry {
  task: Task;
  overdueDays: number;
}

export interface StatisticsSnapshot {
  /** 未归档路线数量 */
  totalRoadmaps: number;
  /** 未归档路线下全部任务（含 skipped）的进度汇总 */
  overall: ProgressStats;
  /** 近 N 周（默认 8 周）每周完成趋势，按时间升序，最后一项为本周 */
  weeklyTrend: WeeklyCompletionPoint[];
  /** 本周完成数 = weeklyTrend 最后一项 */
  thisWeekCompleted: number;
  statusDistribution: StatusDistributionItem[];
  /** 已逾期任务数（todo / doing 且 plannedDate < 今天） */
  overdueCount: number;
  /** 已逾期任务明细，逾期天数降序、优先级高在前 */
  overdueTasks: OverdueTaskEntry[];
  /** 未来 DUE_SOON_DAYS 天内到期（含今天）的未完成任务数 */
  dueSoonCount: number;
  /** 多路线进度对比，按完成率降序、有效任务数降序 */
  roadmapComparison: RoadmapProgressItem[];
}

export interface BuildStatisticsInput {
  roadmaps: readonly Roadmap[];
  tasks: readonly Task[];
  now?: Date;
  weeks?: number;
}

function buildWeeklyTrend(
  scopedTasks: readonly Task[],
  now: Date,
  weeks: number,
): WeeklyCompletionPoint[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const currentWeekStart = startOfWeekMonday(today);

  const points: WeeklyCompletionPoint[] = [];
  for (let offset = weeks - 1; offset >= 0; offset -= 1) {
    const weekStart = addDays(currentWeekStart, -7 * offset);
    const weekEnd = addDays(weekStart, 6);
    const weekStartKey = toDateKey(weekStart);
    const weekEndKey = toDateKey(weekEnd);
    points.push({
      weekStart: weekStartKey,
      weekEnd: weekEndKey,
      label: formatMonthDay(weekStartKey),
      rangeLabel: `${formatMonthDay(weekStartKey)} – ${formatMonthDay(weekEndKey)}`,
      count: 0,
      isCurrentWeek: offset === 0,
    });
  }

  const firstWeekStartKey = points[0]?.weekStart;
  if (!firstWeekStartKey) {
    return points;
  }

  for (const task of scopedTasks) {
    if (task.status !== 'done' || !task.completedAt) {
      continue;
    }
    const completed = new Date(task.completedAt);
    if (Number.isNaN(completed.getTime())) {
      continue;
    }
    const completedKey = toDateKey(completed);
    const diff = diffCalendarDays(firstWeekStartKey, completedKey);
    if (diff === null || diff < 0) {
      continue;
    }
    const index = Math.floor(diff / 7);
    if (index < 0 || index >= points.length) {
      continue;
    }
    points[index].count += 1;
  }

  return points;
}

function compareOverdue(a: OverdueTaskEntry, b: OverdueTaskEntry): number {
  if (a.overdueDays !== b.overdueDays) {
    return b.overdueDays - a.overdueDays;
  }
  if (a.task.priority !== b.task.priority) {
    return PRIORITY_RANK[a.task.priority] - PRIORITY_RANK[b.task.priority];
  }
  const dateA = a.task.plannedDate ?? '';
  const dateB = b.task.plannedDate ?? '';
  if (dateA !== dateB) {
    return dateA < dateB ? -1 : 1;
  }
  return a.task.title.localeCompare(b.task.title, 'zh-Hans-CN');
}

/**
 * 统计页聚合快照（纯函数）：
 * - 与 Dashboard 口径一致：只统计未归档路线（active + completed），排除 archived 路线的任务
 * - 每周趋势以本地时区的周一为一周起点，按 done 任务的 completedAt 落桶
 * - 逾期只针对 todo / doing 且 plannedDate 早于今天的任务
 */
export function buildStatisticsSnapshot(input: BuildStatisticsInput): StatisticsSnapshot {
  const { roadmaps, tasks, now = new Date() } = input;
  const weeks = Math.max(1, Math.trunc(input.weeks ?? TREND_WEEKS));

  const archivedIds = new Set(
    roadmaps.filter((roadmap) => roadmap.status === 'archived').map((roadmap) => roadmap.id),
  );
  const activeRoadmaps = roadmaps.filter((roadmap) => roadmap.status !== 'archived');
  const scopedTasks = tasks.filter((task) => !archivedIds.has(task.roadmapId));

  const todayKey = getTodayKey(now);

  const weeklyTrend = buildWeeklyTrend(scopedTasks, now, weeks);
  const thisWeekCompleted = weeklyTrend[weeklyTrend.length - 1]?.count ?? 0;

  const statusCounts: Record<TaskStatus, number> = {
    todo: 0,
    doing: 0,
    done: 0,
    skipped: 0,
  };
  for (const task of scopedTasks) {
    statusCounts[task.status] += 1;
  }
  const statusDistribution: StatusDistributionItem[] = STATUS_ORDER.map((status) => ({
    status,
    label: TASK_STATUS_LABELS[status],
    count: statusCounts[status],
  }));

  const overdueTasks: OverdueTaskEntry[] = scopedTasks
    .filter((task) => isTaskOverdue(task, now))
    .map((task) => ({
      task,
      overdueDays: Math.max(0, -(diffCalendarDays(todayKey, task.plannedDate ?? '') ?? 0)),
    }))
    .sort(compareOverdue);

  let dueSoonCount = 0;
  for (const task of scopedTasks) {
    if (task.status !== 'todo' && task.status !== 'doing') {
      continue;
    }
    if (!task.plannedDate) {
      continue;
    }
    const diff = diffCalendarDays(todayKey, task.plannedDate);
    if (diff !== null && diff >= 0 && diff <= DUE_SOON_DAYS) {
      dueSoonCount += 1;
    }
  }

  const tasksByRoadmap = new Map<string, Task[]>();
  for (const task of scopedTasks) {
    const list = tasksByRoadmap.get(task.roadmapId);
    if (list) {
      list.push(task);
    } else {
      tasksByRoadmap.set(task.roadmapId, [task]);
    }
  }

  const roadmapComparison: RoadmapProgressItem[] = activeRoadmaps
    .map((roadmap) => ({
      roadmapId: roadmap.id,
      title: roadmap.title,
      status: roadmap.status,
      progress: calculateProgress(tasksByRoadmap.get(roadmap.id) ?? []),
    }))
    .sort((a, b) => {
      if (a.progress.percentage !== b.progress.percentage) {
        return b.progress.percentage - a.progress.percentage;
      }
      if (a.progress.effectiveCount !== b.progress.effectiveCount) {
        return b.progress.effectiveCount - a.progress.effectiveCount;
      }
      return a.title.localeCompare(b.title, 'zh-Hans-CN');
    });

  return {
    totalRoadmaps: activeRoadmaps.length,
    overall: calculateProgress(scopedTasks),
    weeklyTrend,
    thisWeekCompleted,
    statusDistribution,
    overdueCount: overdueTasks.length,
    overdueTasks,
    dueSoonCount,
    roadmapComparison,
  };
}
