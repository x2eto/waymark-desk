import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/database/db';
import { clearAllData } from '@/database/repositories/backup.repo';
import {
  createResource,
  deleteResource,
  getResource,
  listResourcesByPhase,
  listResourcesByRoadmap,
  listResourcesByTask,
  updateResource,
} from '@/database/repositories/resource.repo';

const base = { roadmapId: 'r1', url: 'https://example.com', type: 'documentation' as const };

beforeEach(async () => {
  await clearAllData();
});

describe('resource.repo', () => {
  it('creates resources and omits empty scope fields', async () => {
    const phaseResource = await createResource({
      ...base,
      phaseId: 'p1',
      title: '阶段资料',
    });
    expect(phaseResource.id).toBeTruthy();
    expect(phaseResource.phaseId).toBe('p1');
    expect('taskId' in phaseResource).toBe(false);

    const roadmapResource = await createResource({ ...base, title: '路线资料' });
    expect('phaseId' in roadmapResource).toBe(false);
    expect('taskId' in roadmapResource).toBe(false);
  });

  it('lists resources by scope, excluding task resources from phase list and sorting by title', async () => {
    await db.resources.bulkAdd([
      {
        id: 'res-b',
        roadmapId: 'r1',
        phaseId: 'p1',
        title: 'B 文档',
        url: 'https://b.example.com',
        type: 'documentation',
      },
      {
        id: 'res-a',
        roadmapId: 'r1',
        phaseId: 'p1',
        title: 'A 教程',
        url: 'https://a.example.com',
        type: 'tutorial',
      },
      {
        id: 'res-task',
        roadmapId: 'r1',
        phaseId: 'p1',
        taskId: 't1',
        title: '任务资料',
        url: 'https://task.example.com',
        type: 'github',
      },
      {
        id: 'res-other',
        roadmapId: 'r2',
        title: '其他路线资料',
        url: 'https://other.example.com',
        type: 'other',
      },
    ]);

    expect((await listResourcesByRoadmap('r1')).map((r) => r.id)).toEqual([
      'res-a',
      'res-b',
      'res-task',
    ]);
    expect((await listResourcesByPhase('p1')).map((r) => r.id)).toEqual(['res-a', 'res-b']);
    expect((await listResourcesByTask('t1')).map((r) => r.id)).toEqual(['res-task']);
  });

  it('updates resource fields and deletes records', async () => {
    const resource = await createResource({ ...base, title: '旧资料' });
    const updated = await updateResource(resource.id, {
      title: '新资料',
      url: 'https://updated.example.com',
      type: 'github',
    });
    expect(updated).toMatchObject({
      id: resource.id,
      roadmapId: 'r1',
      title: '新资料',
      url: 'https://updated.example.com',
      type: 'github',
    });
    expect(await getResource(resource.id)).toEqual(updated);

    await deleteResource(resource.id);
    expect(await getResource(resource.id)).toBeUndefined();
    await expect(updateResource('missing', { title: 'x' })).rejects.toThrow('Resource not found');
  });
});
