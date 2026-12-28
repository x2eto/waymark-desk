import { useLiveQuery } from 'dexie-react-hooks';
import { listRoadmaps } from '@/database/repositories/roadmap.repo';
import { listAllPhases } from '@/database/repositories/phase.repo';
import { listAllTasks } from '@/database/repositories/task.repo';
import { calculateProgress, type ProgressStats } from '@/services/progress.service';
import type { Roadmap, Task } from '@/types/entities';

export interface UseRoadmapsResult {
  roadmaps: Roadmap[];
  isLoading: boolean;
}

/** 订阅全部学习路线（按更新时间倒序） */
export function useRoadmaps(): UseRoadmapsResult {
  const roadmaps = useLiveQuery(() => listRoadmaps(), []);
  return {
    roadmaps: roadmaps ?? [],
    isLoading: roadmaps === undefined,
  };
}

export interface RoadmapSummary {
  roadmap: Roadmap;
  progress: ProgressStats;
  phaseCount: number;
}

export interface UseRoadmapsWithProgressResult {
  items: RoadmapSummary[];
  isLoading: boolean;
}

/** 路线列表 + 自动进度汇总（阶段数、任务进度） */
export function useRoadmapsWithProgress(): UseRoadmapsWithProgressResult {
  const data = useLiveQuery(async () => {
    const [roadmaps, phases, tasks] = await Promise.all([
      listRoadmaps(),
      listAllPhases(),
      listAllTasks(),
    ]);

    const phaseCountByRoadmap = new Map<string, number>();
    for (const phase of phases) {
      phaseCountByRoadmap.set(phase.roadmapId, (phaseCountByRoadmap.get(phase.roadmapId) ?? 0) + 1);
    }

    const tasksByRoadmap = new Map<string, Task[]>();
    for (const task of tasks) {
      const list = tasksByRoadmap.get(task.roadmapId);
      if (list) {
        list.push(task);
      } else {
        tasksByRoadmap.set(task.roadmapId, [task]);
      }
    }

    return roadmaps.map<RoadmapSummary>((roadmap) => ({
      roadmap,
      progress: calculateProgress(tasksByRoadmap.get(roadmap.id) ?? []),
      phaseCount: phaseCountByRoadmap.get(roadmap.id) ?? 0,
    }));
  }, []);

  return {
    items: data ?? [],
    isLoading: data === undefined,
  };
}
