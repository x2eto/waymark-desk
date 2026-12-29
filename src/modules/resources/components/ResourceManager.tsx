import { useId, useState, type FormEvent } from 'react';
import { ExternalLink, Link2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { createResource, deleteResource } from '@/database/repositories/resource.repo';
import type { Resource, ResourceType } from '@/types/entities';
import type { KnowledgeScope } from '@/types/knowledge';
import { resourceFormSchema } from '@/types/schemas';
import { RESOURCE_TYPE_LABELS, RESOURCE_TYPE_OPTIONS } from '@/utils/labels';
import { normalizeExternalUrl } from '@/utils/url';
import { getUserFacingError } from '@/utils/errors';

interface ResourceManagerProps {
  scope: KnowledgeScope;
  resources: Resource[];
}

/** 参考资料管理：内联快速新增（名称 / 链接 / 类型）、列表外链跳转与删除 */
export function ResourceManager({ scope, resources }: ResourceManagerProps) {
  const titleId = useId();
  const urlId = useId();
  const typeId = useId();
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [type, setType] = useState<ResourceType>('documentation');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Resource | null>(null);

  function closeForm() {
    setFormOpen(false);
    setTitle('');
    setUrl('');
    setType('documentation');
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = resourceFormSchema.safeParse({ title, url, type });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? '请检查资料信息');
      return;
    }
    setSaving(true);
    try {
      await createResource({
        ...scope,
        title: parsed.data.title,
        url: parsed.data.url,
        type: parsed.data.type,
      });
      toast.success('参考资料已添加');
      closeForm();
    } catch (err) {
      console.error(err);
      toast.error(getUserFacingError(err, '添加参考资料失败，请重试'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) {
      return;
    }
    try {
      await deleteResource(deleteTarget.id);
      toast.success('参考资料已删除');
    } catch (err) {
      console.error(err);
      toast.error(getUserFacingError(err, '删除参考资料失败，请重试'));
      throw err;
    }
  }

  return (
    <section className="space-y-2.5" aria-label="参考资料">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Link2 className="size-3.5" />
          <span>参考资料</span>
          {resources.length > 0 && (
            <span className="rounded-full bg-muted px-1.5 text-[10px] leading-4 text-muted-foreground">
              {resources.length}
            </span>
          )}
        </div>
        {!formOpen && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7"
            onClick={() => setFormOpen(true)}
          >
            <Plus data-icon="inline-start" />
            添加资料
          </Button>
        )}
      </div>

      {formOpen && (
        <form
          className="space-y-3 rounded-lg border bg-background p-3"
          onSubmit={(event) => void handleSubmit(event)}
          noValidate
        >
          <div className="space-y-1.5">
            <Label htmlFor={titleId}>资料名称</Label>
            <Input
              id={titleId}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (error) {
                  setError(null);
                }
              }}
              placeholder="例如：React 官方文档"
              disabled={saving}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_9rem]">
            <div className="space-y-1.5">
              <Label htmlFor={urlId}>资料链接</Label>
              <Input
                id={urlId}
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  if (error) {
                    setError(null);
                  }
                }}
                placeholder="https://react.dev/learn"
                inputMode="url"
                disabled={saving}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={typeId}>资料类型</Label>
              <Select value={type} onValueChange={(value) => setType(value as ResourceType)}>
                <SelectTrigger id={typeId} className="w-full" disabled={saving}>
                  <SelectValue placeholder="选择类型" />
                </SelectTrigger>
                <SelectContent>
                  {RESOURCE_TYPE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={closeForm}
            >
              取消
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? '添加中…' : '添加资料'}
            </Button>
          </div>
        </form>
      )}

      {resources.length === 0 && !formOpen ? (
        <p className="rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground">
          还没有参考资料，把常用文档、教程和仓库链接收口到这里。
        </p>
      ) : (
        <ul className="space-y-1.5">
          {resources.map((resource) => {
            const href = normalizeExternalUrl(resource.url);
            return (
              <li
                key={resource.id}
                className="flex items-start gap-2.5 rounded-lg border bg-muted/20 px-3 py-2"
              >
                <Badge variant="secondary" className="mt-0.5 shrink-0">
                  {RESOURCE_TYPE_LABELS[resource.type]}
                </Badge>
                <div className="min-w-0 flex-1">
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`在新窗口打开：${resource.title}`}
                      className="inline-flex max-w-full items-center gap-1 text-sm font-medium hover:underline"
                    >
                      <span className="truncate">{resource.title}</span>
                      <ExternalLink className="size-3 shrink-0 text-muted-foreground" />
                    </a>
                  ) : (
                    <span className="text-sm font-medium break-words">{resource.title}</span>
                  )}
                  <p className="truncate text-xs text-muted-foreground" title={resource.url}>
                    {resource.url}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="删除资料"
                  title="删除资料"
                  className="shrink-0 text-destructive hover:text-destructive"
                  onClick={() => setDeleteTarget(resource)}
                >
                  <Trash2 />
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title="删除参考资料？"
        description={
          <>
            <p>将删除参考资料「{deleteTarget?.title}」的链接记录，不会影响外部网站。</p>
            <p>此操作无法撤销。</p>
          </>
        }
        confirmLabel="确认删除"
        onConfirm={handleDeleteConfirm}
      />
    </section>
  );
}
