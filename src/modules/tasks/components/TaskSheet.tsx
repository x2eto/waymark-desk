import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowUpRight, CalendarDays, Clock, Layers, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { NoteManager } from '@/modules/notes/components/NoteManager';
import { ProjectManager } from '@/modules/projects/components/ProjectManager';
import { ResourceManager } from '@/modules/resources/components/ResourceManager';
import { useTaskDetail } from '@/hooks/useTaskDetail';
import { deleteTaskCascade, updateTask } from '@/database/repositories/task.repo';
import { getTaskDueInfo } from '@/services/time.service';
import { useUIStore } from '@/stores/ui.store';
import { taskFormSchema, type TaskFormValues } from '@/types/schemas';
import { formatDateTime } from '@/utils/date';
import { TASK_PRIORITY_OPTIONS, TASK_STATUS_OPTIONS } from '@/utils/labels';
import { emptyToUndefined } from '@/utils/text';
import { getUserFacingError } from '@/utils/errors';

const EMPTY_VALUES: TaskFormValues = {
  title: '',
  status: 'todo',
  priority: 'medium',
  plannedDate: '',
  description: '',
  objectives: '',
};

/** 全局右侧任务抽屉：编辑基础信息，并管理关联的参考资料、学习笔记与项目成果 */
export function TaskSheet() {
  const activeTaskId = useUIStore((state) => state.activeTaskId);
  const closeTaskSheet = useUIStore((state) => state.closeTaskSheet);
  const navigate = useNavigate();
  const location = useLocation();
  const { task, roadmap, phase, notes, resources, projects, isLoading, notFound } =
    useTaskDetail(activeTaskId);

  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const open = activeTaskId !== null;

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: EMPTY_VALUES,
  });

  const watchedStatus = watch('status');
  const watchedPlannedDate = watch('plannedDate');
  const dueInfo = getTaskDueInfo({ status: watchedStatus, plannedDate: watchedPlannedDate || undefined });

  // 路由切换时自动收起抽屉
  useEffect(() => {
    closeTaskSheet();
  }, [location.pathname, closeTaskSheet]);

  useEffect(() => {
    if (!open || !task) {
      return;
    }
    reset({
      title: task.title,
      status: task.status,
      priority: task.priority,
      plannedDate: task.plannedDate ?? '',
      description: task.description ?? '',
      objectives: task.objectives ?? '',
    });
  }, [open, task, reset]);

  const submit = handleSubmit(async (values) => {
    if (!task) {
      return;
    }
    setSaving(true);
    try {
      await updateTask(task.id, {
        title: values.title.trim(),
        status: values.status,
        priority: values.priority,
        plannedDate: emptyToUndefined(values.plannedDate),
        description: emptyToUndefined(values.description),
        objectives: emptyToUndefined(values.objectives),
      });
      toast.success('任务已更新');
      closeTaskSheet();
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '保存任务失败，请重试'));
    } finally {
      setSaving(false);
    }
  });

  async function handleDeleteConfirm() {
    if (!task) {
      return;
    }
    try {
      await deleteTaskCascade(task.id);
      toast.success('任务已删除');
      closeTaskSheet();
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '删除任务失败，请重试'));
      throw error;
    }
  }

  function handleGoToRoadmap() {
    if (!roadmap) {
      return;
    }
    closeTaskSheet();
    navigate(`/roadmaps/${roadmap.id}`);
  }

  const knowledgeScope = task
    ? { roadmapId: task.roadmapId, phaseId: task.phaseId, taskId: task.id }
    : null;

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (!next && !saving) {
            closeTaskSheet();
          }
        }}
      >
        <SheetContent
          side="right"
          className="gap-0 p-0 data-[side=right]:w-full data-[side=right]:max-w-none data-[side=right]:sm:max-w-2xl"
        >
          {isLoading ? (
            <div className="flex flex-1 flex-col gap-4 p-3 sm:p-4">
              <div className="h-6 w-28 animate-pulse rounded bg-muted" />
              <div className="h-8 w-full animate-pulse rounded-lg bg-muted" />
              <div className="grid grid-cols-2 gap-4">
                <div className="h-8 animate-pulse rounded-lg bg-muted" />
                <div className="h-8 animate-pulse rounded-lg bg-muted" />
              </div>
              <div className="h-24 animate-pulse rounded-lg bg-muted" />
            </div>
          ) : notFound || !task || !knowledgeScope ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="text-sm text-muted-foreground">该任务不存在或已被删除。</p>
              <Button variant="outline" size="sm" onClick={closeTaskSheet}>
                关闭
              </Button>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <SheetHeader className="border-b px-3 py-3.5 pr-12 sm:p-4 sm:pr-12">
                <SheetTitle>任务详情</SheetTitle>
                <SheetDescription>
                  编辑任务基础信息，并在下方管理参考资料、学习笔记与项目成果。
                </SheetDescription>
              </SheetHeader>

              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-3 sm:p-4">
                <form
                  id="task-form"
                  onSubmit={(event) => void submit(event)}
                  className="space-y-4"
                  noValidate
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="task-title">任务标题</Label>
                    <Input
                      id="task-title"
                      placeholder="例如：掌握 TypeScript 泛型约束"
                      aria-invalid={Boolean(errors.title)}
                      {...register('title')}
                    />
                    {errors.title && (
                      <p className="text-xs text-destructive">{errors.title.message}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="task-status">任务状态</Label>
                      <Controller
                        control={control}
                        name="status"
                        render={({ field }) => (
                          <Select value={field.value} onValueChange={field.onChange}>
                            <SelectTrigger id="task-status" className="w-full">
                              <SelectValue placeholder="选择状态" />
                            </SelectTrigger>
                            <SelectContent>
                              {TASK_STATUS_OPTIONS.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="task-priority">优先级</Label>
                      <Controller
                        control={control}
                        name="priority"
                        render={({ field }) => (
                          <Select value={field.value} onValueChange={field.onChange}>
                            <SelectTrigger id="task-priority" className="w-full">
                              <SelectValue placeholder="选择优先级" />
                            </SelectTrigger>
                            <SelectContent>
                              {TASK_PRIORITY_OPTIONS.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="task-planned-date" className="inline-flex items-center gap-1.5">
                        <CalendarDays className="size-3.5 text-muted-foreground" />
                        计划完成日期
                      </Label>
                      {watchedPlannedDate && (
                        <button
                          type="button"
                          onClick={() => setValue('plannedDate', '', { shouldDirty: true })}
                          className="text-xs text-muted-foreground transition-colors hover:text-foreground"
                        >
                          清除日期
                        </button>
                      )}
                    </div>
                    <Input
                      id="task-planned-date"
                      type="date"
                      aria-invalid={Boolean(errors.plannedDate)}
                      {...register('plannedDate')}
                    />
                    {errors.plannedDate && (
                      <p className="text-xs text-destructive">{errors.plannedDate.message}</p>
                    )}
                    {dueInfo.state !== 'none' && (
                      <p
                        className={
                          dueInfo.state === 'overdue'
                            ? 'text-xs font-medium text-destructive'
                            : dueInfo.state === 'today'
                              ? 'text-xs font-medium text-amber-600 dark:text-amber-400'
                              : 'text-xs text-muted-foreground'
                        }
                      >
                        {dueInfo.label}
                        {dueInfo.state === 'overdue' && '，建议尽快完成或调整计划日期'}
                      </p>
                    )}
                    {!watchedPlannedDate && (
                      <p className="text-xs text-muted-foreground">
                        选填。设置后到期与逾期状态会在总览和任务列表中高亮提示。
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="task-description">任务描述</Label>
                    <Textarea
                      id="task-description"
                      rows={3}
                      placeholder="这项任务具体要做什么（选填）"
                      aria-invalid={Boolean(errors.description)}
                      {...register('description')}
                    />
                    {errors.description && (
                      <p className="text-xs text-destructive">{errors.description.message}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="task-objectives">学习目标</Label>
                    <Textarea
                      id="task-objectives"
                      rows={3}
                      placeholder="完成该任务希望达成的学习目标（选填）"
                      aria-invalid={Boolean(errors.objectives)}
                      {...register('objectives')}
                    />
                    {errors.objectives && (
                      <p className="text-xs text-destructive">{errors.objectives.message}</p>
                    )}
                  </div>
                </form>

                <div className="space-y-5 border-t pt-4">
                  <ResourceManager
                    key={`resources-${task.id}`}
                    scope={knowledgeScope}
                    resources={resources}
                  />
                  <NoteManager
                    key={`notes-${task.id}`}
                    scope={knowledgeScope}
                    notes={notes}
                    editorPreview="edit"
                  />
                  <ProjectManager
                    key={`projects-${task.id}`}
                    scope={knowledgeScope}
                    projects={projects}
                  />
                </div>

                <div className="space-y-2.5 rounded-lg border bg-muted/30 p-3 text-xs text-muted-foreground">
                  <div className="flex items-start gap-1.5">
                    <Layers className="mt-0.5 size-3.5 shrink-0" />
                    <span className="break-words">
                      {roadmap?.title ?? '未知路线'}
                      <span className="mx-1">·</span>
                      {phase?.title ?? '未知阶段'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>创建时间</span>
                    <span>{formatDateTime(task.createdAt)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>最近更新</span>
                    <span>{formatDateTime(task.updatedAt)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3" />
                      实际完成时间
                    </span>
                    <span>{task.completedAt ? formatDateTime(task.completedAt) : '未完成'}</span>
                  </div>
                  {roadmap && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={handleGoToRoadmap}
                    >
                      前往所属路线
                      <ArrowUpRight data-icon="inline-end" />
                    </Button>
                  )}
                </div>

                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="w-full"
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 data-icon="inline-start" />
                  删除任务
                </Button>
              </div>

              <div className="flex flex-col-reverse items-stretch gap-2 border-t p-3 sm:flex-row sm:items-center sm:justify-end sm:p-4">
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={closeTaskSheet}
                  className="sm:w-auto"
                >
                  取消
                </Button>
                <Button type="submit" form="task-form" disabled={saving}>
                  {saving ? '保存中…' : '保存修改'}
                </Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="删除任务？"
        description={
          <>
            <p>
              将永久删除任务「{task?.title}」及其关联的笔记、资料与项目成果。
            </p>
            <p>此操作无法撤销。</p>
          </>
        }
        confirmLabel="确认删除"
        onConfirm={handleDeleteConfirm}
      />
    </>
  );
}
