import { useParams } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function RoadmapDetailPage() {
  const { roadmapId } = useParams<{ roadmapId: string }>();
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">路线详情</h1>
        <p className="text-sm text-muted-foreground">路线 ID：{roadmapId}</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>工作台待接入</CardTitle>
          <CardDescription>阶段卡片、任务列表与内联快建将在后续迭代中实现。</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          将支持阶段折叠、上下移排序与任务打卡。
        </CardContent>
      </Card>
    </div>
  );
}
