import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { listRoadmaps } from '@/database/repositories/roadmap.repo';
import { listAllPhases } from '@/database/repositories/phase.repo';
import { listAllTasks } from '@/database/repositories/task.repo';
import {
  calculateProgress,
  type ProgressStats,
} from '@/services/progress.service';
import { isTaskOverdue } from '@/services/time.service';
import type { Task, TaskPriority } from '@/types/entities';
import type { RoadmapSummary } from '@/hooks/useRoadmaps';

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const UPCOMING_LIMIT = 6;
const RECENT_COMPLETED_LIMIT = 5;

export interface DashboardTaskItem {
  task: Task;
  roadmapTitle: string;
  phaseTitle: string;
}

interface DashboardSnapshot {
  activeRoadmaps: RoadmapSummary[];
  overall: ProgressStats;
  activeCount: number;
  totalCount: number;
  overdueCount: number;
  upcomingTasks: DashboardTaskItem[];
  recentCompleted: DashboardTaskItem[];
}

export interface DashboardStats extends DashboardSnapshot {
  isLoading: boolean;
}

const EMPTY_SNAPSHOT: DashboardSnapshot = {
  activeRoadmaps: [],
  overall: calculateProgress([]),
  activeCount: 0,
  totalCount: 0,
  overdueCount: 0,
  upcomingTasks: [],
  recentCompleted: [],
};

function compareUpcoming(a: Task, b: Task, now: Date): number {
  const overdueA = isTaskOverdue(a, now);
  const overdueB = isTaskOverdue(b, now);
  if (overdueA !== overdueB) {
    return overdueA ? -1 : 1;
  }
  if (a.status !== b.status) {
    return a.status === 'doing' ? -1 : 1;
  }
  const dateA = a.plannedDate ?? '9999-12-31';
  const dateB = b.plannedDate ?? '9999-12-31';
  if (dateA !== dateB) {
    return dateA < dateB ? -1 : 1;
  }
  if (a.priority !== b.priority) {
    return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  }
  return b.updatedAt.localeCompare(a.updatedAt);
}

function compareRecentCompleted(a: Task, b: Task): number {
  const timeA = a.completedAt ?? '';
  const timeB = b.completedAt ?? '';
  return timeB.localeCompare(timeA);
}

/**
 * Dashboard 聚合数据：
 * - 总体统计覆盖所有未归档路线（active + completed），排除 archived
 * - 活跃路线卡片只展示 active
 * - 近期任务取活跃路线下 todo / doing 任务，已逾期任务排在最前并高亮
 * - 最近完成取未归档路线下 done 任务（按 completedAt 倒序）
 */
export function useDashboardStats(): DashboardStats {
  const data = useLiveQuery(async (): Promise<DashboardSnapshot> => {
    const [roadmaps, phases, tasks] = await Promise.all([
      listRoadmaps(),
      listAllPhases(),
      listAllTasks(),
    ]);

    const roadmapTitleById = new Map(roadmaps.map((roadmap) => [roadmap.id, roadmap.title]));
    const phaseTitleById = new Map(phases.map((phase) => [phase.id, phase.title]));
    const archivedIds = new Set(
      roadmaps.filter((roadmap) => roadmap.status === 'archived').map((roadmap) => roadmap.id),
    );
    const activeIds = new Set(
      roadmaps.filter((roadmap) => roadmap.status === 'active').map((roadmap) => roadmap.id),
    );

    const scopedTasks = tasks.filter((task) => !archivedIds.has(task.roadmapId));

    const phaseCountByRoadmap = new Map<string, number>();
    for (const phase of phases) {
      phaseCountByRoadmap.set(phase.roadmapId, (phaseCountByRoadmap.get(phase.roadmapId) ?? 0) + 1);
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

    const activeRoadmaps: RoadmapSummary[] = roadmaps
      .filter((roadmap) => activeIds.has(roadmap.id))
      .map((roadmap) => ({
        roadmap,
        progress: calculateProgress(tasksByRoadmap.get(roadmap.id) ?? []),
        phaseCount: phaseCountByRoadmap.get(roadmap.id) ?? 0,
      }));

    const toItem = (task: Task): DashboardTaskItem => ({
      task,
      roadmapTitle: roadmapTitleById.get(task.roadmapId) ?? '未知路线',
      phaseTitle: phaseTitleById.get(task.phaseId) ?? '未知阶段',
    });

    const now = new Date();
    const activeScopedTasks = scopedTasks.filter(
      (task) =>
        activeIds.has(task.roadmapId) && (task.status === 'todo' || task.status === 'doing'),
    );
    const overdueCount = activeScopedTasks.filter((task) => isTaskOverdue(task, now)).length;

    const upcomingTasks = activeScopedTasks
      .sort((a, b) => compareUpcoming(a, b, now))
      .slice(0, UPCOMING_LIMIT)
      .map(toItem);

    const recentCompleted = scopedTasks
      .filter((task) => task.status === 'done')
      .sort(compareRecentCompleted)
      .slice(0, RECENT_COMPLETED_LIMIT)
      .map(toItem);

    return {
      activeRoadmaps,
      overall: calculateProgress(scopedTasks),
      activeCount: activeIds.size,
      totalCount: roadmaps.length,
      overdueCount,
      upcomingTasks,
      recentCompleted,
    };
  }, []);

  return useMemo(
    () => ({
      ...(data ?? EMPTY_SNAPSHOT),
      isLoading: data === undefined,
    }),
    [data],
  );
}
