import { useLiveQuery } from 'dexie-react-hooks';
import { getTask } from '@/database/repositories/task.repo';
import { getRoadmap } from '@/database/repositories/roadmap.repo';
import { getPhase } from '@/database/repositories/phase.repo';
import type { Phase, Roadmap, Task } from '@/types/entities';

interface TaskDetailSnapshot {
  task: Task;
  roadmap?: Roadmap;
  phase?: Phase;
}

export interface UseTaskDetailResult {
  task: Task | null;
  roadmap: Roadmap | null;
  phase: Phase | null;
  isLoading: boolean;
  notFound: boolean;
}

/** 订阅单条任务详情：任务本体 + 所属路线与阶段 */
export function useTaskDetail(taskId: string | null): UseTaskDetailResult {
  const data = useLiveQuery(async (): Promise<TaskDetailSnapshot | null> => {
    if (!taskId) {
      return null;
    }
    const task = await getTask(taskId);
    if (!task) {
      return null;
    }
    const [roadmap, phase] = await Promise.all([
      getRoadmap(task.roadmapId),
      getPhase(task.phaseId),
    ]);
    return { task, roadmap, phase };
  }, [taskId]);

  return {
    task: data?.task ?? null,
    roadmap: data?.roadmap ?? null,
    phase: data?.phase ?? null,
    isLoading: taskId !== null && data === undefined,
    notFound: taskId !== null && data === null,
  };
}
