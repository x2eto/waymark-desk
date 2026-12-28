import { describe, expect, it } from 'vitest';
import {
  BACKUP_SCHEMA_VERSION,
  buildBackupFilename,
  buildBackupPayload,
  detectImportFormat,
  flattenAiRoadmap,
  parseImportText,
  serializeBackup,
  stripJsonCodeFence,
  summarizeAiRoadmap,
  summarizeBackup,
  validateImportValue,
  validateReferentialIntegrity,
  type ExportDataset,
} from '@/services/import-export.service';
import type { AiRoadmapImport, FullBackupPayload } from '@/types/schemas';

const FIXED_TIME = '2026-01-01T00:00:00.000Z';

function makeDataset(): ExportDataset {
  return {
    roadmaps: [
      {
        id: 'r1',
        title: '路线一',
        description: '路线简介',
        status: 'active',
        createdAt: FIXED_TIME,
        updatedAt: FIXED_TIME,
      },
    ],
    phases: [
      {
        id: 'p1',
        roadmapId: 'r1',
        title: '阶段一',
        objectives: ['目标'],
        deliverables: ['交付物'],
        acceptanceCriteria: ['验收标准'],
        sortOrder: 0,
      },
    ],
    tasks: [
      {
        id: 't1',
        roadmapId: 'r1',
        phaseId: 'p1',
        title: '任务一',
        status: 'todo',
        priority: 'medium',
        sortOrder: 0,
        createdAt: FIXED_TIME,
        updatedAt: FIXED_TIME,
      },
    ],
    notes: [
      {
        id: 'n1',
        roadmapId: 'r1',
        phaseId: 'p1',
        taskId: 't1',
        title: '笔记一',
        content: '# 笔记',
        createdAt: FIXED_TIME,
        updatedAt: FIXED_TIME,
      },
    ],
    resources: [
      {
        id: 'res1',
        roadmapId: 'r1',
        phaseId: 'p1',
        taskId: 't1',
        title: '资料一',
        url: 'https://example.com/doc',
        type: 'documentation',
      },
    ],
    projects: [
      {
        id: 'prj1',
        roadmapId: 'r1',
        phaseId: 'p1',
        taskId: 't1',
        title: '成果一',
        url: 'https://example.com/demo',
        createdAt: FIXED_TIME,
        updatedAt: FIXED_TIME,
      },
    ],
  };
}

function makeValidBackup(): FullBackupPayload {
  return buildBackupPayload(makeDataset(), '2026-01-02T03:04:05.000Z');
}

const AI_FIXTURE_JSON = JSON.stringify({
  title: 'TypeScript 类型体操',
  description: '   ',
  phases: [
    {
      title: '阶段一：泛型基础',
      description: '理解泛型约束',
      objectives: ['掌握泛型约束'],
      deliverables: ['工具函数'],
      acceptanceCriteria: ['能独立实现 Pick'],
      tasks: [
        { title: '任务 A', description: '描述 A', objectives: '目标 A', priority: 'high' },
        { title: '任务 B' },
      ],
    },
    {
      title: '阶段二：条件类型',
      tasks: [],
    },
  ],
});

function makeAiPayload(): AiRoadmapImport {
  const result = parseImportText(AI_FIXTURE_JSON);
  if (!result.ok || result.format !== 'ai') {
    throw new Error('AI fixture should be valid');
  }
  return result.payload;
}

describe('backup payload building', () => {
  it('builds a schemaVersion 1 payload with cloned arrays', () => {
    const data = makeDataset();
    const payload = buildBackupPayload(data, '2026-01-02T03:04:05.000Z');
    expect(payload.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(payload.exportedAt).toBe('2026-01-02T03:04:05.000Z');
    expect(payload.data.roadmaps).not.toBe(data.roadmaps);
    expect(payload.data.tasks[0].title).toBe('任务一');
  });

  it('serializes to JSON that round-trips through the schema validator', () => {
    const payload = makeValidBackup();
    const text = serializeBackup(payload);
    expect(JSON.parse(text)).toEqual(payload);
    const result = parseImportText(text);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.format).toBe('backup');
      expect(result.payload).toEqual(payload);
    }
  });

  it('formats backup filename with local date', () => {
    expect(buildBackupFilename(new Date(2026, 0, 5, 12, 0, 0))).toBe(
      'waymark-desk-backup-20260105.json',
    );
    expect(buildBackupFilename(new Date(2026, 11, 31, 23, 59, 59))).toBe(
      'waymark-desk-backup-20261231.json',
    );
  });

  it('summarizes backup and AI payloads', () => {
    expect(summarizeBackup(makeValidBackup())).toEqual({
      exportedAt: '2026-01-02T03:04:05.000Z',
      roadmapCount: 1,
      phaseCount: 1,
      taskCount: 1,
      noteCount: 1,
      resourceCount: 1,
      projectCount: 1,
    });
    expect(summarizeAiRoadmap(makeAiPayload())).toEqual({
      title: 'TypeScript 类型体操',
      phaseCount: 2,
      taskCount: 2,
    });
  });
});

