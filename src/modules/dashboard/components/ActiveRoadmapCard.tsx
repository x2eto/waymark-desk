import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import type { RoadmapSummary } from '@/hooks/useRoadmaps';

export function ActiveRoadmapCard({ summary }: { summary: RoadmapSummary }) {
  const { roadmap, progress, phaseCount } = summary;
  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <CardTitle className="text-base leading-snug break-words">
          <Link to={`/roadmaps/${roadmap.id}`} className="hover:underline">
            {roadmap.title}
          </Link>
        </CardTitle>
        {roadmap.description && (
          <CardDescription className="line-clamp-2">{roadmap.description}</CardDescription>
        )}
      </CardHeader>
      <CardContent className="mt-auto space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">{phaseCount} 个阶段</span>
            <span className="font-medium">{progress.percentage}%</span>
          </div>
          <Progress value={progress.percentage} className="h-1.5" />
          <p className="text-xs text-muted-foreground">
            {progress.effectiveCount === 0
              ? '暂无有效任务'
              : `${progress.doneCount} / ${progress.effectiveCount} 个有效任务已完成`}
          </p>
        </div>
        <Link
          to={`/roadmaps/${roadmap.id}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          继续学习
          <ArrowRight className="size-3.5" />
        </Link>
      </CardContent>
    </Card>
  );
}
