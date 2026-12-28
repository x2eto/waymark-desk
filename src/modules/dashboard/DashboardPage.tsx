import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">学习总览</h1>
        <p className="text-sm text-muted-foreground">查看当前学习路线、近期任务与整体进度。</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>工程底座已就绪</CardTitle>
          <CardDescription>数据层与示例路线已完成初始化，总览指标将在后续迭代中接入。</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          下一步将实现活跃路线进度、近期任务打卡与最近完成列表。
        </CardContent>
      </Card>
    </div>
  );
}