describe('import format detection and parsing', () => {
  it('detects backup and AI formats', () => {
    expect(detectImportFormat(makeValidBackup())).toBe('backup');
    expect(detectImportFormat({ title: 'x', phases: [] })).toBe('ai');
    expect(detectImportFormat({ data: {} })).toBe('backup');
    expect(detectImportFormat([])).toBeNull();
    expect(detectImportFormat({ foo: 'bar' })).toBeNull();
    expect(detectImportFormat(null)).toBeNull();
  });

  it('reports readable errors for empty text and invalid JSON', () => {
    const empty = parseImportText('   ');
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.errors[0]).toContain('请输入');
    }
    const broken = parseImportText('{ "title": ');
    expect(broken.ok).toBe(false);
    if (!broken.ok) {
      expect(broken.errors[0]).toContain('JSON 解析失败');
    }
  });

  it('strips markdown json code fences', () => {
    expect(stripJsonCodeFence('```json\n{"a":1}\n```')).toBe('{"a":1}');
    expect(stripJsonCodeFence('```\n{"a":1}\n```')).toBe('{"a":1}');
    expect(stripJsonCodeFence('  {"a":1}  ')).toBe('{"a":1}');

    const fenced = `\`\`\`json\n${AI_FIXTURE_JSON}\n\`\`\``;
    const result = parseImportText(fenced);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.format).toBe('ai');
    }
  });

  it('rejects unrecognized JSON shapes', () => {
    const result = validateImportValue({ hello: 'world' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0]).toContain('无法识别的 JSON 格式');
    }
  });
});

describe('full backup validation', () => {
  it('accepts a valid backup payload', () => {
    const result = validateImportValue(makeValidBackup());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.format).toBe('backup');
    }
  });

  it('rejects unsupported schema versions with a clear message', () => {
    const payload = { ...makeValidBackup(), schemaVersion: 2 };
    const result = validateImportValue(payload);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0]).toContain('不支持的备份版本：2');
    }
  });

  it('rejects invalid field values and reports the issue path', () => {
    const payload = makeValidBackup();
    const broken = {
      ...payload,
      data: {
        ...payload.data,
        tasks: [{ ...payload.data.tasks[0], status: 'unknown' }],
      },
    };
    const result = validateImportValue(broken);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((error) => error.includes('data.tasks.0.status'))).toBe(true);
    }
  });

  it('rejects missing required top-level fields', () => {
    const result = validateImportValue({ schemaVersion: 1, exportedAt: FIXED_TIME });
    expect(result.ok).toBe(false);
  });
});

