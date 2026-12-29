import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  CheckCircle2,
  ListChecks,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { EmptyState } from '@/components/common/EmptyState';
import { PriorityBadge } from '@/components/common/PriorityBadge';
import { StatCard } from '@/modules/dashboard/components/StatCard';
import { RoadmapComparisonChart } from '@/modules/statistics/components/RoadmapComparisonChart';
import { StatusDistributionChart } from '@/modules/statistics/components/StatusDistributionChart';
import { WeeklyTrendChart } from '@/modules/statistics/components/WeeklyTrendChart';
import { useStatistics } from '@/hooks/useStatistics';
import { DUE_SOON_DAYS } from '@/services/statistics.service';
import { useUIStore } from '@/stores/ui.store';
import { formatDate } from '@/utils/date';

export default function StatisticsPage() {
  const { snapshot, isLoading } = useStatistics();
  const openTaskSheet = useUIStore((state) => state.openTaskSheet);

  const {
    totalRoadmaps,
    overall,
    weeklyTrend,
    thisWeekCompleted,
    statusDistribution,
    overdueCount,
    overdueTasks,
    dueSoonCount,
    roadmapComparison,
  } = snapshot;

  const trendTotal = useMemo(
    () => weeklyTrend.reduce((sum, point) => sum + point.count, 0),
    [weeklyTrend],
  );
  const roadmapTitleById = useMemo(
    () => new Map(roadmapComparison.map((item) => [item.roadmapId, item.title])),
    [roadmapComparison],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">学习统计</h1>
          <p className="text-sm text-muted-foreground">
            回顾每周完成趋势、任务状态与逾期情况，对比多条路线的学习进度。
          </p>
        </div>
        <Button variant="outline" size="sm" asChild className="self-start sm:self-auto">
          <Link to="/roadmaps">
            管理学习路线
            <ArrowRight data-icon="inline-end" />
          </Link>
        </Button>
      </div>

      {isLoading ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            {[0, 1, 2, 3].map((placeholder) => (
              <div key={placeholder} className="h-28 animate-pulse rounded-xl border bg-muted/40" />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            <div className="h-80 animate-pulse rounded-xl border bg-muted/40 lg:col-span-3" />
            <div className="h-80 animate-pulse rounded-xl border bg-muted/40 lg:col-span-2" />
          </div>
        </>
      ) : totalRoadmaps === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="还没有可统计的学习数据"
          description="创建学习路线并添加任务后，这里会自动生成每周完成趋势、任务状态分布和路线进度对比。"
          action={
            <Button asChild>
              <Link to="/roadmaps">前往学习路线</Link>
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            <StatCard
              icon={ListChecks}
              label="有效任务"
              value={overall.effectiveCount}
              hint={`共 ${overall.totalCount} 个任务 · 已跳过 ${overall.skippedCount} 个`}
            />
            <StatCard
              icon={Check}
              label="总体完成率"
              value={`${overall.percentage}%`}
              hint={
                overall.effectiveCount === 0
                  ? '暂无有效任务'
                  : `已完成 ${overall.doneCount} / ${overall.effectiveCount} 个有效任务`
              }
              footer={<Progress value={overall.percentage} className="mt-2 h-1.5" />}
            />
            <StatCard
              icon={CalendarDays}
              label="本周完成"
              value={thisWeekCompleted}
              hint={`近 ${weeklyTrend.length} 周共完成 ${trendTotal} 个任务`}
            />
            <StatCard
              icon={AlertTriangle}
              label="已逾期任务"
              value={overdueCount}
              tone={overdueCount > 0 ? 'danger' : 'default'}
              hint={
                overdueCount > 0
                  ? dueSoonCount > 0
                    ? `另有 ${dueSoonCount} 个任务将在 ${DUE_SOON_DAYS} 天内到期`
                    : '建议尽快完成或调整计划日期'
                  : dueSoonCount > 0
                    ? `${DUE_SOON_DAYS} 天内 ${dueSoonCount} 个任务到期`
                    : '目前没有逾期任务'
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle>每周任务完成趋势</CardTitle>
                <CardDescription>
                  近 {weeklyTrend.length} 周每周完成的任务数，按完成时间归入所在周（周一为一周起点）。
                </CardDescription>
              </CardHeader>
              <CardContent>
                {trendTotal === 0 ? (
                  <p className="rounded-lg border border-dashed px-3 py-14 text-center text-sm text-muted-foreground">
                    近 {weeklyTrend.length} 周还没有完成记录，完成任务打卡后趋势会显示在这里。
                  </p>
                ) : (
                  <WeeklyTrendChart points={weeklyTrend} />
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>任务状态分布</CardTitle>
                <CardDescription>按未归档路线的全部任务统计各状态占比。</CardDescription>
              </CardHeader>
              <CardContent>
                <StatusDistributionChart items={statusDistribution} />
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle>多路线进度对比</CardTitle>
                <CardDescription>
                  按完成率降序对比未归档路线，悬停可查看已完成与有效任务数。
                </CardDescription>
              </CardHeader>
              <CardContent>
                {roadmapComparison.length === 0 ? (
                  <p className="rounded-lg border border-dashed px-3 py-14 text-center text-sm text-muted-foreground">
                    暂无未归档路线，归档路线不参与统计。
                  </p>
                ) : (
                  <RoadmapComparisonChart items={roadmapComparison} />
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>逾期任务</CardTitle>
                  {overdueCount > 0 && (
                    <Badge
                      variant="outline"
                      className="border-transparent bg-destructive/10 text-destructive"
                    >
                      {overdueCount} 个
                    </Badge>
                  )}
                </div>
                <CardDescription>
                  计划完成日期已过且尚未完成的任务，点击标题可打开详情调整日期或状态。
                </CardDescription>
              </CardHeader>
              <CardContent>
                {overdueTasks.length === 0 ? (
                  <p className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed px-3 py-10 text-center text-sm text-muted-foreground">
                    <CheckCircle2 className="size-4 text-emerald-500" />
                    太棒了，目前没有逾期任务。
                  </p>
                ) : (
                  <ul className="max-h-80 divide-y overflow-y-auto rounded-lg border">
                    {overdueTasks.map((entry) => (
                      <li key={entry.task.id} className="flex items-start gap-2.5 px-3 py-2.5">
                        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <button
                            type="button"
                            onClick={() => openTaskSheet(entry.task.id)}
                            title="打开任务详情"
                            className="text-left text-sm font-medium break-words hover:underline focus-visible:underline focus-visible:outline-none"
                          >
                            {entry.task.title}
                          </button>
                          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                            <span>{roadmapTitleById.get(entry.task.roadmapId) ?? '未知路线'}</span>
                            <span>·</span>
                            <span>计划 {formatDate(entry.task.plannedDate)}</span>
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className="rounded bg-destructive/10 px-1.5 py-0.5 text-[11px] leading-none font-medium text-destructive">
                            逾期 {entry.overdueDays} 天
                          </span>
                          <PriorityBadge priority={entry.task.priority} short />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
