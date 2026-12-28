import { useLiveQuery } from 'dexie-react-hooks';
import { getTask } from '@/database/repositories/task.repo';
import { getRoadmap } from '@/database/repositories/roadmap.repo';
import { getPhase } from '@/database/repositories/phase.repo';
import { listNotesByTask } from '@/database/repositories/note.repo';
import { listResourcesByTask } from '@/database/repositories/resource.repo';
import { listProjectsByTask } from '@/database/repositories/project.repo';
import type { Note, Phase, Project, Resource, Roadmap, Task } from '@/types/entities';

interface TaskDetailSnapshot {
  task: Task;
  roadmap?: Roadmap;
  phase?: Phase;
  notes: Note[];
  resources: Resource[];
  projects: Project[];
}

export interface UseTaskDetailResult {
  task: Task | null;
  roadmap: Roadmap | null;
  phase: Phase | null;
  notes: Note[];
  resources: Resource[];
  projects: Project[];
  isLoading: boolean;
  notFound: boolean;
}

/** 订阅单条任务详情：任务本体 + 所属路线与阶段 + 关联笔记 / 资料 / 成果 */
export function useTaskDetail(taskId: string | null): UseTaskDetailResult {
  const data = useLiveQuery(async (): Promise<TaskDetailSnapshot | null> => {
    if (!taskId) {
      return null;
    }
    const task = await getTask(taskId);
    if (!task) {
      return null;
    }
    const [roadmap, phase, notes, resources, projects] = await Promise.all([
      getRoadmap(task.roadmapId),
      getPhase(task.phaseId),
      listNotesByTask(taskId),
      listResourcesByTask(taskId),
      listProjectsByTask(taskId),
    ]);
    return { task, roadmap, phase, notes, resources, projects };
  }, [taskId]);

  return {
    task: data?.task ?? null,
    roadmap: data?.roadmap ?? null,
    phase: data?.phase ?? null,
    notes: data?.notes ?? [],
    resources: data?.resources ?? [],
    projects: data?.projects ?? [],
    isLoading: taskId !== null && data === undefined,
    notFound: taskId !== null && data === null,
  };
}