describe('referential integrity validation', () => {
  function badBackup(mutate: (data: ExportDataset) => void) {
    const data = makeDataset();
    mutate(data);
    return buildBackupPayload(data);
  }

  it('flags phase pointing to a missing roadmap', () => {
    const result = validateImportValue(
      badBackup((data) => {
        data.phases[0].roadmapId = 'missing-roadmap';
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((error) => error.includes('不存在的路线'))).toBe(true);
    }
  });

  it('flags task pointing to a missing phase', () => {
    const result = validateImportValue(
      badBackup((data) => {
        data.tasks[0].phaseId = 'missing-phase';
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((error) => error.includes('任务「任务一」引用了不存在的阶段'))).toBe(
        true,
      );
    }
  });

  it('flags task roadmap mismatching its phase roadmap', () => {
    const result = validateImportValue(
      badBackup((data) => {
        data.roadmaps.push({
          id: 'r2',
          title: '路线二',
          status: 'active',
          createdAt: FIXED_TIME,
          updatedAt: FIXED_TIME,
        });
        data.tasks[0].roadmapId = 'r2';
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((error) => error.includes('不一致'))).toBe(true);
    }
  });

  it('flags notes referencing missing tasks', () => {
    const result = validateImportValue(
      badBackup((data) => {
        data.notes[0].taskId = 'missing-task';
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((error) => error.includes('笔记「笔记一」引用了不存在的任务'))).toBe(
        true,
      );
    }
  });

  it('flags duplicate entity IDs', () => {
    const errors = validateReferentialIntegrity({
      ...makeDataset(),
      tasks: [
        makeDataset().tasks[0],
        { ...makeDataset().tasks[0], title: '重复任务' },
      ],
    });
    expect(errors.some((error) => error.includes('任务 ID 重复：t1'))).toBe(true);
  });

  it('passes for a valid dataset', () => {
    expect(validateReferentialIntegrity(makeDataset())).toEqual([]);
  });
});

describe('AI roadmap validation', () => {
  it('applies defaults for omitted optional fields', () => {
    const result = parseImportText(
      JSON.stringify({
        title: '  最小路线  ',
        phases: [{ title: '阶段', tasks: [{ title: '任务' }] }],
      }),
    );
    expect(result.ok).toBe(true);
    if (result.ok && result.format === 'ai') {
      expect(result.payload.title).toBe('最小路线');
      expect(result.payload.phases[0].objectives).toEqual([]);
      expect(result.payload.phases[0].deliverables).toEqual([]);
      expect(result.payload.phases[0].acceptanceCriteria).toEqual([]);
      expect(result.payload.phases[0].tasks[0].priority).toBe('medium');
      expect(result.payload.phases[0].tasks[0].description).toBeUndefined();
    }
  });

  it('rejects blank titles and empty phases', () => {
    const blankTitle = parseImportText(
      JSON.stringify({ title: '   ', phases: [{ title: '阶段' }] }),
    );
    expect(blankTitle.ok).toBe(false);
    if (!blankTitle.ok) {
      expect(blankTitle.errors.some((error) => error.includes('路线标题不能为空'))).toBe(true);
    }

    const noPhases = parseImportText(JSON.stringify({ title: '路线', phases: [] }));
    expect(noPhases.ok).toBe(false);
    if (!noPhases.ok) {
      expect(noPhases.errors.some((error) => error.includes('phases'))).toBe(true);
    }

    const blankTask = parseImportText(
      JSON.stringify({ title: '路线', phases: [{ title: '阶段', tasks: [{ title: ' ' }] }] }),
    );
    expect(blankTask.ok).toBe(false);
  });
});

describe('flattenAiRoadmap', () => {
  it('flattens nested AI JSON with deterministic IDs, foreign keys, sortOrder and defaults', () => {
    const ai = makeAiPayload();
    let counter = 0;
    const flattened = flattenAiRoadmap(ai, {
      now: FIXED_TIME,
      generateId: () => `id-${(counter += 1)}`,
    });

    expect(flattened.roadmap).toEqual({
      id: 'id-1',
      title: 'TypeScript 类型体操',
      description: undefined,
      status: 'active',
      createdAt: FIXED_TIME,
      updatedAt: FIXED_TIME,
    });

    expect(flattened.phases.map((phase) => [phase.id, phase.roadmapId, phase.sortOrder])).toEqual([
      ['id-2', 'id-1', 0],
      ['id-5', 'id-1', 1],
    ]);
    expect(flattened.phases[0]).toMatchObject({
      title: '阶段一：泛型基础',
      description: '理解泛型约束',
      objectives: ['掌握泛型约束'],
      deliverables: ['工具函数'],
      acceptanceCriteria: ['能独立实现 Pick'],
    });

    expect(
      flattened.tasks.map((task) => [
        task.id,
        task.roadmapId,
        task.phaseId,
        task.title,
        task.priority,
        task.status,
        task.sortOrder,
      ]),
    ).toEqual([
      ['id-3', 'id-1', 'id-2', '任务 A', 'high', 'todo', 0],
      ['id-4', 'id-1', 'id-2', '任务 B', 'medium', 'todo', 1],
    ]);
    expect(flattened.tasks[0]).toMatchObject({
      description: '描述 A',
      objectives: '目标 A',
      createdAt: FIXED_TIME,
      updatedAt: FIXED_TIME,
    });
    expect(flattened.tasks[0].completedAt).toBeUndefined();
    expect(flattened.tasks[1].description).toBeUndefined();
  });

  it('does not mutate the source payload and copies arrays', () => {
    const ai = makeAiPayload();
    const snapshot = structuredClone(ai);
    const flattened = flattenAiRoadmap(ai, { now: FIXED_TIME });
    expect(ai).toEqual(snapshot);
    expect(flattened.phases[0].objectives).not.toBe(ai.phases[0].objectives);
  });

  it('generates unique UUIDs by default', () => {
    const flattened = flattenAiRoadmap(makeAiPayload());
    const ids = [
      flattened.roadmap.id,
      ...flattened.phases.map((phase) => phase.id),
      ...flattened.tasks.map((task) => task.id),
    ];
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.length > 0)).toBe(true);
  });
});
