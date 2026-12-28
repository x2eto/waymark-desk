import { Badge } from '@/components/ui/badge';
import type { TaskPriority } from '@/types/entities';
import { cn } from '@/utils/cn';
import { TASK_PRIORITY_LABELS } from '@/utils/labels';

const PRIORITY_CLASS: Record<TaskPriority, string> = {
  high: 'border-transparent bg-rose-500/10 text-rose-600 dark:text-rose-400',
  medium: 'border-transparent bg-amber-500/10 text-amber-600 dark:text-amber-400',
  low: 'border-transparent bg-slate-500/10 text-slate-600 dark:text-slate-400',
};

export function PriorityBadge({
  priority,
  className,
  short = false,
}: {
  priority: TaskPriority;
  className?: string;
  short?: boolean;
}) {
  return (
    <Badge variant="outline" className={cn(PRIORITY_CLASS[priority], className)}>
      {short ? TASK_PRIORITY_LABELS[priority].replace('优先级', '') : TASK_PRIORITY_LABELS[priority]}
    </Badge>
  );
}
