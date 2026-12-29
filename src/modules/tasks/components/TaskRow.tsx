import { useState } from 'react';
import { ArrowDown, ArrowUp, CalendarDays, Check } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { moveTask, updateTaskStatus } from '@/database/repositories/task.repo';
import { getTaskDueInfo } from '@/services/time.service';
import { useUIStore } from '@/stores/ui.store';
import type { Task, TaskStatus } from '@/types/entities';
import { cn } from '@/utils/cn';
import { formatDate } from '@/utils/date';
import { TASK_STATUS_OPTIONS } from '@/utils/labels';
import { getUserFacingError } from '@/utils/errors';

interface TaskRowProps {
  task: Task;
  index: number;
  total: number;
}

/** 阶段内单条任务：打卡复选框、点标题打开抽屉、快速切状态、上下移排序 */
export function TaskRow({ task, index, total }: TaskRowProps) {
  const openTaskSheet = useUIStore((state) => state.openTaskSheet);
  const [busy, setBusy] = useState(false);
  const isDone = task.status === 'done';
  const isInactive = isDone || task.status === 'skipped';
  const dueInfo = getTaskDueInfo(task);
  const isOverdue = dueInfo.state === 'overdue';

  async function handleToggle() {
    if (busy) {
      return;
    }
    setBusy(true);
    try {
      await updateTaskStatus(task.id, isDone ? 'todo' : 'done');
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '更新任务状态失败，请重试'));
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusChange(status: TaskStatus) {
    if (status === task.status || busy) {
      return;
    }
    setBusy(true);
    try {
      await updateTaskStatus(task.id, status);
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '更新任务状态失败，请重试'));
    } finally {
      setBusy(false);
    }
  }

  async function handleMove(direction: 'up' | 'down') {
    if (busy) {
      return;
    }
    setBusy(true);
    try {
      await moveTask(task.id, direction);
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '调整任务顺序失败，请重试'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li
      className={cn(
        'flex flex-wrap items-start gap-x-2.5 gap-y-1.5 px-3 py-2.5',
        isOverdue && 'bg-destructive/[0.04]',
      )}
    >
      <button
        type="button"
        onClick={() => void handleToggle()}
        disabled={busy}
        title={isDone ? '取消完成' : '完成打卡'}
        aria-label={isDone ? `取消完成「${task.title}」` : `标记「${task.title}」为已完成`}
        className={cn(
          'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50',
          isDone
            ? 'border-emerald-500 bg-emerald-500 text-white'
            : 'text-transparent hover:border-emerald-500 hover:text-emerald-500',
          task.status === 'skipped' && 'border-dashed',
        )}
      >
        <Check className="size-3" />
      </button>

      <div className="min-w-0 flex-1 basis-40 space-y-0.5">
        <button
          type="button"
          onClick={() => openTaskSheet(task.id)}
          title="打开任务详情"
          className={cn(
            'text-left text-sm break-words hover:underline focus-visible:underline focus-visible:outline-none',
            isInactive && 'text-muted-foreground line-through',
          )}
        >
          {task.title}
        </button>
        {task.description && (
          <p className="line-clamp-1 text-xs text-muted-foreground">{task.description}</p>
        )}
        {task.plannedDate && (
          <p
            className={cn(
              'flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs',
              isOverdue ? 'font-medium text-destructive' : 'text-muted-foreground',
            )}
          >
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="size-3" />
              {formatDate(task.plannedDate)}
            </span>
            {isOverdue && (
              <span className="rounded bg-destructive/10 px-1.5 py-0.5 text-[11px] leading-none">
                {dueInfo.label}
              </span>
            )}
            {dueInfo.state === 'today' && (
              <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[11px] leading-none text-amber-600 dark:text-amber-400">
                今天到期
              </span>
            )}
          </p>
        )}
      </div>

      <div className="flex w-full flex-wrap items-center justify-end gap-1.5 pl-6 sm:w-auto sm:flex-nowrap sm:pl-0">
        <PriorityBadge priority={task.priority} short />
        <Select
          value={task.status}
          onValueChange={(value) => void handleStatusChange(value as TaskStatus)}
          disabled={busy}
        >
          <SelectTrigger
            size="sm"
            className="h-7 w-[86px] text-xs"
            aria-label={`切换「${task.title}」的状态`}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TASK_STATUS_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="上移任务"
          title="上移任务"
          disabled={busy || index === 0}
          onClick={() => void handleMove('up')}
        >
          <ArrowUp />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="下移任务"
          title="下移任务"
          disabled={busy || index === total - 1}
          onClick={() => void handleMove('down')}
        >
          <ArrowDown />
        </Button>
      </div>
    </li>
  );
}
