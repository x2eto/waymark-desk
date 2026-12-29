import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Layers, Pencil, Plus, Route, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { RoadmapFormDialog } from '@/modules/roadmaps/components/RoadmapFormDialog';
import { PhaseFormDialog } from '@/modules/phases/components/PhaseFormDialog';
import { PhaseCard } from '@/modules/phases/components/PhaseCard';
import { deleteRoadmapCascade, updateRoadmap } from '@/database/repositories/roadmap.repo';
import {
  createPhase,
  deletePhaseCascade,
  movePhase,
  updatePhase,
  type ReorderDirection,
} from '@/database/repositories/phase.repo';
import { useRoadmapDetail } from '@/hooks/useRoadmapDetail';
import { calculateProgress } from '@/services/progress.service';
import type { Phase, RoadmapStatus, Task } from '@/types/entities';
import type { PhaseFormValues, RoadmapFormValues } from '@/types/schemas';
import { formatDateRange } from '@/utils/date';
import { ROADMAP_STATUS_LABELS, ROADMAP_STATUS_OPTIONS } from '@/utils/labels';
import { emptyToUndefined, splitLines } from '@/utils/text';
import { getUserFacingError } from '@/utils/errors';

/** 将带有 phaseId 且未归属具体任务的条目按阶段分组 */
function groupPhaseScoped<T extends { phaseId?: string; taskId?: string }>(
  items: T[],
): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    if (!item.phaseId || item.taskId) {
      continue;
    }
    const list = map.get(item.phaseId);
    if (list) {
      list.push(item);
    } else {
      map.set(item.phaseId, [item]);
    }
  }
  return map;
}

