import type { TaskStatus } from '@/types/entities';

export type ChartThemeMode = 'light' | 'dark';

export interface ChartPalette {
  text: string;
  mutedText: string;
  splitLine: string;
  axisLine: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  primary: string;
  primaryStrong: string;
  track: string;
  shadow: string;
  pieBorder: string;
  status: Record<TaskStatus, string>;
}

const LIGHT_PALETTE: ChartPalette = {
  text: '#18181b',
  mutedText: '#71717a',
  splitLine: '#e4e4e7',
  axisLine: '#d4d4d8',
  tooltipBg: '#ffffff',
  tooltipBorder: '#e4e4e7',
  tooltipText: '#18181b',
  primary: '#60a5fa',
  primaryStrong: '#2563eb',
  track: '#f4f4f5',
  shadow: 'rgba(0, 0, 0, 0.04)',
  pieBorder: '#ffffff',
  status: {
    todo: '#94a3b8',
    doing: '#3b82f6',
    done: '#10b981',
    skipped: '#cbd5e1',
  },
};

const DARK_PALETTE: ChartPalette = {
  text: '#fafafa',
  mutedText: '#a1a1aa',
  splitLine: 'rgba(255, 255, 255, 0.08)',
  axisLine: 'rgba(255, 255, 255, 0.18)',
  tooltipBg: '#18181b',
  tooltipBorder: 'rgba(255, 255, 255, 0.14)',
  tooltipText: '#fafafa',
  primary: '#60a5fa',
  primaryStrong: '#3b82f6',
  track: 'rgba(255, 255, 255, 0.06)',
  shadow: 'rgba(255, 255, 255, 0.04)',
  pieBorder: '#18181b',
  status: {
    todo: '#64748b',
    doing: '#60a5fa',
    done: '#34d399',
    skipped: '#475569',
  },
};

/** ECharts 使用 Canvas 绘制，无法直接解析 CSS 变量，这里按主题提供具体色值 */
export function getChartPalette(mode: ChartThemeMode): ChartPalette {
  return mode === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
}

/** 从 ECharts 提示框回调参数中取出数据项下标 */
export function getDataIndex(params: unknown): number | null {
  const list = Array.isArray(params) ? params : [params];
  const first = list[0] as { dataIndex?: unknown } | undefined;
  return typeof first?.dataIndex === 'number' ? first.dataIndex : null;
}
