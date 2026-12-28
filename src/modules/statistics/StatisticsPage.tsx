import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function StatisticsPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">学习统计</h1>
        <p className="text-sm text-muted-foreground">查看各路线进度对比与任务分布。</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>统计页待接入</CardTitle>
          <CardDescription>M1 简版统计将在后续迭代中实现，M2 引入 ECharts 图表。</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          将展示路线进度横向对比与任务状态分布计数。
        </CardContent>
      </Card>
    </div>
  );
}
