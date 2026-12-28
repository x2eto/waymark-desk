import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { listRoadmaps } from '@/database/repositories/roadmap.repo';
import { listAllTasks } from '@/database/repositories/task.repo';
import {
  buildStatisticsSnapshot,
  type StatisticsSnapshot,
} from '@/services/statistics.service';

const EMPTY_SNAPSHOT = buildStatisticsSnapshot({ roadmaps: [], tasks: [] });

export interface UseStatisticsResult {
  snapshot: StatisticsSnapshot;
  isLoading: boolean;
}

/** 订阅统计页所需的路线与任务，并在数据变化时重新生成纯函数快照 */
export function useStatistics(): UseStatisticsResult {
  const data = useLiveQuery(async () => {
    const [roadmaps, tasks] = await Promise.all([listRoadmaps(), listAllTasks()]);
    return { roadmaps, tasks };
  }, []);

  const snapshot = useMemo(
    () =>
      data
        ? buildStatisticsSnapshot({ roadmaps: data.roadmaps, tasks: data.tasks })
        : EMPTY_SNAPSHOT,
    [data],
  );

  return {
    snapshot,
    isLoading: data === undefined,
  };
}
