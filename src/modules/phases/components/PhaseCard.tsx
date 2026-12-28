import { useMemo } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Circle,
  CircleDot,
  CircleSlash,
  ClipboardCheck,
  Package,
  Pencil,
  Target,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Progress } from '@/components/ui/progress';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { TaskStatusBadge } from '@/components/common/StatusBadge';
import { calculateProgress } from '@/services/progress.service';
import type { Phase, Task, TaskStatus } from '@/types/entities';
import { cn } from '@/utils/cn';
import { formatDateRange } from '@/utils/date';
import type { ReorderDirection } from '@/database/repositories/phase.repo';

interface PhaseCardProps {
  phase: Phase;
  index: number;
  total: number;
  tasks: Task[];
  onEdit: (phase: Phase) => void;
  onDelete: (phase: Phase) => void;
  onMove: (phase: Phase, direction: ReorderDirection) => void;
}

const TASK_STATUS_ICON: Record<TaskStatus, typeof Circle> = {
  todo: Circle,
  doing: CircleDot,
  done: CheckCircle2,
  skipped: CircleSlash,
};

const TASK_STATUS_ICON_CLASS: Record<TaskStatus, string> = {
  todo: 'text-muted-foreground',
  doing: 'text-blue-500',
  done: 'text-emerald-500',
  skipped: 'text-muted-foreground',
};

function InfoList({
  icon: Icon,
  title,
  items,
}: {
  icon: typeof Target;
  title: string;
  items: string[];
}) {
  if (items.length === 0) {
    return null;
  }
  return (
    <div>
      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon className="size-3.5" />
        {title}
      </div>
      <ul className="space-y-1 text-sm">
        {items.map((item, itemIndex) => (
          <li key={`${item}-${itemIndex}`} className="flex gap-2">
            <span className="mt-2 size-1 shrink-0 rounded-full bg-muted-foreground/60" />
            <span className="break-words">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PhaseCard({
  phase,
  index,
  total,
  tasks,
  onEdit,
  onDelete,
  onMove,
}: PhaseCardProps) {
  const sortedTasks = useMemo(
    () => [...tasks].sort((a, b) => a.sortOrder - b.sortOrder),
    [tasks],
  );
  const progress = useMemo(() => calculateProgress(sortedTasks), [sortedTasks]);
  const dateRange = formatDateRange(phase.startDate, phase.endDate);
  const hasAdvancedContent =
    phase.objectives.length > 0 ||
    phase.deliverables.length > 0 ||
    phase.acceptanceCriteria.length > 0;

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">阶段 {index + 1}</Badge>
              <h3 className="text-base font-semibold leading-snug break-words">{phase.title}</h3>
            </div>
            {dateRange && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <CalendarDays className="size-3.5" />
                {dateRange}
              </p>
            )}
            {phase.description && (
              <p className="text-sm text-muted-foreground">{phase.description}</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="上移阶段"
              title="上移阶段"
              disabled={index === 0}
              onClick={() => onMove(phase, 'up')}
            >
              <ArrowUp />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="下移阶段"
              title="下移阶段"
              disabled={index === total - 1}
              onClick={() => onMove(phase, 'down')}
            >
              <ArrowDown />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="编辑阶段"
              title="编辑阶段"
              onClick={() => onEdit(phase)}
            >
              <Pencil />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="删除阶段"
              title="删除阶段"
              className="text-destructive hover:text-destructive"
              onClick={() => onDelete(phase)}
            >
              <Trash2 />
            </Button>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">阶段进度</span>
            <span className="font-medium">
              {progress.percentage}%
              <span className="ml-1.5 font-normal text-muted-foreground">
                {progress.effectiveCount === 0
                  ? '暂无有效任务'
                  : `已完成 ${progress.doneCount} / ${progress.effectiveCount}`}
              </span>
            </span>
          </div>
          <Progress value={progress.percentage} className="h-1.5" />
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="group -ml-2 h-7 px-2 text-muted-foreground"
            >
              <ChevronDown className="transition-transform group-data-[state=open]:rotate-180" />
              目标、交付物与验收标准
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-3">
            {hasAdvancedContent ? (
              <div className="grid gap-4 rounded-lg border bg-muted/30 p-3 sm:grid-cols-3">
                <InfoList icon={Target} title="阶段目标" items={phase.objectives} />
                <InfoList icon={Package} title="交付物" items={phase.deliverables} />
                <InfoList
                  icon={ClipboardCheck}
                  title="验收标准"
                  items={phase.acceptanceCriteria}
                />
              </div>
            ) : (
              <p className="rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground">
                暂未填写阶段目标、交付物或验收标准。
              </p>
            )}
          </CollapsibleContent>
        </Collapsible>

        <div className="rounded-lg border">
          <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
            <span className="text-xs font-medium">任务清单</span>
            <span className="text-xs text-muted-foreground">
              共 {progress.totalCount} 个任务 · 已完成 {progress.doneCount} 个
            </span>
          </div>
          {sortedTasks.length === 0 ? (
            <p className="px-3 py-4 text-sm text-muted-foreground">本阶段暂无任务。</p>
          ) : (
            <ul className="divide-y">
              {sortedTasks.map((task) => {
                const StatusIcon = TASK_STATUS_ICON[task.status];
                const isInactive = task.status === 'done' || task.status === 'skipped';
                return (
                  <li key={task.id} className="flex items-start gap-2.5 px-3 py-2.5">
                    <StatusIcon
                      className={cn(
                        'mt-0.5 size-4 shrink-0',
                        TASK_STATUS_ICON_CLASS[task.status],
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          'text-sm break-words',
                          isInactive && 'text-muted-foreground line-through',
                        )}
                      >
                        {task.title}
                      </p>
                      {task.description && (
                        <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                          {task.description}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                      <PriorityBadge priority={task.priority} short />
                      <TaskStatusBadge status={task.status} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
