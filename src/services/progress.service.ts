import type { Task } from '@/types/entities';

export interface ProgressStats {
  totalCount: number; // 含 skipped 的所有任务
  effectiveCount: number; // 不含 skipped 的有效任务
  doneCount: number;
  doingCount: number;
  todoCount: number;
  skippedCount: number;
  percentage: number; // 0 ~ 100 整数；effectiveCount === 0 时返回 0
}

export function calculateProgress(tasks: readonly Task[]): ProgressStats {
  let doneCount = 0;
  let doingCount = 0;
  let todoCount = 0;
  let skippedCount = 0;

  for (const task of tasks) {
    switch (task.status) {
      case 'done':
        doneCount += 1;
        break;
      case 'doing':
        doingCount += 1;
        break;
      case 'todo':
        todoCount += 1;
        break;
      case 'skipped':
        skippedCount += 1;
        break;
    }
  }

  const totalCount = tasks.length;
  const effectiveCount = totalCount - skippedCount;
  const percentage = effectiveCount === 0 ? 0 : Math.round((doneCount / effectiveCount) * 100);

  return {
    totalCount,
    effectiveCount,
    doneCount,
    doingCount,
    todoCount,
    skippedCount,
    percentage,
  };
}
