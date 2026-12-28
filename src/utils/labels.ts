import type { RoadmapStatus, TaskPriority, TaskStatus } from '@/types/entities';

export const ROADMAP_STATUS_LABELS: Record<RoadmapStatus, string> = {
  active: '进行中',
  completed: '已完成',
  archived: '已归档',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: '待开始',
  doing: '进行中',
  done: '已完成',
  skipped: '已跳过',
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: '低优先级',
  medium: '中优先级',
  high: '高优先级',
};

export const ROADMAP_STATUS_OPTIONS: ReadonlyArray<{ value: RoadmapStatus; label: string }> = [
  { value: 'active', label: ROADMAP_STATUS_LABELS.active },
  { value: 'completed', label: ROADMAP_STATUS_LABELS.completed },
  { value: 'archived', label: ROADMAP_STATUS_LABELS.archived },
];
