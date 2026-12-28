import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function DataManagementPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">数据管理</h1>
        <p className="text-sm text-muted-foreground">导入导出学习数据、复制 AI Prompt 与清理本地数据。</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>数据管理待接入</CardTitle>
          <CardDescription>全量 JSON 导入导出与 AI 树形 JSON 导入将在后续迭代中实现。</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          将支持导出备份、导入校验、示例重置与清空本地数据。
        </CardContent>
      </Card>
    </div>
  );
}
