import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { roadmapFormSchema, type RoadmapFormValues } from '@/types/schemas';
import type { Roadmap } from '@/types/entities';
import { ROADMAP_STATUS_OPTIONS } from '@/utils/labels';
import { getUserFacingError } from '@/utils/errors';

interface RoadmapFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 传入则为编辑，否则为新建 */
  roadmap?: Roadmap | null;
  onSubmit: (values: RoadmapFormValues) => Promise<void>;
}

const EMPTY_VALUES: RoadmapFormValues = {
  title: '',
  description: '',
  status: 'active',
  startDate: '',
  targetDate: '',
};

function toFormValues(roadmap?: Roadmap | null): RoadmapFormValues {
  if (!roadmap) {
    return EMPTY_VALUES;
  }
  return {
    title: roadmap.title,
    description: roadmap.description ?? '',
    status: roadmap.status,
    startDate: roadmap.startDate ?? '',
    targetDate: roadmap.targetDate ?? '',
  };
}

export function RoadmapFormDialog({
  open,
  onOpenChange,
  roadmap,
  onSubmit,
}: RoadmapFormDialogProps) {
  const isEdit = Boolean(roadmap);
  const [saving, setSaving] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RoadmapFormValues>({
    resolver: zodResolver(roadmapFormSchema),
    defaultValues: EMPTY_VALUES,
  });

  useEffect(() => {
    if (open) {
      reset(toFormValues(roadmap));
    }
  }, [open, roadmap, reset]);

  const submit = handleSubmit(async (values) => {
    setSaving(true);
    try {
      await onSubmit(values);
      toast.success(isEdit ? '路线已更新' : '路线已创建');
      onOpenChange(false);
    } catch (error) {
      console.error(error);
      toast.error(
        getUserFacingError(error, isEdit ? '更新路线失败，请重试' : '创建路线失败，请重试'),
      );
    } finally {
      setSaving(false);
    }
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>{isEdit ? '编辑学习路线' : '新建学习路线'}</DialogTitle>
            <DialogDescription>
              {isEdit ? '更新路线的基本信息与状态。' : '先创建一条路线，再逐步拆解阶段与任务。'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="roadmap-title">路线名称</Label>
            <Input
              id="roadmap-title"
              placeholder="例如：AI 全栈工程师学习路线"
              aria-invalid={Boolean(errors.title)}
              {...register('title')}
            />
            {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="roadmap-description">路线简介</Label>
            <Textarea
              id="roadmap-description"
              rows={3}
              placeholder="学习目标、范围与预期成果（选填）"
              aria-invalid={Boolean(errors.description)}
              {...register('description')}
            />
            {errors.description && (
              <p className="text-xs text-destructive">{errors.description.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="roadmap-status">路线状态</Label>
            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="roadmap-status" className="w-full">
                    <SelectValue placeholder="选择状态" />
                  </SelectTrigger>
                  <SelectContent>
                    {ROADMAP_STATUS_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="roadmap-start-date">开始日期</Label>
              <Input id="roadmap-start-date" type="date" {...register('startDate')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="roadmap-target-date">目标完成日期</Label>
              <Input
                id="roadmap-target-date"
                type="date"
                aria-invalid={Boolean(errors.targetDate)}
                {...register('targetDate')}
              />
              {errors.targetDate && (
                <p className="text-xs text-destructive">{errors.targetDate.message}</p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => onOpenChange(false)}
            >
              取消
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? '保存中…' : isEdit ? '保存修改' : '创建路线'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
