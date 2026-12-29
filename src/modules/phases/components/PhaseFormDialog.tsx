import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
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
import { phaseFormSchema, type PhaseFormValues } from '@/types/schemas';
import type { Phase } from '@/types/entities';
import { joinLines } from '@/utils/text';
import { getUserFacingError } from '@/utils/errors';

interface PhaseFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 传入则为编辑，否则为新建 */
  phase?: Phase | null;
  onSubmit: (values: PhaseFormValues) => Promise<void>;
}

const EMPTY_VALUES: PhaseFormValues = {
  title: '',
  description: '',
  startDate: '',
  endDate: '',
  objectivesText: '',
  deliverablesText: '',
  acceptanceCriteriaText: '',
};

function toFormValues(phase?: Phase | null): PhaseFormValues {
  if (!phase) {
    return EMPTY_VALUES;
  }
  return {
    title: phase.title,
    description: phase.description ?? '',
    startDate: phase.startDate ?? '',
    endDate: phase.endDate ?? '',
    objectivesText: joinLines(phase.objectives),
    deliverablesText: joinLines(phase.deliverables),
    acceptanceCriteriaText: joinLines(phase.acceptanceCriteria),
  };
}

function hasAdvancedContent(phase?: Phase | null): boolean {
  if (!phase) {
    return false;
  }
  return (
    phase.objectives.length > 0 ||
    phase.deliverables.length > 0 ||
    phase.acceptanceCriteria.length > 0
  );
}

export function PhaseFormDialog({ open, onOpenChange, phase, onSubmit }: PhaseFormDialogProps) {
  const isEdit = Boolean(phase);
  const [saving, setSaving] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PhaseFormValues>({
    resolver: zodResolver(phaseFormSchema),
    defaultValues: EMPTY_VALUES,
  });

  useEffect(() => {
    if (open) {
      reset(toFormValues(phase));
      setAdvancedOpen(hasAdvancedContent(phase));
    }
  }, [open, phase, reset]);

  const submit = handleSubmit(async (values) => {
    setSaving(true);
    try {
      await onSubmit(values);
      toast.success(isEdit ? '阶段已更新' : '阶段已创建');
      onOpenChange(false);
    } catch (error) {
      console.error(error);
      toast.error(
        getUserFacingError(error, isEdit ? '更新阶段失败，请重试' : '创建阶段失败，请重试'),
      );
    } finally {
      setSaving(false);
    }
  });

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>{isEdit ? '编辑学习阶段' : '添加学习阶段'}</DialogTitle>
            <DialogDescription>
              将路线拆解为可执行的阶段；目标、交付物与验收标准均为选填。
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="phase-title">阶段名称</Label>
            <Input
              id="phase-title"
              placeholder="例如：阶段一：Web 工程基础"
              aria-invalid={Boolean(errors.title)}
              {...register('title')}
            />
            {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="phase-description">阶段说明</Label>
            <Textarea
              id="phase-description"
              rows={2}
              placeholder="这个阶段主要学习什么（选填）"
              aria-invalid={Boolean(errors.description)}
              {...register('description')}
            />
            {errors.description && (
              <p className="text-xs text-destructive">{errors.description.message}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="phase-start-date">开始日期</Label>
              <Input id="phase-start-date" type="date" {...register('startDate')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phase-end-date">结束日期</Label>
              <Input
                id="phase-end-date"
                type="date"
                aria-invalid={Boolean(errors.endDate)}
                {...register('endDate')}
              />
              {errors.endDate && (
                <p className="text-xs text-destructive">{errors.endDate.message}</p>
              )}
            </div>
          </div>

          <details
            open={advancedOpen}
            onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}
            className="rounded-lg border"
          >
            <summary className="cursor-pointer px-3 py-2 text-sm font-medium select-none">
              目标、交付物与验收标准（选填）
            </summary>
            <div className="space-y-3 border-t p-3">
              <div className="space-y-1.5">
                <Label htmlFor="phase-objectives">阶段目标（每行一条）</Label>
                <Textarea
                  id="phase-objectives"
                  rows={3}
                  placeholder="例如：熟悉 Vite + React 19 工程配置"
                  {...register('objectivesText')}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="phase-deliverables">交付物（每行一条）</Label>
                <Textarea
                  id="phase-deliverables"
                  rows={3}
                  placeholder="例如：可运行的工程模板"
                  {...register('deliverablesText')}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="phase-acceptance">验收标准（每行一条）</Label>
                <Textarea
                  id="phase-acceptance"
                  rows={3}
                  placeholder="例如：严格模式下无类型错误"
                  {...register('acceptanceCriteriaText')}
                />
              </div>
            </div>
          </details>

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
              {saving ? '保存中…' : isEdit ? '保存修改' : '添加阶段'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
