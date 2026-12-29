import { useId, useState } from 'react';
import { ChevronDown, NotebookPen, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { MarkdownEditor, MarkdownPreview } from '@/modules/notes/components/MarkdownEditor';
import { createNote, deleteNote, updateNote } from '@/database/repositories/note.repo';
import type { Note } from '@/types/entities';
import type { KnowledgeScope } from '@/types/knowledge';
import { noteFormSchema } from '@/types/schemas';
import { cn } from '@/utils/cn';
import { formatDateTime } from '@/utils/date';
import { markdownExcerpt } from '@/utils/text';
import { getUserFacingError } from '@/utils/errors';

interface NoteManagerProps {
  scope: KnowledgeScope;
  notes: Note[];
  /** 任务抽屉等窄容器内默认使用纯编辑视图，阶段卡片使用实时分栏预览 */
  editorPreview?: 'live' | 'edit';
}

type EditorState = { mode: 'create' } | { mode: 'edit'; note: Note } | null;

/** 学习笔记管理：Markdown 编辑 / 预览，按 updatedAt 倒序展示 */
export function NoteManager({ scope, notes, editorPreview = 'live' }: NoteManagerProps) {
  const titleId = useId();
  const [editor, setEditor] = useState<EditorState>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Note | null>(null);

  function resetEditor() {
    setEditor(null);
    setError(null);
  }

  function startCreate() {
    setEditor({ mode: 'create' });
    setTitle('');
    setContent('');
    setError(null);
    setExpandedId(null);
  }

  function startEdit(note: Note) {
    setEditor({ mode: 'edit', note });
    setTitle(note.title);
    setContent(note.content);
    setError(null);
  }

  async function handleSave() {
    const parsed = noteFormSchema.safeParse({ title, content });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? '请检查笔记内容');
      return;
    }
    setSaving(true);
    try {
      if (editor?.mode === 'edit') {
        await updateNote(editor.note.id, {
          title: parsed.data.title,
          content: parsed.data.content,
        });
        toast.success('笔记已更新');
      } else {
        await createNote({
          ...scope,
          title: parsed.data.title,
          content: parsed.data.content,
        });
        toast.success('笔记已保存');
      }
      resetEditor();
    } catch (err) {
      console.error(err);
      toast.error(getUserFacingError(err, '保存笔记失败，请重试'));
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
      await deleteNote(targetId);
      toast.success('笔记已删除');
      if (expandedId === targetId) {
        setExpandedId(null);
      }
      if (editor?.mode === 'edit' && editor.note.id === targetId) {
        resetEditor();
      }
    } catch (err) {
      console.error(err);
      toast.error(getUserFacingError(err, '删除笔记失败，请重试'));
      throw err;
    }
  }

  return (
    <section className="space-y-2.5" aria-label="学习笔记">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <NotebookPen className="size-3.5" />
          <span>学习笔记</span>
          {notes.length > 0 && (
            <span className="rounded-full bg-muted px-1.5 text-[10px] leading-4 text-muted-foreground">
              {notes.length}
            </span>
          )}
        </div>
        {!editor && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7"
            onClick={startCreate}
          >
            <Plus data-icon="inline-start" />
            写笔记
          </Button>
        )}
      </div>

      {editor && (
        <div className="space-y-3 rounded-lg border bg-background p-3">
          <div className="space-y-1.5">
            <Label htmlFor={titleId}>
              {editor.mode === 'edit' ? '编辑笔记' : '新建笔记'}
            </Label>
            <Input
              id={titleId}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (error) {
                  setError(null);
                }
              }}
              placeholder="例如：阶段一学习要点"
              aria-invalid={Boolean(error) && title.trim().length === 0}
              disabled={saving}
            />
          </div>
          <MarkdownEditor
            value={content}
            onChange={(next) => {
              setContent(next);
              if (error) {
                setError(null);
              }
            }}
            height={editorPreview === 'live' ? 280 : 240}
            preview={editorPreview}
            placeholder="支持 Markdown 语法：标题、列表、代码块、引用等…"
          />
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
              onClick={resetEditor}
            >
              取消
            </Button>
            <Button type="button" size="sm" disabled={saving} onClick={() => void handleSave()}>
              {saving ? '保存中…' : '保存笔记'}
            </Button>
          </div>
        </div>
      )}

      {notes.length === 0 && !editor ? (
        <p className="rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground">
          还没有笔记，记录下学习过程中的要点与思考。
        </p>
      ) : (
        <ul className="space-y-2">
          {notes.map((note) => {
            const expanded = expandedId === note.id;
            const hasContent = note.content.trim().length > 0;
            return (
              <li
                key={note.id}
                className={cn(
                  'overflow-hidden rounded-lg border bg-muted/20',
                  editor?.mode === 'edit' && editor.note.id === note.id && 'border-primary/40',
                )}
              >
                <div className="flex items-start justify-between gap-2 px-3 py-2">
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    aria-expanded={expanded}
                    title={expanded ? '收起笔记内容' : '展开查看笔记内容'}
                    onClick={() => setExpandedId(expanded ? null : note.id)}
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-medium">{note.title}</span>
                      <ChevronDown
                        className={cn(
                          'size-3.5 shrink-0 text-muted-foreground transition-transform',
                          expanded && 'rotate-180',
                        )}
                      />
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      更新于 {formatDateTime(note.updatedAt)}
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="编辑笔记"
                      title="编辑笔记"
                      onClick={() => startEdit(note)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="删除笔记"
                      title="删除笔记"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(note)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
                {expanded ? (
                  <div className="border-t px-3 py-3">
                    {hasContent ? (
                      <MarkdownPreview source={note.content} />
                    ) : (
                      <p className="text-sm text-muted-foreground">这篇笔记还没有内容。</p>
                    )}
                  </div>
                ) : (
                  hasContent && (
                    <p className="line-clamp-2 border-t px-3 py-2 text-xs text-muted-foreground">
                      {markdownExcerpt(note.content)}
                    </p>
                  )
                )}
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
        title="删除笔记？"
        description={
          <>
            <p>将永久删除笔记「{deleteTarget?.title}」及其 Markdown 内容。</p>
            <p>此操作无法撤销。</p>
          </>
        }
        confirmLabel="确认删除"
        onConfirm={handleDeleteConfirm}
      />
    </section>
  );
}
