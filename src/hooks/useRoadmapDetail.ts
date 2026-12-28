import { useLiveQuery } from 'dexie-react-hooks';
import { getRoadmap } from '@/database/repositories/roadmap.repo';
import { listPhasesByRoadmap } from '@/database/repositories/phase.repo';
import { listTasksByRoadmap } from '@/database/repositories/task.repo';
import { listNotesByRoadmap } from '@/database/repositories/note.repo';
import { listResourcesByRoadmap } from '@/database/repositories/resource.repo';
import { listProjectsByRoadmap } from '@/database/repositories/project.repo';
import type { Note, Phase, Project, Resource, Roadmap, Task } from '@/types/entities';

export interface RoadmapDetailData {
  roadmap: Roadmap;
  phases: Phase[];
  tasks: Task[];
  notes: Note[];
  resources: Resource[];
  projects: Project[];
}

export interface UseRoadmapDetailResult {
  roadmap: Roadmap | null;
  phases: Phase[];
  tasks: Task[];
  notes: Note[];
  resources: Resource[];
  projects: Project[];
  isLoading: boolean;
  notFound: boolean;
}

/** 订阅单条路线详情：路线本体 + 阶段（按 sortOrder）+ 全部任务 + 笔记 / 资料 / 成果 */
export function useRoadmapDetail(roadmapId: string): UseRoadmapDetailResult {
  const data = useLiveQuery(async (): Promise<RoadmapDetailData | null> => {
    if (!roadmapId) {
      return null;
    }
    const [roadmap, phases, tasks, notes, resources, projects] = await Promise.all([
      getRoadmap(roadmapId),
      listPhasesByRoadmap(roadmapId),
      listTasksByRoadmap(roadmapId),
      listNotesByRoadmap(roadmapId),
      listResourcesByRoadmap(roadmapId),
      listProjectsByRoadmap(roadmapId),
    ]);
    if (!roadmap) {
      return null;
    }
    return { roadmap, phases, tasks, notes, resources, projects };
  }, [roadmapId]);

  return {
    roadmap: data?.roadmap ?? null,
    phases: data?.phases ?? [],
    tasks: data?.tasks ?? [],
    notes: data?.notes ?? [],
    resources: data?.resources ?? [],
    projects: data?.projects ?? [],
    isLoading: data === undefined,
    notFound: data === null,
  };
}
