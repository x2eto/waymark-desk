import { useMemo } from 'react';
import { EChart, type ChartOption } from '@/components/charts/EChart';
import { useTheme } from '@/app/providers/ThemeProvider';
import { getChartPalette, getDataIndex } from '@/modules/statistics/components/chartTheme';
import type { WeeklyCompletionPoint } from '@/services/statistics.service';

interface WeeklyTrendChartProps {
  points: WeeklyCompletionPoint[];
}

/** 近 N 周每周完成任务数柱状图（本周柱体高亮） */
export function WeeklyTrendChart({ points }: WeeklyTrendChartProps) {
  const { resolvedTheme } = useTheme();

  const option = useMemo<ChartOption>(() => {
    const palette = getChartPalette(resolvedTheme);
    return {
      animationDuration: 450,
      grid: { top: 16, right: 8, bottom: 8, left: 8, containLabel: true },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow', shadowStyle: { color: palette.shadow } },
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        borderWidth: 1,
        padding: [8, 12],
        textStyle: { color: palette.tooltipText, fontSize: 12 },
        formatter: (params) => {
          const index = getDataIndex(params);
          const point = index === null ? undefined : points[index];
          if (!point) {
            return '';
          }
          return `<div style="font-weight:600;margin-bottom:2px">${point.rangeLabel}${point.isCurrentWeek ? '（本周）' : ''}</div><div>完成任务：<b>${point.count}</b> 个</div>`;
        },
      },
      xAxis: {
        type: 'category',
        data: points.map((point) => point.label),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: palette.axisLine } },
        axisLabel: { color: palette.mutedText, fontSize: 11, interval: 0, hideOverlap: true },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: palette.splitLine, type: 'dashed' } },
        axisLabel: { color: palette.mutedText, fontSize: 11 },
      },
      series: [
        {
          name: '完成任务',
          type: 'bar',
          barMaxWidth: 26,
          data: points.map((point) => ({
            value: point.count,
            itemStyle: {
              color: point.isCurrentWeek ? palette.primaryStrong : palette.primary,
              borderRadius: [4, 4, 0, 0],
            },
          })),
        },
      ],
    };
  }, [points, resolvedTheme]);

  return (
    <EChart
      option={option}
      height={268}
      ariaLabel={`近 ${points.length} 周每周完成任务数柱状图`}
    />
  );
}
