import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  ListChecks,
  Route as RouteIcon,
} from 'lucide-react';
import { toast } from 'sonner';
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
import { TaskStatusBadge } from '@/components/common/StatusBadge';
import { ActiveRoadmapCard } from '@/modules/dashboard/components/ActiveRoadmapCard';
import { BackupReminderBanner } from '@/modules/dashboard/components/BackupReminderBanner';
import { StatCard } from '@/modules/dashboard/components/StatCard';
import { useDashboardStats, type DashboardTaskItem } from '@/hooks/useDashboardStats';
import { updateTaskStatus } from '@/database/repositories/task.repo';
import { getTaskDueInfo } from '@/services/time.service';
import { useUIStore } from '@/stores/ui.store';
import { cn } from '@/utils/cn';
import { formatDate } from '@/utils/date';
import { getUserFacingError } from '@/utils/errors';

export default function DashboardPage() {
  const {
    isLoading,
    activeRoadmaps,
    overall,
    activeCount,
    totalCount,
    overdueCount,
    upcomingTasks,
    recentCompleted,
  } = useDashboardStats();
  const [completingId, setCompletingId] = useState<string | null>(null);
  const openTaskSheet = useUIStore((state) => state.openTaskSheet);

  async function handleCompleteTask(item: DashboardTaskItem) {
    setCompletingId(item.task.id);
    try {
      await updateTaskStatus(item.task.id, 'done');
      toast.success(`已完成「${item.task.title}」，进度已更新`);
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '打卡失败，请重试'));
    } finally {
      setCompletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">学习总览</h1>
        <p className="text-sm text-muted-foreground">查看当前学习路线、近期任务与整体进度。</p>
      </div>

      <BackupReminderBanner />

      {isLoading ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            {[0, 1, 2, 3].map((placeholder) => (
              <div
                key={placeholder}
                className="h-28 animate-pulse rounded-xl border bg-muted/40"
              />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1].map((placeholder) => (
              <div
                key={placeholder}
                className="h-44 animate-pulse rounded-xl border bg-muted/40"
              />
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            <StatCard
              icon={RouteIcon}
              label="活跃路线"
              value={activeCount}
              hint={`共 ${totalCount} 条路线（含已完成与归档）`}
            />
            <StatCard
              icon={ListChecks}
              label="有效任务"
              value={overall.effectiveCount}
              hint={
                overdueCount > 0
                  ? `不含已跳过任务 · 已逾期 ${overdueCount} 个`
                  : '不含已跳过任务'
              }
            />
            <StatCard
              icon={CheckCircle2}
              label="已完成任务"
              value={overall.doneCount}
              hint={`进行中 ${overall.doingCount} 个 · 待开始 ${overall.todoCount} 个`}
            />
            <StatCard
              icon={Check}
              label="总体完成率"
              value={`${overall.percentage}%`}
              hint={overall.effectiveCount === 0 ? '暂无有效任务' : '按有效任务自动计算'}
              footer={<Progress value={overall.percentage} className="mt-2 h-1.5" />}
            />
          </div>

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight">活跃路线</h2>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/roadmaps">
                  查看全部
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
            </div>
            {activeRoadmaps.length === 0 ? (
              <EmptyState
                icon={RouteIcon}
                title="暂无进行中的路线"
                description="新建一条学习路线，或把已归档的路线恢复为进行中，开始你的学习计划。"
                action={
                  <Button asChild>
                    <Link to="/roadmaps">前往学习路线</Link>
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
                {activeRoadmaps.map((summary) => (
                  <ActiveRoadmapCard key={summary.roadmap.id} summary={summary} />
                ))}
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle>近期任务</CardTitle>
                  {overdueCount > 0 && (
                    <Badge
                      variant="outline"
                      className="border-transparent bg-destructive/10 text-destructive"
                    >
                      已逾期 {overdueCount} 项
                    </Badge>
                  )}
                </div>
                <CardDescription>
                  已逾期任务优先展示并高亮提示，勾选即可打卡。
                </CardDescription>
              </CardHeader>
              <CardContent>
                {upcomingTasks.length === 0 ? (
                  <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
                    当前没有待办任务，去路线里添加新的学习任务吧。
                  </p>
                ) : (
                  <ul className="divide-y rounded-lg border">
                    {upcomingTasks.map((item) => {
                      const isCompleting = completingId === item.task.id;
                      const dueInfo = getTaskDueInfo(item.task);
                      const isOverdue = dueInfo.state === 'overdue';
                      return (
                        <li
                          key={item.task.id}
                          className={cn(
                            'flex items-start gap-3 px-3 py-3',
                            isOverdue && 'bg-destructive/[0.04]',
                          )}
                        >
                          <button
                            type="button"
                            aria-label={`标记「${item.task.title}」为已完成`}
                            title="完成打卡"
                            disabled={isCompleting}
                            onClick={() => void handleCompleteTask(item)}
                            className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border text-transparent transition-colors hover:border-emerald-500 hover:text-emerald-500 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
                          >
                            <Check className="size-3" />
                          </button>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openTaskSheet(item.task.id)}
                                title="打开任务详情"
                                className="min-w-0 text-left text-sm font-medium break-words hover:underline focus-visible:underline focus-visible:outline-none"
                              >
                                {item.task.title}
                              </button>
                              <PriorityBadge priority={item.task.priority} short />
                              {item.task.status === 'doing' && <TaskStatusBadge status="doing" />}
                              {isOverdue && (
                                <Badge
                                  variant="outline"
                                  className="border-transparent bg-destructive/10 text-destructive"
                                >
                                  {dueInfo.label}
                                </Badge>
                              )}
                              {dueInfo.state === 'today' && (
                                <Badge
                                  variant="outline"
                                  className="border-transparent bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                >
                                  今天到期
                                </Badge>
                              )}
                            </div>
                            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                              <span className="min-w-0 break-words">{item.roadmapTitle}</span>
                              <span>·</span>
                              <span className="min-w-0 break-words">{item.phaseTitle}</span>
                              {item.task.plannedDate && (
                                <>
                                  <span>·</span>
                                  <span
                                    className={cn(
                                      'inline-flex items-center gap-1',
                                      isOverdue &&
                                        'font-medium text-destructive',
                                    )}
                                  >
                                    <CalendarDays className="size-3" />
                                    {formatDate(item.task.plannedDate)}
                                  </span>
                                </>
                              )}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>最近完成</CardTitle>
                <CardDescription>最近打卡完成的 5 条学习任务。</CardDescription>
              </CardHeader>
              <CardContent>
                {recentCompleted.length === 0 ? (
                  <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
                    还没有完成的任务，从近期任务开始第一次打卡吧。
                  </p>
                ) : (
                  <ul className="divide-y rounded-lg border">
                    {recentCompleted.map((item) => (
                      <li key={item.task.id} className="flex items-start gap-2.5 px-3 py-2.5">
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => openTaskSheet(item.task.id)}
                            title="打开任务详情"
                            className="min-w-0 text-left text-sm break-words hover:underline focus-visible:underline focus-visible:outline-none"
                          >
                            {item.task.title}
                          </button>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {item.roadmapTitle} · {item.phaseTitle}
                          </p>
                        </div>
                        <span
                          className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground"
                          title={item.task.completedAt}
                        >
                          <Clock className="size-3" />
                          {formatDate(item.task.completedAt)}
                        </span>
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
