import { Link } from 'react-router-dom';
import {
  Archive,
  ArrowRight,
  CalendarDays,
  Layers,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { RoadmapStatusBadge } from '@/components/common/StatusBadge';
import type { Roadmap } from '@/types/entities';
import type { RoadmapSummary } from '@/hooks/useRoadmaps';
import { formatDateRange } from '@/utils/date';

interface RoadmapCardProps {
  summary: RoadmapSummary;
  onEdit: (roadmap: Roadmap) => void;
  onArchiveToggle: (roadmap: Roadmap) => void;
  onDelete: (roadmap: Roadmap) => void;
}

export function RoadmapCard({
  summary,
  onEdit,
  onArchiveToggle,
  onDelete,
}: RoadmapCardProps) {
  const { roadmap, progress, phaseCount } = summary;
  const dateRange = formatDateRange(roadmap.startDate, roadmap.targetDate);
  const isArchived = roadmap.status === 'archived';

  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1.5">
            <CardTitle className="text-base leading-snug break-words">
              <Link to={`/roadmaps/${roadmap.id}`} className="hover:underline">
                {roadmap.title}
              </Link>
            </CardTitle>
            <RoadmapStatusBadge status={roadmap.status} />
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="编辑路线"
              title="编辑路线"
              onClick={() => onEdit(roadmap)}
            >
              <Pencil />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={isArchived ? '恢复路线' : '归档路线'}
              title={isArchived ? '恢复为进行中' : '归档路线'}
              onClick={() => onArchiveToggle(roadmap)}
            >
              {isArchived ? <RotateCcw /> : <Archive />}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-destructive hover:text-destructive"
              aria-label="删除路线"
              title="删除路线"
              onClick={() => onDelete(roadmap)}
            >
              <Trash2 />
            </Button>
          </div>
        </div>
        {roadmap.description && (
          <CardDescription className="line-clamp-2">{roadmap.description}</CardDescription>
        )}
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Layers className="size-3.5" />
            {phaseCount} 个阶段
          </span>
          {dateRange && (
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-3.5" />
              {dateRange}
            </span>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">学习进度</span>
            <span className="font-medium">{progress.percentage}%</span>
          </div>
          <Progress value={progress.percentage} className="h-1.5" />
          <p className="text-xs text-muted-foreground">
            {progress.effectiveCount === 0
              ? '暂无有效任务'
              : `已完成 ${progress.doneCount} / ${progress.effectiveCount} 个有效任务`}
          </p>
        </div>

        <Button asChild variant="secondary" className="mt-auto w-full">
          <Link to={`/roadmaps/${roadmap.id}`}>
            进入学习路线
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
