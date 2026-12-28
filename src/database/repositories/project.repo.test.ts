import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/database/db';
import { clearAllData } from '@/database/repositories/backup.repo';
import {
  createProject,
  deleteProject,
  getProject,
  listProjectsByPhase,
  listProjectsByRoadmap,
  listProjectsByTask,
  updateProject,
} from '@/database/repositories/project.repo';

beforeEach(async () => {
  await clearAllData();
});

describe('project.repo', () => {
  it('creates projects with timestamps and optional fields', async () => {
    const project = await createProject({
      roadmapId: 'r1',
      phaseId: 'p1',
      taskId: 't1',
      title: '成果一',
    });
    expect(project.id).toBeTruthy();
    expect(project.createdAt).toBe(project.updatedAt);
    expect(project.phaseId).toBe('p1');
    expect(project.taskId).toBe('t1');
    expect('image' in project).toBe(false);
    expect('url' in project).toBe(false);
  });

  it('lists projects by scope ordered by updatedAt desc', async () => {
    await db.projects.bulkAdd([
      {
        id: 'prj-old',
        roadmapId: 'r1',
        phaseId: 'p1',
        title: '较早成果',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'prj-new',
        roadmapId: 'r1',
        phaseId: 'p1',
        title: '较新成果',
        createdAt: '2026-01-02T00:00:00.000Z',
        updatedAt: '2026-01-03T00:00:00.000Z',
      },
      {
        id: 'prj-task',
        roadmapId: 'r1',
        phaseId: 'p1',
        taskId: 't1',
        title: '任务成果',
        createdAt: '2026-01-02T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
      {
        id: 'prj-other',
        roadmapId: 'r2',
        title: '其他路线成果',
        createdAt: '2026-01-04T00:00:00.000Z',
        updatedAt: '2026-01-04T00:00:00.000Z',
      },
    ]);

    expect((await listProjectsByRoadmap('r1')).map((p) => p.id)).toEqual([
      'prj-new',
      'prj-task',
      'prj-old',
    ]);
    expect((await listProjectsByPhase('p1')).map((p) => p.id)).toEqual(['prj-new', 'prj-old']);
    expect((await listProjectsByTask('t1')).map((p) => p.id)).toEqual(['prj-task']);
  });

  it('updates fields and allows clearing optional image/url', async () => {
    const project = await createProject({
      roadmapId: 'r1',
      title: '旧成果',
      image: 'data:image/png;base64,AAAA',
      url: 'https://example.com',
    });

    const renamed = await updateProject(project.id, { title: '新成果' });
    expect(renamed.title).toBe('新成果');
    expect(renamed.image).toBe(project.image);
    expect(renamed.url).toBe(project.url);
    expect(renamed.createdAt).toBe(project.createdAt);

    const cleared = await updateProject(project.id, { image: undefined, url: undefined });
    expect(cleared.image).toBeUndefined();
    expect(cleared.url).toBeUndefined();
    expect(await getProject(project.id)).toEqual(cleared);
  });

  it('deletes projects and rejects updates on missing records', async () => {
    const project = await createProject({ roadmapId: 'r1', title: '待删除' });
    await deleteProject(project.id);
    expect(await getProject(project.id)).toBeUndefined();
    await expect(updateProject('missing', { title: 'x' })).rejects.toThrow('Project not found');
  });
});
