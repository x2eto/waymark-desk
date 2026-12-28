import { useMemo } from 'react';
import { EChart, type ChartOption } from '@/components/charts/EChart';
import { useTheme } from '@/app/providers/ThemeProvider';
import { getChartPalette, getDataIndex } from '@/modules/statistics/components/chartTheme';
import type { RoadmapProgressItem } from '@/services/statistics.service';
import { ROADMAP_STATUS_LABELS } from '@/utils/labels';

interface RoadmapComparisonChartProps {
  items: RoadmapProgressItem[];
}

/** 多路线进度横向对比柱状图（按完成率降序，最高的一条显示在最上方） */
export function RoadmapComparisonChart({ items }: RoadmapComparisonChartProps) {
  const { resolvedTheme } = useTheme();

  // ECharts 类目轴默认自下而上排列，反转后让完成率最高的路线显示在最上面
  const ordered = useMemo(() => [...items].reverse(), [items]);
  const height = Math.min(480, Math.max(200, items.length * 44 + 36));

  const option = useMemo<ChartOption>(() => {
    const palette = getChartPalette(resolvedTheme);
    return {
      animationDuration: 450,
      grid: { top: 8, right: 48, bottom: 8, left: 8, containLabel: true },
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
          const item = index === null ? undefined : ordered[index];
          if (!item) {
            return '';
          }
          return `<div style="font-weight:600;margin-bottom:2px;max-width:220px;white-space:normal">${item.title}</div><div>状态：${ROADMAP_STATUS_LABELS[item.status]}</div><div>完成率：<b>${item.progress.percentage}%</b>（已完成 ${item.progress.doneCount} / ${item.progress.effectiveCount} 个有效任务）</div>`;
        },
      },
      xAxis: {
        type: 'value',
        min: 0,
        max: 100,
        interval: 25,
        axisLabel: { formatter: '{value}%', color: palette.mutedText, fontSize: 11 },
        splitLine: { lineStyle: { color: palette.splitLine, type: 'dashed' } },
      },
      yAxis: {
        type: 'category',
        data: ordered.map((item) => item.title),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: palette.axisLine } },
        axisLabel: {
          color: palette.text,
          fontSize: 12,
          width: 150,
          overflow: 'truncate',
        },
      },
      series: [
        {
          name: '完成率',
          type: 'bar',
          barMaxWidth: 16,
          showBackground: true,
          backgroundStyle: { color: palette.track, borderRadius: [0, 4, 4, 0] },
          label: {
            show: true,
            position: 'right',
            formatter: '{c}%',
            color: palette.mutedText,
            fontSize: 11,
          },
          data: ordered.map((item) => ({
            value: item.progress.percentage,
            itemStyle: { color: palette.primaryStrong, borderRadius: [0, 4, 4, 0] },
          })),
        },
      ],
    };
  }, [ordered, resolvedTheme]);

  return <EChart option={option} height={height} ariaLabel="多路线完成率横向对比柱状图" />;
}
