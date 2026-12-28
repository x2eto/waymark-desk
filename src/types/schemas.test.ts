import { describe, expect, it } from 'vitest';
import {
  noteFormSchema,
  phaseFormSchema,
  projectFormSchema,
  resourceFormSchema,
  roadmapFormSchema,
  taskFormSchema,
} from '@/types/schemas';
import { MAX_PROJECT_IMAGE_DATA_URL_LENGTH } from '@/utils/image';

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

describe('taskFormSchema', () => {
  const base = {
    title: '任务一',
    status: 'todo' as const,
    priority: 'medium' as const,
    description: '',
    objectives: '',
    plannedDate: '',
  };

  it('accepts valid planned dates and rejects malformed or impossible dates', () => {
    expect(taskFormSchema.safeParse({ ...base, plannedDate: '2026-12-31' }).success).toBe(true);
    expect(taskFormSchema.safeParse({ ...base, plannedDate: '2026-02-30' }).success).toBe(false);
    expect(taskFormSchema.safeParse({ ...base, plannedDate: '2026/12/31' }).success).toBe(false);
    expect(taskFormSchema.safeParse({ ...base, plannedDate: '2026-12-31T00:00:00Z' }).success).toBe(
      false,
    );
  });

  it('accepts valid values and trims text fields', () => {
    const valid = taskFormSchema.safeParse({
      ...base,
      title: '  任务一  ',
      description: ' 描述 ',
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.title).toBe('任务一');
      expect(valid.data.description).toBe('描述');
    }
  });

  it('rejects empty title and overly long title', () => {
    expect(taskFormSchema.safeParse({ ...base, title: '   ' }).success).toBe(false);
    expect(taskFormSchema.safeParse({ ...base, title: 'a'.repeat(121) }).success).toBe(false);
  });

  it('rejects invalid status or priority', () => {
    expect(taskFormSchema.safeParse({ ...base, status: 'unknown' }).success).toBe(false);
    expect(taskFormSchema.safeParse({ ...base, priority: 'urgent' }).success).toBe(false);
  });
});

describe('noteFormSchema', () => {
  it('accepts title with markdown content and trims title', () => {
    const result = noteFormSchema.safeParse({ title: '  笔记一  ', content: '# 标题\n\n正文' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.title).toBe('笔记一');
      expect(result.data.content).toBe('# 标题\n\n正文');
    }
  });

  it('rejects empty title and overly long content', () => {
    expect(noteFormSchema.safeParse({ title: '   ', content: '' }).success).toBe(false);
    expect(noteFormSchema.safeParse({ title: '笔记', content: 'a'.repeat(50001) }).success).toBe(
      false,
    );
  });
});

describe('resourceFormSchema', () => {
  it('trims title and normalizes URL without scheme', () => {
    const result = resourceFormSchema.safeParse({
      title: '  React 文档  ',
      url: 'react.dev/learn',
      type: 'documentation',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.title).toBe('React 文档');
      expect(result.data.url).toBe('https://react.dev/learn');
    }
  });

  it('rejects unsafe or invalid URLs and unknown types', () => {
    expect(
      resourceFormSchema.safeParse({ title: 'x', url: 'javascript:alert(1)', type: 'other' })
        .success,
    ).toBe(false);
    expect(
      resourceFormSchema.safeParse({ title: 'x', url: 'not a url', type: 'other' }).success,
    ).toBe(false);
    expect(resourceFormSchema.safeParse({ title: '', url: 'https://a.com', type: 'other' }).success).toBe(
      false,
    );
    expect(
      resourceFormSchema.safeParse({ title: 'x', url: 'https://a.com', type: 'video' }).success,
    ).toBe(false);
  });
});

describe('projectFormSchema', () => {
  const base = { title: '学习管理台', image: '', url: '' };

  it('allows empty image and url', () => {
    const result = projectFormSchema.safeParse({ ...base, title: '  学习管理台  ' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.title).toBe('学习管理台');
    }
  });

  it('accepts http(s) image/url and bounded data URL images', () => {
    expect(
      projectFormSchema.safeParse({
        ...base,
        image: 'https://example.com/cover.png',
        url: 'github.com/x2eto/waymark-desk',
      }).success,
    ).toBe(true);
    expect(
      projectFormSchema.safeParse({
        ...base,
        image: 'data:image/webp;base64,AAAA',
      }).success,
    ).toBe(true);
  });

  it('rejects unsafe links, invalid images and oversized data URLs', () => {
    expect(
      projectFormSchema.safeParse({ ...base, url: 'javascript:alert(1)' }).success,
    ).toBe(false);
    expect(projectFormSchema.safeParse({ ...base, image: 'not an image' }).success).toBe(false);
    expect(
      projectFormSchema.safeParse({
        ...base,
        image: `data:image/png;base64,${'A'.repeat(MAX_PROJECT_IMAGE_DATA_URL_LENGTH)}`,
      }).success,
    ).toBe(false);
  });
});
