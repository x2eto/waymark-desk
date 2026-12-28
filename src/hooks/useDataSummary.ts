import { useLiveQuery } from 'dexie-react-hooks';
import { countAllData, type DataCounts } from '@/database/repositories/backup.repo';

const EMPTY_COUNTS: DataCounts = {
  roadmaps: 0,
  phases: 0,
  tasks: 0,
  notes: 0,
  resources: 0,
  projects: 0,
};

export interface UseDataSummaryResult extends DataCounts {
  isLoading: boolean;
}

/** 订阅全库各表记录数（数据管理页概览） */
export function useDataSummary(): UseDataSummaryResult {
  const data = useLiveQuery(() => countAllData(), []);
  return {
    ...(data ?? EMPTY_COUNTS),
    isLoading: data === undefined,
  };
}
