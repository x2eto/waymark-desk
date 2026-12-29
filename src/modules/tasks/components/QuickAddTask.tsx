import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createTask } from '@/database/repositories/task.repo';
import { getUserFacingError } from '@/utils/errors';

interface QuickAddTaskProps {
  roadmapId: string;
  phaseId: string;
  phaseTitle: string;
}

/** 阶段内任务内联快建：输入标题按 Enter 立即创建 todo 任务 */
export function QuickAddTask({ roadmapId, phaseId, phaseTitle }: QuickAddTaskProps) {
  const [title, setTitle] = useState('');
  const [adding, setAdding] = useState(false);
  const trimmed = title.trim();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trimmed || adding) {
      return;
    }
    setAdding(true);
    try {
      await createTask({ roadmapId, phaseId, title: trimmed });
      setTitle('');
    } catch (error) {
      console.error(error);
      toast.error(getUserFacingError(error, '创建任务失败，请重试'));
    } finally {
      setAdding(false);
    }
  }

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="flex items-center gap-1.5 border-t px-3 py-2"
    >
      <Plus className="size-4 shrink-0 text-muted-foreground" />
      <Input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          // 中文输入法候选确认时按 Enter 不应触发提交
          if (event.key === 'Enter' && event.nativeEvent.isComposing) {
            event.preventDefault();
          }
        }}
        placeholder="输入任务标题，按 Enter 快速创建"
        aria-label={`为「${phaseTitle}」快速添加任务`}
        disabled={adding}
        className="h-7 flex-1 border-transparent bg-transparent px-1 shadow-none focus-visible:border-transparent focus-visible:ring-0 dark:bg-transparent"
      />
      {trimmed && (
        <Button type="submit" variant="secondary" size="xs" disabled={adding}>
          {adding ? '添加中…' : '添加'}
        </Button>
      )}
    </form>
  );
}
