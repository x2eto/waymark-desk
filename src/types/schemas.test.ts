import { describe, expect, it } from 'vitest';
import { phaseFormSchema, roadmapFormSchema } from '@/types/schemas';

describe('roadmapFormSchema', () => {
  const base = {
    title: '前端进阶',
    description: '',
    status: 'active' as const,
    startDate: '2026-01-01',
    targetDate: '2026-03-01',
  };

  it('accepts valid values and trims title', () => {
    const result = roadmapFormSchema.safeParse({ ...base, title: '  前端进阶  ' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.title).toBe('前端进阶');
    }
  });

  it('rejects empty title', () => {
    const result = roadmapFormSchema.safeParse({ ...base, title: '   ' });
    expect(result.success).toBe(false);
  });

  it('rejects targetDate earlier than startDate', () => {
    const result = roadmapFormSchema.safeParse({ ...base, targetDate: '2025-12-31' });
    expect(result.success).toBe(false);
  });
});

describe('phaseFormSchema', () => {
  const base = {
    title: '阶段一',
    description: '',
    startDate: '2026-01-01',
    endDate: '2026-02-01',
    objectivesText: '目标 A',
    deliverablesText: '',
    acceptanceCriteriaText: '',
  };

  it('accepts valid values', () => {
    expect(phaseFormSchema.safeParse(base).success).toBe(true);
  });

  it('rejects endDate earlier than startDate', () => {
    const result = phaseFormSchema.safeParse({ ...base, endDate: '2025-12-31' });
    expect(result.success).toBe(false);
  });

  it('allows empty dates', () => {
    expect(
      phaseFormSchema.safeParse({ ...base, startDate: '', endDate: '' }).success,
    ).toBe(true);
  });
});
