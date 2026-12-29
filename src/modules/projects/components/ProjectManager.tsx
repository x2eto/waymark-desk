import { useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ExternalLink,
  FolderKanban,
  ImageOff,
  ImagePlus,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import {
  createProject,
  deleteProject,
  updateProject,
} from '@/database/repositories/project.repo';
import type { Project } from '@/types/entities';
import type { KnowledgeScope } from '@/types/knowledge';
import { projectFormSchema } from '@/types/schemas';
import {
  compressImageFile,
  estimateDataUrlBytes,
  formatFileSize,
  validateImageFile,
} from '@/utils/image';
import { formatDateTime } from '@/utils/date';
import { normalizeExternalUrl } from '@/utils/url';
import { getUserFacingError } from '@/utils/errors';

interface ProjectManagerProps {
  scope: KnowledgeScope;
  projects: Project[];
}

/** 项目成果管理：成果卡片（名称 / 封面图 / 外链）+ 本地图片压缩上传 + 编辑删除 */
export function ProjectManager({ scope, projects }: ProjectManagerProps) {
  const titleId = useId();
  const imageId = useId();
  const urlId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [image, setImage] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setTitle('');
    setImage('');
    setUrl('');
    setError(null);
    setPreviewError(false);
  }

  function startCreate() {
    closeForm();
    setFormOpen(true);
  }

  function startEdit(project: Project) {
    setEditingId(project.id);
    setTitle(project.title);
    setImage(project.image ?? '');
    setUrl(project.url ?? '');
    setError(null);
    setPreviewError(false);
    setFormOpen(true);
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    // 上传前前置拦截：类型不支持 / 空文件 / 超过 20MB 直接提示，不进入压缩流程
    const invalidMessage = validateImageFile(file);
    if (invalidMessage) {
      toast.error(invalidMessage);
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await compressImageFile(file);
      setImage(dataUrl);
      setPreviewError(false);
      if (error) {
        setError(null);
      }
      toast.success(`图片已压缩至 ${formatFileSize(estimateDataUrlBytes(dataUrl))}`);
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : '图片处理失败，请重试');
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = projectFormSchema.safeParse({ title, image, url });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? '请检查成果信息');
      return;
    }
    const imageValue = parsed.data.image ? parsed.data.image : undefined;
    const urlValue = parsed.data.url
      ? (normalizeExternalUrl(parsed.data.url) ?? undefined)
      : undefined;

    setSaving(true);
    try {
      if (editingId) {
        await updateProject(editingId, {
          title: parsed.data.title,
          image: imageValue,
          url: urlValue,
        });
        toast.success('项目成果已更新');
      } else {
        await createProject({
          ...scope,
          title: parsed.data.title,
          image: imageValue,
          url: urlValue,
        });
        toast.success('项目成果已添加');
      }
      closeForm();
    } catch (err) {
      console.error(err);
      toast.error(getUserFacingError(err, '保存项目成果失败，请重试'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) {
      return;
    }
    const targetId = deleteTarget.id;
    try {
      await deleteProject(targetId);
      toast.success('项目成果已删除');
      if (editingId === targetId) {
        closeForm();
      }
    } catch (err) {
      console.error(err);
      toast.error(getUserFacingError(err, '删除项目成果失败，请重试'));
      throw err;
    }
  }

  const isDataUrlImage = image.startsWith('data:');

  return (
    <section className="space-y-2.5" aria-label="项目成果">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <FolderKanban className="size-3.5" />
          <span>项目成果</span>
          {projects.length > 0 && (
            <span className="rounded-full bg-muted px-1.5 text-[10px] leading-4 text-muted-foreground">
              {projects.length}
            </span>
          )}
        </div>
        {!formOpen && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7"
            onClick={startCreate}
          >
            <Plus data-icon="inline-start" />
            添加成果
          </Button>
        )}
      </div>

      {formOpen && (
        <form
          className="space-y-3 rounded-lg border bg-background p-3"
          onSubmit={(event) => void handleSubmit(event)}
          noValidate
        >
          <p className="text-sm font-medium">{editingId ? '编辑项目成果' : '添加项目成果'}</p>

          <div className="space-y-1.5">
            <Label htmlFor={titleId}>成果名称</Label>
            <Input
              id={titleId}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (error) {
                  setError(null);
                }
              }}
              placeholder="例如：Waymark Desk 学习管理台"
              disabled={saving}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={imageId}>封面图片（可选）</Label>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                id={imageId}
                value={isDataUrlImage ? '' : image}
                onChange={(event) => {
                  setImage(event.target.value);
                  setPreviewError(false);
                  if (error) {
                    setError(null);
                  }
                }}
                placeholder="粘贴图片 URL，或点击右侧上传本地图片"
                inputMode="url"
                disabled={saving || uploading}
                className="min-w-0 flex-1 basis-48"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                aria-label="选择本地图片"
                onChange={(event) => void handleFileChange(event)}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving || uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus data-icon="inline-start" />
                {uploading ? '压缩中…' : '上传图片'}
              </Button>
            </div>
            {image && (
              <div className="space-y-1 rounded-md border bg-muted/30 p-2">
                {previewError ? (
                  <p className="flex items-center gap-1.5 px-1 py-3 text-xs text-destructive">
                    <ImageOff className="size-4 shrink-0" />
                    图片无法加载，请检查链接
                  </p>
                ) : (
                  <img
                    src={image}
                    alt="成果图片预览"
                    className="h-28 w-full rounded object-cover"
                    onError={() => setPreviewError(true)}
                  />
                )}
                <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span>
                    {isDataUrlImage
                      ? `本地图片已压缩至 ${formatFileSize(estimateDataUrlBytes(image))}`
                      : '使用外部图片链接'}
                  </span>
                  <button
                    type="button"
                    className="text-destructive hover:underline"
                    onClick={() => {
                      setImage('');
                      setPreviewError(false);
                    }}
                  >
                    移除图片
                  </button>
                </div>
              </div>
            )}
            <p className="text-[11px] text-muted-foreground">
              本地图片会自动压缩到最长边 ≤ 800px 且体积 ≤ 200KB。
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={urlId}>成果链接（可选）</Label>
            <Input
              id={urlId}
              value={url}
              onChange={(event) => {
                setUrl(event.target.value);
                if (error) {
                  setError(null);
                }
              }}
              placeholder="https://github.com/your-name/project"
              inputMode="url"
              disabled={saving}
            />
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
              disabled={saving || uploading}
              onClick={closeForm}
            >
              取消
            </Button>
            <Button type="submit" size="sm" disabled={saving || uploading}>
              {saving ? '保存中…' : editingId ? '保存成果' : '添加成果'}
            </Button>
          </div>
        </form>
      )}

      {projects.length === 0 && !formOpen ? (
        <p className="rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground">
          还没有项目成果，记录学习过程中完成的 Demo 或作品。
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {projects.map((project) => {
            const href = project.url ? normalizeExternalUrl(project.url) : null;
            return (
              <article
                key={project.id}
                className="overflow-hidden rounded-lg border bg-muted/20"
              >
                {project.image ? (
                  <img
                    src={project.image}
                    alt={`${project.title} 封面`}
                    loading="lazy"
                    className="h-28 w-full object-cover"
                  />
                ) : (
                  <div className="flex h-20 items-center justify-center bg-muted/40 text-muted-foreground">
                    <FolderKanban className="size-6" />
                  </div>
                )}
                <div className="space-y-1.5 p-2.5">
                  <p className="text-sm font-medium break-words">{project.title}</p>
                  <div className="flex items-center justify-between gap-2">
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`在新窗口打开：${href}`}
                        className="inline-flex min-w-0 items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline"
                      >
                        <ExternalLink className="size-3 shrink-0" />
                        <span className="truncate">打开链接</span>
                      </a>
                    ) : (
                      <span className="text-xs text-muted-foreground">未填写链接</span>
                    )}
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="编辑项目成果"
                        title="编辑项目成果"
                        onClick={() => startEdit(project)}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="删除项目成果"
                        title="删除项目成果"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(project)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    更新于 {formatDateTime(project.updatedAt)}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        title="删除项目成果？"
        description={
          <>
            <p>将永久删除项目成果「{deleteTarget?.title}」及其封面图片与链接记录。</p>
            <p>此操作无法撤销。</p>
          </>
        }
        confirmLabel="确认删除"
        onConfirm={handleDeleteConfirm}
      />
    </section>
  );
}
