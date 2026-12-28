import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function RoadmapsPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">学习路线</h1>
        <p className="text-sm text-muted-foreground">管理多条学习路线的阶段与任务。</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>路线列表待接入</CardTitle>
          <CardDescription>路由骨架已就绪，路线列表与 CRUD 交互将在后续迭代中实现。</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          将支持按状态筛选、创建路线与进入路线详情页。
        </CardContent>
      </Card>
    </div>
  );
}
