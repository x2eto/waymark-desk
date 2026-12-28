import { describe, expect, it } from 'vitest';
import { buildStatisticsSnapshot } from '@/services/statistics.service';
import type { Roadmap, Task } from '@/types/entities';

const NOW = new Date(2026, 11, 28, 10, 0, 0); // 2026-12-28 周一

function makeRoadmap(overrides: Partial<Roadmap> = {}): Roadmap {
  return {
    id: 'roadmap-1',
    title: '路线一',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: crypto.randomUUID(),
    roadmapId: 'roadmap-1',
    phaseId: 'phase-1',
    title: '任务',
    status: 'todo',
    priority: 'medium',
    sortOrder: 0,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function localIso(year: number, month: number, day: number, hour = 12): string {
  return new Date(year, month - 1, day, hour).toISOString();
}

describe('statistics.service', () => {
  it('handles empty data without NaN', () => {
    const snapshot = buildStatisticsSnapshot({ roadmaps: [], tasks: [], now: NOW });
    expect(snapshot.totalRoadmaps).toBe(0);
    expect(snapshot.overall.percentage).toBe(0);
    expect(snapshot.overall.effectiveCount).toBe(0);
    expect(snapshot.thisWeekCompleted).toBe(0);
    expect(snapshot.weeklyTrend).toHaveLength(8);
    expect(snapshot.weeklyTrend.every((point) => point.count === 0)).toBe(true);
    expect(snapshot.overdueCount).toBe(0);
    expect(snapshot.roadmapComparison).toEqual([]);
    expect(snapshot.statusDistribution.map((item) => item.count)).toEqual([0, 0, 0, 0]);
  });

  it('builds 8 weekly buckets starting Monday with completion counts', () => {
    const tasks = [
      makeTask({ status: 'done', completedAt: localIso(2026, 12, 28) }), // 本周一
      makeTask({ status: 'done', completedAt: localIso(2026, 12, 27) }), // 上周日
      makeTask({ status: 'done', completedAt: localIso(2026, 12, 21) }), // 上周一
      makeTask({ status: 'done', completedAt: localIso(2026, 11, 9) }), // 7 周前（最早桶）
      makeTask({ status: 'done', completedAt: localIso(2026, 11, 8) }), // 8 周前，超出范围
      makeTask({ status: 'done', completedAt: localIso(2026, 12, 23), roadmapId: 'roadmap-archived' }),
    ];
    const roadmaps = [makeRoadmap(), makeRoadmap({ id: 'roadmap-archived', title: '归档', status: 'archived' })];

    const snapshot = buildStatisticsSnapshot({ roadmaps, tasks, now: NOW });
    expect(snapshot.weeklyTrend).toHaveLength(8);
    expect(snapshot.weeklyTrend[0]).toMatchObject({
      weekStart: '2026-11-09',
      weekEnd: '2026-11-15',
      label: '11/09',
      rangeLabel: '11/09 – 11/15',
      count: 1,
      isCurrentWeek: false,
    });
    expect(snapshot.weeklyTrend[6]).toMatchObject({
      weekStart: '2026-12-21',
      count: 2,
    });
    expect(snapshot.weeklyTrend[7]).toMatchObject({
      weekStart: '2026-12-28',
      weekEnd: '2027-01-03',
      count: 1,
      isCurrentWeek: true,
    });
    expect(snapshot.thisWeekCompleted).toBe(1);
    expect(snapshot.overall.totalCount).toBe(5);
    expect(snapshot.overall.doneCount).toBe(5);
  });

  it('excludes archived roadmaps from all metrics and distributions', () => {
    const roadmaps = [
      makeRoadmap({ id: 'r1', title: '进行中' }),
      makeRoadmap({ id: 'r2', title: '已完成', status: 'completed' }),
      makeRoadmap({ id: 'r3', title: '归档', status: 'archived' }),
    ];
    const tasks = [
      makeTask({ roadmapId: 'r1', status: 'todo' }),
      makeTask({ roadmapId: 'r1', status: 'doing' }),
      makeTask({ roadmapId: 'r1', status: 'done', completedAt: localIso(2026, 12, 28) }),
      makeTask({ roadmapId: 'r1', status: 'skipped' }),
      makeTask({ roadmapId: 'r2', status: 'done', completedAt: localIso(2026, 12, 20) }),
      makeTask({ roadmapId: 'r3', status: 'todo', plannedDate: '2026-12-01' }),
      makeTask({ roadmapId: 'r3', status: 'done', completedAt: localIso(2026, 12, 28) }),
    ];

    const snapshot = buildStatisticsSnapshot({ roadmaps, tasks, now: NOW });
    expect(snapshot.totalRoadmaps).toBe(2);
    expect(snapshot.overall).toMatchObject({
      totalCount: 5,
      effectiveCount: 4,
      doneCount: 2,
      doingCount: 1,
      todoCount: 1,
      skippedCount: 1,
      percentage: 50,
    });
    expect(snapshot.statusDistribution).toEqual([
      { status: 'todo', label: '待开始', count: 1 },
      { status: 'doing', label: '进行中', count: 1 },
      { status: 'done', label: '已完成', count: 2 },
      { status: 'skipped', label: '已跳过', count: 1 },
    ]);
    expect(snapshot.overdueCount).toBe(0);
    expect(snapshot.roadmapComparison.map((item) => item.roadmapId)).toEqual(['r2', 'r1']);
    expect(snapshot.roadmapComparison[0].progress.percentage).toBe(100);
    expect(snapshot.roadmapComparison[1].progress.percentage).toBe(33);
  });

  it('computes overdue tasks, due soon counts and ordering', () => {
    const tasks = [
      makeTask({ title: '逾期较久-低', plannedDate: '2026-12-20', priority: 'low' }),
      makeTask({ title: '逾期较短-高', plannedDate: '2026-12-27', priority: 'high', status: 'doing' }),
      makeTask({ title: '逾期较短-中', plannedDate: '2026-12-27', priority: 'medium' }),
      makeTask({ title: '今天到期', plannedDate: '2026-12-28' }),
      makeTask({ title: '三天后到期', plannedDate: '2026-12-31' }),
      makeTask({ title: '八天后到期', plannedDate: '2027-01-05' }),
      makeTask({ title: '已完成不算', plannedDate: '2026-12-01', status: 'done', completedAt: localIso(2026, 12, 2) }),
      makeTask({ title: '无日期' }),
    ];

    const snapshot = buildStatisticsSnapshot({ roadmaps: [makeRoadmap()], tasks, now: NOW });
    expect(snapshot.overdueCount).toBe(3);
    expect(snapshot.overdueTasks.map((entry) => [entry.task.title, entry.overdueDays])).toEqual([
      ['逾期较久-低', 8],
      ['逾期较短-高', 1],
      ['逾期较短-中', 1],
    ]);
    expect(snapshot.dueSoonCount).toBe(2); // 今天 + 3 天后（7 天内）
  });

  it('sorts roadmap comparison by completion rate then effective task count', () => {
    const roadmaps = [
      makeRoadmap({ id: 'a', title: 'A' }),
      makeRoadmap({ id: 'b', title: 'B' }),
      makeRoadmap({ id: 'c', title: 'C' }),
    ];
    const tasks = [
      makeTask({ roadmapId: 'a', status: 'done', completedAt: localIso(2026, 12, 28) }),
      makeTask({ roadmapId: 'a', status: 'todo' }),
      makeTask({ roadmapId: 'b', status: 'done', completedAt: localIso(2026, 12, 28) }),
      makeTask({ roadmapId: 'b', status: 'todo' }),
      makeTask({ roadmapId: 'b', status: 'todo' }),
      makeTask({ roadmapId: 'b', status: 'todo' }),
      makeTask({ roadmapId: 'c', status: 'done', completedAt: localIso(2026, 12, 28) }),
      makeTask({ roadmapId: 'c', status: 'done', completedAt: localIso(2026, 12, 28) }),
    ];

    const snapshot = buildStatisticsSnapshot({ roadmaps, tasks, now: NOW });
    expect(snapshot.roadmapComparison.map((item) => item.roadmapId)).toEqual(['c', 'a', 'b']);
    expect(snapshot.roadmapComparison.map((item) => item.progress.percentage)).toEqual([100, 50, 25]);
  });

  it('supports custom week range', () => {
    const snapshot = buildStatisticsSnapshot({
      roadmaps: [makeRoadmap()],
      tasks: [],
      now: NOW,
      weeks: 4,
    });
    expect(snapshot.weeklyTrend).toHaveLength(4);
    expect(snapshot.weeklyTrend[0].weekStart).toBe('2026-12-07');
    expect(snapshot.weeklyTrend[3].weekStart).toBe('2026-12-28');
  });
});
