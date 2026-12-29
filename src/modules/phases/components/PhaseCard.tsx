import { useMemo } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  ChevronDown,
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
import { NoteManager } from '@/modules/notes/components/NoteManager';
import { ProjectManager } from '@/modules/projects/components/ProjectManager';
import { ResourceManager } from '@/modules/resources/components/ResourceManager';
import { QuickAddTask } from '@/modules/tasks/components/QuickAddTask';
import { TaskRow } from '@/modules/tasks/components/TaskRow';
import { calculateProgress } from '@/services/progress.service';
import { isPhaseOverdue } from '@/services/time.service';
import type { Note, Phase, Project, Resource, Task } from '@/types/entities';
import { formatDateRange } from '@/utils/date';
import type { ReorderDirection } from '@/database/repositories/phase.repo';
import { cn } from '@/utils/cn';

interface PhaseCardProps {
  phase: Phase;
  index: number;
  total: number;
  tasks: Task[];
  notes: Note[];
  resources: Resource[];
  projects: Project[];
  onEdit: (phase: Phase) => void;
  onDelete: (phase: Phase) => void;
  onMove: (phase: Phase, direction: ReorderDirection) => void;
}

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
  notes,
  resources,
  projects,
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
  const phaseOverdue = useMemo(() => isPhaseOverdue(phase, tasks), [phase, tasks]);
  const hasAdvancedContent =
    phase.objectives.length > 0 ||
    phase.deliverables.length > 0 ||
    phase.acceptanceCriteria.length > 0;
  const phaseScope = { roadmapId: phase.roadmapId, phaseId: phase.id };

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">阶段 {index + 1}</Badge>
              <h3 className="text-base font-semibold leading-snug break-words">{phase.title}</h3>
              {phaseOverdue && (
                <Badge
                  variant="outline"
                  className="border-transparent bg-destructive/10 text-destructive"
                >
                  已逾期
                </Badge>
              )}
            </div>
            {dateRange && (
              <p
                className={cn(
                  'flex items-center gap-1.5 text-xs',
                  phaseOverdue ? 'font-medium text-destructive' : 'text-muted-foreground',
                )}
              >
                <CalendarDays className="size-3.5" />
                {dateRange}
                {phaseOverdue && '（已超过结束日期）'}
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
              目标、笔记、资料与成果
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-4 pt-3">
            {hasAdvancedContent ? (
              <div className="grid grid-cols-1 gap-4 rounded-lg border bg-muted/30 p-3 sm:grid-cols-3">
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

            <div className="space-y-4 border-t pt-4">
              <NoteManager scope={phaseScope} notes={notes} />
              <ResourceManager scope={phaseScope} resources={resources} />
              <ProjectManager scope={phaseScope} projects={projects} />
            </div>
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
            <p className="px-3 py-4 text-sm text-muted-foreground">
              本阶段暂无任务，在下方输入标题并按 Enter 即可创建。
            </p>
          ) : (
            <ul className="divide-y">
              {sortedTasks.map((task, taskIndex) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  index={taskIndex}
                  total={sortedTasks.length}
                />
              ))}
            </ul>
          )}
          <QuickAddTask
            roadmapId={phase.roadmapId}
            phaseId={phase.id}
            phaseTitle={phase.title}
          />
        </div>
      </CardContent>
    </Card>
  );
}
