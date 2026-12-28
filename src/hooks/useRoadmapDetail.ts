import { useLiveQuery } from 'dexie-react-hooks';
import { getRoadmap } from '@/database/repositories/roadmap.repo';
import { listPhasesByRoadmap } from '@/database/repositories/phase.repo';
import { listTasksByRoadmap } from '@/database/repositories/task.repo';
import type { Phase, Roadmap, Task } from '@/types/entities';

export interface RoadmapDetailData {
  roadmap: Roadmap;
  phases: Phase[];
  tasks: Task[];
}

export interface UseRoadmapDetailResult {
  roadmap: Roadmap | null;
  phases: Phase[];
  tasks: Task[];
  isLoading: boolean;
  notFound: boolean;
}

/** 订阅单条路线详情：路线本体 + 阶段（按 sortOrder）+ 全部任务 */
export function useRoadmapDetail(roadmapId: string): UseRoadmapDetailResult {
  const data = useLiveQuery(async (): Promise<RoadmapDetailData | null> => {
    if (!roadmapId) {
      return null;
    }
    const [roadmap, phases, tasks] = await Promise.all([
      getRoadmap(roadmapId),
      listPhasesByRoadmap(roadmapId),
      listTasksByRoadmap(roadmapId),
    ]);
    if (!roadmap) {
      return null;
    }
    return { roadmap, phases, tasks };
  }, [roadmapId]);

  return {
    roadmap: data?.roadmap ?? null,
    phases: data?.phases ?? [],
    tasks: data?.tasks ?? [],
    isLoading: data === undefined,
    notFound: data === null,
  };
}