export default function RoadmapDetailPage() {
  const { roadmapId = '' } = useParams<{ roadmapId: string }>();
  const navigate = useNavigate();
  const { roadmap, phases, tasks, notes, resources, projects, isLoading, notFound } =
    useRoadmapDetail(roadmapId);

  const [roadmapDialogOpen, setRoadmapDialogOpen] = useState(false);
  const [phaseDialogOpen, setPhaseDialogOpen] = useState(false);
  const [editingPhase, setEditingPhase] = useState<Phase | null>(null);
  const [deletePhaseTarget, setDeletePhaseTarget] = useState<Phase | null>(null);
  const [deleteRoadmapOpen, setDeleteRoadmapOpen] = useState(false);

  const progress = useMemo(() => calculateProgress(tasks), [tasks]);

  const tasksByPhase = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of tasks) {
      const list = map.get(task.phaseId);
      if (list) {
        list.push(task);
      } else {
        map.set(task.phaseId, [task]);
      }
    }
    return map;
  }, [tasks]);

  // 阶段卡片内只展示直接挂在阶段上的笔记 / 资料 / 成果，任务级内容在任务抽屉中管理
  const notesByPhase = useMemo(
    () => groupPhaseScoped(notes),
    [notes],
  );
  const resourcesByPhase = useMemo(
    () => groupPhaseScoped(resources),
    [resources],
  );
  const projectsByPhase = useMemo(
    () => groupPhaseScoped(projects),
    [projects],
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-40 animate-pulse rounded-md bg-muted" />
        <div className="h-48 animate-pulse rounded-xl border bg-muted/40" />
        <div className="h-56 animate-pulse rounded-xl border bg-muted/40" />
      </div>
    );
  }

  if (notFound || !roadmap) {
    return (
      <EmptyState
        icon={Route}
        title="未找到该学习路线"
        description="它可能已被删除，或链接有误。"
        action={
          <Button asChild variant="outline">
            <Link to="/roadmaps">
              <ArrowLeft data-icon="inline-start" />
              返回路线列表
            </Link>
          </Button>
        }
      />
    );
  }

  const dateRange = formatDateRange(roadmap.startDate, roadmap.targetDate);

  function openCreatePhase() {
    setEditingPhase(null);
    setPhaseDialogOpen(true);
  }

  function openEditPhase(phase: Phase) {
    setEditingPhase(phase);
    setPhaseDialogOpen(true);
  }

  async function handleStatusChange(status: RoadmapStatus) {
    if (!roadmap || status === roadmap.status) {
      return;
    }
    try {
      await updateRoadmap(roadmap.id, { status });
      toast.success(`路线状态已切换为「${ROADMAP_STATUS_LABELS[status]}」`);
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '更新路线状态失败，请重试'));
    }
  }

  async function handleRoadmapSubmit(values: RoadmapFormValues) {
    if (!roadmap) {
      return;
    }
    await updateRoadmap(roadmap.id, {
      title: values.title.trim(),
      description: emptyToUndefined(values.description),
      status: values.status,
      startDate: emptyToUndefined(values.startDate),
      targetDate: emptyToUndefined(values.targetDate),
    });
  }

  async function handlePhaseSubmit(values: PhaseFormValues) {
    if (!roadmap) {
      return;
    }
    const payload = {
      title: values.title.trim(),
      description: emptyToUndefined(values.description),
      startDate: emptyToUndefined(values.startDate),
      endDate: emptyToUndefined(values.endDate),
      objectives: splitLines(values.objectivesText),
      deliverables: splitLines(values.deliverablesText),
      acceptanceCriteria: splitLines(values.acceptanceCriteriaText),
    };
    if (editingPhase) {
      await updatePhase(editingPhase.id, payload);
    } else {
      await createPhase({ roadmapId: roadmap.id, ...payload });
    }
  }

  async function handleMovePhase(phase: Phase, direction: ReorderDirection) {
    try {
      await movePhase(phase.id, direction);
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '调整阶段顺序失败，请重试'));
    }
  }

  async function handleDeletePhaseConfirm() {
    if (!deletePhaseTarget) {
      return;
    }
    const taskCount = tasksByPhase.get(deletePhaseTarget.id)?.length ?? 0;
    try {
      await deletePhaseCascade(deletePhaseTarget.id);
      toast.success(taskCount > 0 ? `阶段及其下 ${taskCount} 个任务已删除` : '阶段已删除');
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '删除阶段失败，请重试'));
      throw error;
    }
  }

  async function handleDeleteRoadmapConfirm() {
    if (!roadmap) {
      return;
    }
    try {
      await deleteRoadmapCascade(roadmap.id);
      toast.success('路线已删除');
      navigate('/roadmaps');
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '删除路线失败，请重试'));
      throw error;
    }
  }

  const deletePhaseTaskCount = deletePhaseTarget
    ? (tasksByPhase.get(deletePhaseTarget.id)?.length ?? 0)
    : 0;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" size="sm" asChild className="-ml-2 text-muted-foreground">
              <Link to="/roadmaps">
                <ArrowLeft data-icon="inline-start" />
                返回路线列表
              </Link>
            </Button>
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="sm" onClick={() => setRoadmapDialogOpen(true)}>
                <Pencil data-icon="inline-start" />
                编辑路线
              </Button>
              <Button variant="destructive" size="sm" onClick={() => setDeleteRoadmapOpen(true)}>
                <Trash2 data-icon="inline-start" />
                删除路线
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-2">
              <h1 className="text-xl font-semibold tracking-tight break-words sm:text-2xl">
                {roadmap.title}
              </h1>
              {roadmap.description && (
                <p className="text-sm text-muted-foreground">{roadmap.description}</p>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {dateRange && (
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="size-3.5" />
                    {dateRange}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="size-3.5" />
                  {phases.length} 个阶段
                </span>
                {roadmap.status === 'archived' && <span>该路线已归档，仍可查看与编辑</span>}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="text-xs text-muted-foreground">路线状态</span>
              <Select
                value={roadmap.status}
                onValueChange={(value) => void handleStatusChange(value as RoadmapStatus)}
              >
                <SelectTrigger size="sm" className="w-28" aria-label="切换路线状态">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROADMAP_STATUS_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2 rounded-lg border bg-muted/30 p-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-xs text-muted-foreground">总体进度</p>
                <p className="text-2xl font-semibold tracking-tight">{progress.percentage}%</p>
              </div>
              <p className="text-xs text-muted-foreground">
                {progress.effectiveCount === 0
                  ? '暂无有效任务'
                  : `已完成 ${progress.doneCount} / ${progress.effectiveCount} 个有效任务 · 进行中 ${progress.doingCount} 个`}
              </p>
            </div>
            <Progress value={progress.percentage} className="h-2" />
          </div>
        </CardHeader>
      </Card>

      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold tracking-tight">学习阶段</h2>
            <p className="text-sm text-muted-foreground">
              按阶段拆解目标，阶段与路线进度由任务状态自动汇总。
            </p>
          </div>
          <Button onClick={openCreatePhase}>
            <Plus data-icon="inline-start" />
            添加阶段
          </Button>
        </div>

        {phases.length === 0 ? (
          <EmptyState
            icon={Layers}
            title="还没有学习阶段"
            description="把路线拆解成若干个可执行的阶段，并为每个阶段添加任务。"
            action={
              <Button onClick={openCreatePhase}>
                <Plus data-icon="inline-start" />
                添加第一个阶段
              </Button>
            }
          />
        ) : (
          <div className="space-y-4">
            {phases.map((phase, index) => (
              <PhaseCard
                key={phase.id}
                phase={phase}
                index={index}
                total={phases.length}
                tasks={tasksByPhase.get(phase.id) ?? []}
                notes={notesByPhase.get(phase.id) ?? []}
                resources={resourcesByPhase.get(phase.id) ?? []}
                projects={projectsByPhase.get(phase.id) ?? []}
                onEdit={openEditPhase}
                onDelete={setDeletePhaseTarget}
                onMove={(target, direction) => void handleMovePhase(target, direction)}
              />
            ))}
          </div>
        )}
      </div>

      <RoadmapFormDialog
        open={roadmapDialogOpen}
        onOpenChange={setRoadmapDialogOpen}
        roadmap={roadmap}
        onSubmit={handleRoadmapSubmit}
      />

      <PhaseFormDialog
        open={phaseDialogOpen}
        onOpenChange={(open) => {
          setPhaseDialogOpen(open);
          if (!open) {
            setEditingPhase(null);
          }
        }}
        phase={editingPhase}
        onSubmit={handlePhaseSubmit}
      />

      <ConfirmDialog
        open={Boolean(deletePhaseTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeletePhaseTarget(null);
          }
        }}
        title="删除学习阶段？"
        description={
          <>
            <p>
              将删除阶段「{deletePhaseTarget?.title}」
              {deletePhaseTaskCount > 0 ? `及其下 ${deletePhaseTaskCount} 个任务` : ''}
              ，以及关联的笔记、资料与项目成果。
            </p>
            <p>此操作无法撤销。</p>
          </>
        }
        confirmLabel="确认删除"
        onConfirm={handleDeletePhaseConfirm}
      />

      <ConfirmDialog
        open={deleteRoadmapOpen}
        onOpenChange={setDeleteRoadmapOpen}
        title="删除学习路线？"
        description={
          <>
            <p>
              将永久删除路线「{roadmap.title}」及其全部 {phases.length} 个阶段、
              {tasks.length} 个任务，以及关联的笔记、资料与项目成果。
            </p>
            <p>此操作无法撤销。</p>
          </>
        }
        confirmLabel="确认删除"
        onConfirm={handleDeleteRoadmapConfirm}
      />
    </div>
  );
}
