import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/database/db';
import {
  clearAllData,
  collectExportData,
  countAllData,
  importAiRoadmap,
  restoreFullBackup,
} from '@/database/repositories/backup.repo';
import { importSampleRoadmap } from '@/database/seed';
import { buildBackupPayload, type ExportDataset } from '@/services/import-export.service';
import type { AiRoadmapImport } from '@/types/schemas';

const FIXED_TIME = '2026-02-01T00:00:00.000Z';

function makeDataset(prefix: string): ExportDataset {
  return {
    roadmaps: [
      {
        id: `${prefix}-r1`,
        title: `${prefix} 路线`,
        status: 'active',
        createdAt: FIXED_TIME,
        updatedAt: FIXED_TIME,
      },
    ],
    phases: [
      {
        id: `${prefix}-p1`,
        roadmapId: `${prefix}-r1`,
        title: `${prefix} 阶段`,
        objectives: [],
        deliverables: [],
        acceptanceCriteria: [],
        sortOrder: 0,
      },
    ],
    tasks: [
      {
        id: `${prefix}-t1`,
        roadmapId: `${prefix}-r1`,
        phaseId: `${prefix}-p1`,
        title: `${prefix} 任务`,
        status: 'todo',
        priority: 'medium',
        sortOrder: 0,
        createdAt: FIXED_TIME,
        updatedAt: FIXED_TIME,
      },
    ],
    notes: [],
    resources: [],
    projects: [],
  };
}

const AI_PAYLOAD: AiRoadmapImport = {
  title: 'AI 导入路线',
  description: '来自大模型的路线',
  phases: [
    {
      title: '阶段一',
      objectives: ['目标'],
      deliverables: [],
      acceptanceCriteria: [],
      tasks: [
        { title: '任务一', priority: 'high' },
        { title: '任务二', priority: 'medium' },
      ],
    },
  ],
};

beforeEach(async () => {
  await clearAllData();
});

describe('backup.repo export and counts', () => {
  it('collects all tables and counts records', async () => {
    const dataset = makeDataset('a');
    dataset.notes = [
      {
        id: 'a-n1',
        roadmapId: 'a-r1',
        phaseId: 'a-p1',
        taskId: 'a-t1',
        title: '笔记',
        content: '内容',
        createdAt: FIXED_TIME,
        updatedAt: FIXED_TIME,
      },
    ];
    await restoreFullBackup(buildBackupPayload(dataset));

    const collected = await collectExportData();
    expect(collected.roadmaps.map((item) => item.id)).toEqual(['a-r1']);
    expect(collected.phases).toHaveLength(1);
    expect(collected.tasks).toHaveLength(1);
    expect(collected.notes).toHaveLength(1);
    expect(collected.resources).toHaveLength(0);
    expect(collected.projects).toHaveLength(0);

    expect(await countAllData()).toEqual({
      roadmaps: 1,
      phases: 1,
      tasks: 1,
      notes: 1,
      resources: 0,
      projects: 0,
    });
  });
});

describe('backup.repo restoreFullBackup', () => {
  it('replaces existing data with the backup content', async () => {
    await restoreFullBackup(buildBackupPayload(makeDataset('old')));
    await restoreFullBackup(buildBackupPayload(makeDataset('new')));

    const collected = await collectExportData();
    expect(collected.roadmaps.map((item) => item.id)).toEqual(['new-r1']);
    expect(collected.phases.map((item) => item.id)).toEqual(['new-p1']);
    expect(collected.tasks.map((item) => item.id)).toEqual(['new-t1']);
    expect((await db.roadmaps.get('old-r1'))).toBeUndefined();
  });

  it('rolls back the whole transaction when a write fails midway', async () => {
    await restoreFullBackup(buildBackupPayload(makeDataset('keep')));

    const badDataset = makeDataset('bad');
    badDataset.tasks.push({
      ...badDataset.tasks[0],
      title: '重复 ID 的任务',
    });

    await expect(restoreFullBackup(buildBackupPayload(badDataset))).rejects.toThrow();

    // 原有数据必须完整保留，且不能残留任何新写入的记录
    const collected = await collectExportData();
    expect(collected.roadmaps.map((item) => item.id)).toEqual(['keep-r1']);
    expect(collected.phases.map((item) => item.id)).toEqual(['keep-p1']);
    expect(collected.tasks.map((item) => item.id)).toEqual(['keep-t1']);
    expect(await db.roadmaps.get('bad-r1')).toBeUndefined();
    expect(await countAllData()).toEqual({
      roadmaps: 1,
      phases: 1,
      tasks: 1,
      notes: 0,
      resources: 0,
      projects: 0,
    });
  });

  it('can restore an empty backup', async () => {
    await restoreFullBackup(buildBackupPayload(makeDataset('old')));
    await restoreFullBackup(
      buildBackupPayload({
        roadmaps: [],
        phases: [],
        tasks: [],
        notes: [],
        resources: [],
        projects: [],
      }),
    );
    expect(await countAllData()).toEqual({
      roadmaps: 0,
      phases: 0,
      tasks: 0,
      notes: 0,
      resources: 0,
      projects: 0,
    });
  });
});

describe('backup.repo importAiRoadmap', () => {
  it('appends a new roadmap without touching existing data', async () => {
    await restoreFullBackup(buildBackupPayload(makeDataset('keep')));

    const result = await importAiRoadmap(AI_PAYLOAD);
    expect(result.phaseCount).toBe(1);
    expect(result.taskCount).toBe(2);
    expect(result.roadmap.title).toBe('AI 导入路线');
    expect(result.roadmap.status).toBe('active');

    expect((await db.roadmaps.get('keep-r1'))?.title).toBe('keep 路线');
    expect(await db.roadmaps.count()).toBe(2);

    const phases = await db.phases.where('roadmapId').equals(result.roadmap.id).toArray();
    expect(phases).toHaveLength(1);
    expect(phases[0].roadmapId).toBe(result.roadmap.id);

    const tasks = await db.tasks.where('roadmapId').equals(result.roadmap.id).toArray();
    expect(tasks).toHaveLength(2);
    expect(tasks.every((task) => task.phaseId === phases[0].id)).toBe(true);
    expect(tasks.every((task) => task.status === 'todo')).toBe(true);
    expect(tasks.every((task) => task.completedAt === undefined)).toBe(true);
    expect(tasks.map((task) => task.sortOrder).sort()).toEqual([0, 1]);
    expect(tasks.find((task) => task.title === '任务一')?.priority).toBe('high');
  });
});

describe('backup.repo clearAllData and sample import', () => {
  it('clears every table', async () => {
    await restoreFullBackup(buildBackupPayload(makeDataset('a')));
    await clearAllData();
    expect(await countAllData()).toEqual({
      roadmaps: 0,
      phases: 0,
      tasks: 0,
      notes: 0,
      resources: 0,
      projects: 0,
    });
  });

  it('appends the official sample roadmap on each import', async () => {
    const first = await importSampleRoadmap();
    expect(first.phaseCount).toBe(3);
    expect(first.taskCount).toBe(9);
    expect(first.roadmap.title).toBe('AI 全栈工程师学习路线');

    const second = await importSampleRoadmap();
    expect(second.roadmap.id).not.toBe(first.roadmap.id);
    expect(await countAllData()).toEqual({
      roadmaps: 2,
      phases: 6,
      tasks: 18,
      notes: 0,
      resources: 0,
      projects: 0,
    });
  });
});
