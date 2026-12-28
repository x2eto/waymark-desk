import { Badge } from '@/components/ui/badge';
import type { RoadmapStatus, TaskStatus } from '@/types/entities';
import { cn } from '@/utils/cn';
import { ROADMAP_STATUS_LABELS, TASK_STATUS_LABELS } from '@/utils/labels';

const ROADMAP_STATUS_CLASS: Record<RoadmapStatus, string> = {
  active: 'border-transparent bg-blue-500/10 text-blue-600 dark:text-blue-400',
  completed: 'border-transparent bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  archived: 'border-transparent bg-muted text-muted-foreground',
};

export function RoadmapStatusBadge({
  status,
  className,
}: {
  status: RoadmapStatus;
  className?: string;
}) {
  return (
    <Badge variant="outline" className={cn(ROADMAP_STATUS_CLASS[status], className)}>
      {ROADMAP_STATUS_LABELS[status]}
    </Badge>
  );
}

const TASK_STATUS_CLASS: Record<TaskStatus, string> = {
  todo: 'border-transparent bg-muted text-muted-foreground',
  doing: 'border-transparent bg-blue-500/10 text-blue-600 dark:text-blue-400',
  done: 'border-transparent bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  skipped: 'border-transparent bg-muted/60 text-muted-foreground line-through',
};

export function TaskStatusBadge({ status, className }: { status: TaskStatus; className?: string }) {
  return (
    <Badge variant="outline" className={cn(TASK_STATUS_CLASS[status], className)}>
      {TASK_STATUS_LABELS[status]}
    </Badge>
  );
}
