import { useMemo, useState } from 'react';
import { Plus, Route, SearchX, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { ImportDialog } from '@/modules/data-management/components/ImportDialog';
import { RoadmapCard } from '@/modules/roadmaps/components/RoadmapCard';
import { RoadmapFormDialog } from '@/modules/roadmaps/components/RoadmapFormDialog';
import {
  createRoadmap,
  deleteRoadmapCascade,
  updateRoadmap,
} from '@/database/repositories/roadmap.repo';
import { useRoadmapsWithProgress } from '@/hooks/useRoadmaps';
import type { Roadmap, RoadmapStatus } from '@/types/entities';
import type { RoadmapFormValues } from '@/types/schemas';
import { cn } from '@/utils/cn';
import { ROADMAP_STATUS_LABELS } from '@/utils/labels';
import { emptyToUndefined } from '@/utils/text';
import { getUserFacingError } from '@/utils/errors';

type StatusFilter = 'all' | RoadmapStatus;

const FILTER_OPTIONS: ReadonlyArray<{ value: StatusFilter; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'active', label: ROADMAP_STATUS_LABELS.active },
  { value: 'completed', label: ROADMAP_STATUS_LABELS.completed },
  { value: 'archived', label: ROADMAP_STATUS_LABELS.archived },
];

export default function RoadmapsPage() {
  const { items, isLoading } = useRoadmapsWithProgress();
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editingRoadmap, setEditingRoadmap] = useState<Roadmap | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Roadmap | null>(null);

  const counts = useMemo(() => {
    const result: Record<StatusFilter, number> = {
      all: items.length,
      active: 0,
      completed: 0,
      archived: 0,
    };
    for (const item of items) {
      result[item.roadmap.status] += 1;
    }
    return result;
  }, [items]);

  const filteredItems = useMemo(
    () =>
      filter === 'all'
        ? items
        : items.filter((item) => item.roadmap.status === filter),
    [items, filter],
  );

  function openCreate() {
    setEditingRoadmap(null);
    setFormOpen(true);
  }

  function openEdit(roadmap: Roadmap) {
    setEditingRoadmap(roadmap);
    setFormOpen(true);
  }

  async function handleSubmit(values: RoadmapFormValues) {
    const payload = {
      title: values.title.trim(),
      description: emptyToUndefined(values.description),
      status: values.status,
      startDate: emptyToUndefined(values.startDate),
      targetDate: emptyToUndefined(values.targetDate),
    };
    if (editingRoadmap) {
      await updateRoadmap(editingRoadmap.id, payload);
    } else {
      await createRoadmap(payload);
    }
  }

  async function handleArchiveToggle(roadmap: Roadmap) {
    try {
      if (roadmap.status === 'archived') {
        await updateRoadmap(roadmap.id, { status: 'active' });
        toast.success('路线已恢复为进行中');
      } else {
        await updateRoadmap(roadmap.id, { status: 'archived' });
        toast.success('路线已归档');
      }
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '更新路线状态失败，请重试'));
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) {
      return;
    }
    try {
      await deleteRoadmapCascade(deleteTarget.id);
      toast.success('路线已删除');
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '删除路线失败，请重试'));
      throw error;
    }
  }

  const activeFilterLabel =
    FILTER_OPTIONS.find((option) => option.value === filter)?.label ?? '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">学习路线</h1>
          <p className="text-sm text-muted-foreground">管理多条学习路线的阶段与任务。</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <Sparkles data-icon="inline-start" />
            AI 导入
          </Button>
          <Button onClick={openCreate}>
            <Plus data-icon="inline-start" />
            新建路线
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="按状态筛选路线">
        {FILTER_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={filter === option.value}
            onClick={() => setFilter(option.value)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors',
              filter === option.value
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            {option.label}
            <span className="text-xs opacity-80">{counts[option.value]}</span>
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
          {[0, 1, 2].map((placeholder) => (
            <div
              key={placeholder}
              className="h-60 animate-pulse rounded-xl border bg-muted/40"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Route}
          title="还没有学习路线"
          description="创建你的第一条学习路线，从阶段拆解开始，把目标变成可以打卡的任务。"
          action={
            <Button onClick={openCreate}>
              <Plus data-icon="inline-start" />
              新建路线
            </Button>
          }
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={`暂无「${activeFilterLabel}」的路线`}
          description="试试切换其他状态筛选，或新建一条路线。"
          action={
            <Button variant="outline" onClick={() => setFilter('all')}>
              查看全部路线
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
          {filteredItems.map((summary) => (
            <RoadmapCard
              key={summary.roadmap.id}
              summary={summary}
              onEdit={openEdit}
              onArchiveToggle={(roadmap) => void handleArchiveToggle(roadmap)}
              onDelete={setDeleteTarget}
            />
          ))}
        </div>
      )}

      <ImportDialog open={importOpen} onOpenChange={setImportOpen} aiOnly />

      <RoadmapFormDialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) {
            setEditingRoadmap(null);
          }
        }}
        roadmap={editingRoadmap}
        onSubmit={handleSubmit}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title="删除学习路线？"
        description={
          <>
            <p>
              将永久删除路线「{deleteTarget?.title}」及其全部阶段、任务、笔记、资料与项目成果。
            </p>
            <p>此操作无法撤销。</p>
          </>
        }
        confirmLabel="确认删除"
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
