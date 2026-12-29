import { useMemo } from 'react';
import { EChart, type ChartOption } from '@/components/charts/EChart';
import { useTheme } from '@/app/providers/ThemeProvider';
import { getChartPalette, getDataIndex } from '@/modules/statistics/components/chartTheme';
import type { StatusDistributionItem } from '@/services/statistics.service';
import { cn } from '@/utils/cn';

interface StatusDistributionChartProps {
  items: StatusDistributionItem[];
}

/** 任务状态分布环形图 + 右侧/下方图例计数 */
export function StatusDistributionChart({ items }: StatusDistributionChartProps) {
  const { resolvedTheme } = useTheme();
  const total = useMemo(() => items.reduce((sum, item) => sum + item.count, 0), [items]);
  const activeItems = useMemo(() => items.filter((item) => item.count > 0), [items]);

  const option = useMemo<ChartOption>(() => {
    const palette = getChartPalette(resolvedTheme);
    return {
      animationDuration: 450,
      tooltip: {
        trigger: 'item',
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        borderWidth: 1,
        padding: [8, 12],
        textStyle: { color: palette.tooltipText, fontSize: 12 },
        formatter: (params) => {
          const index = getDataIndex(params);
          const item = index === null ? undefined : activeItems[index];
          if (!item) {
            return '';
          }
          const percent = total === 0 ? 0 : Math.round((item.count / total) * 100);
          return `<div style="display:flex;align-items:center;gap:6px"><span style="display:inline-block;width:8px;height:8px;border-radius:9999px;background:${palette.status[item.status]}"></span><span>${item.label}：<b>${item.count}</b> 个（${percent}%）</span></div>`;
        },
      },
      series: [
        {
          name: '任务状态',
          type: 'pie',
          radius: ['58%', '78%'],
          center: ['50%', '50%'],
          avoidLabelOverlap: true,
          label: { show: false },
          labelLine: { show: false },
          emphasis: { scale: true, scaleSize: 4 },
          itemStyle: { borderColor: palette.pieBorder, borderWidth: 2, borderRadius: 4 },
          data: activeItems.map((item) => ({
            name: item.label,
            value: item.count,
            itemStyle: { color: palette.status[item.status] },
          })),
        },
      ],
    };
  }, [activeItems, total, resolvedTheme]);

  if (total === 0) {
    return (
      <p className="rounded-lg border border-dashed px-3 py-10 text-center text-sm text-muted-foreground">
        暂无任务数据，添加任务后可查看状态分布。
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_150px]">
      <div className="relative mx-auto w-full max-w-[240px]">
        <EChart option={option} height={220} ariaLabel="任务状态分布环形图" />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold tracking-tight">{total}</span>
          <span className="text-xs text-muted-foreground">总任务</span>
        </div>
      </div>
      <ul className="space-y-2 text-xs">
        {items.map((item) => {
          const percent = total === 0 ? 0 : Math.round((item.count / total) * 100);
          const dotClass: Record<StatusDistributionItem['status'], string> = {
            todo: 'bg-slate-400 dark:bg-slate-500',
            doing: 'bg-blue-500',
            done: 'bg-emerald-500',
            skipped: 'bg-slate-300 dark:bg-slate-600',
          };
          return (
            <li key={item.status} className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-muted-foreground">
                <span className={cn('size-2 rounded-full', dotClass[item.status])} />
                {item.label}
              </span>
              <span className="font-medium tabular-nums">
                {item.count}
                <span className="ml-1 font-normal text-muted-foreground">({percent}%)</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
