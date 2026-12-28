import type {
  ResourceType,
  RoadmapStatus,
  TaskPriority,
  TaskStatus,
} from '@/types/entities';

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

export const TASK_STATUS_OPTIONS: ReadonlyArray<{ value: TaskStatus; label: string }> = [
  { value: 'todo', label: TASK_STATUS_LABELS.todo },
  { value: 'doing', label: TASK_STATUS_LABELS.doing },
  { value: 'done', label: TASK_STATUS_LABELS.done },
  { value: 'skipped', label: TASK_STATUS_LABELS.skipped },
];

export const RESOURCE_TYPE_LABELS: Record<ResourceType, string> = {
  documentation: '文档',
  tutorial: '教程',
  github: 'GitHub',
  other: '其他',
};

export const RESOURCE_TYPE_OPTIONS: ReadonlyArray<{ value: ResourceType; label: string }> = [
  { value: 'documentation', label: RESOURCE_TYPE_LABELS.documentation },
  { value: 'tutorial', label: RESOURCE_TYPE_LABELS.tutorial },
  { value: 'github', label: RESOURCE_TYPE_LABELS.github },
  { value: 'other', label: RESOURCE_TYPE_LABELS.other },
];

export const TASK_PRIORITY_OPTIONS: ReadonlyArray<{ value: TaskPriority; label: string }> = [
  { value: 'high', label: TASK_PRIORITY_LABELS.high },
  { value: 'medium', label: TASK_PRIORITY_LABELS.medium },
  { value: 'low', label: TASK_PRIORITY_LABELS.low },
];
