import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/database/db';
import { clearAllData } from '@/database/repositories/backup.repo';
import {
  createTask,
  deleteTaskCascade,
  moveTask,
  updateTask,
  updateTaskStatus,
} from '@/database/repositories/task.repo';

const base = { roadmapId: 'r1', phaseId: 'p1' };

beforeEach(async () => {
  await clearAllData();
});

describe('task.repo completedAt invariants', () => {
  it('creates tasks as todo without completedAt', async () => {
    const task = await createTask({ ...base, title: '任务一' });
    expect(task.status).toBe('todo');
    expect(task.priority).toBe('medium');
    expect(task.completedAt).toBeUndefined();
  });

  it('stamps completedAt when entering done and keeps it while still done', async () => {
    const task = await createTask({ ...base, title: '任务一' });
    const done = await updateTaskStatus(task.id, 'done');
    expect(done.completedAt).toBeTruthy();
    const stamped = done.completedAt;

    const again = await updateTaskStatus(task.id, 'done');
    expect(again.completedAt).toBe(stamped);
  });

  it('clears completedAt when leaving done', async () => {
    const task = await createTask({ ...base, title: '任务一' });
    await updateTaskStatus(task.id, 'done');

    const doing = await updateTaskStatus(task.id, 'doing');
    expect(doing.completedAt).toBeUndefined();

    await updateTaskStatus(task.id, 'done');
    const skipped = await updateTaskStatus(task.id, 'skipped');
    expect(skipped.completedAt).toBeUndefined();
  });

  it('stamps a fresh completedAt after re-completing', async () => {
    const task = await createTask({ ...base, title: '任务一' });
    const first = await updateTaskStatus(task.id, 'done');
    await updateTaskStatus(task.id, 'todo');
    const second = await updateTaskStatus(task.id, 'done');
    expect(second.completedAt).toBeTruthy();
    expect(second.completedAt! >= first.completedAt!).toBe(true);
  });

  it('keeps completedAt untouched when editing other fields', async () => {
    const task = await createTask({ ...base, title: '任务一' });
    const done = await updateTaskStatus(task.id, 'done');
    const updated = await updateTask(task.id, { title: '改名后的任务', priority: 'high' });
    expect(updated.title).toBe('改名后的任务');
    expect(updated.priority).toBe('high');
    expect(updated.status).toBe('done');
    expect(updated.completedAt).toBe(done.completedAt);
  });
});

describe('task.repo ordering and cascade delete', () => {
  it('assigns sequential sortOrder and swaps neighbors on move', async () => {
    const first = await createTask({ ...base, title: 'A' });
    const second = await createTask({ ...base, title: 'B' });
    const third = await createTask({ ...base, title: 'C' });
    expect([first.sortOrder, second.sortOrder, third.sortOrder]).toEqual([0, 1, 2]);

    await moveTask(third.id, 'up');
    const afterUp = await db.tasks.where('phaseId').equals('p1').sortBy('sortOrder');
    expect(afterUp.map((task) => task.title)).toEqual(['A', 'C', 'B']);

    await moveTask(first.id, 'up');
    const afterNoop = await db.tasks.where('phaseId').equals('p1').sortBy('sortOrder');
    expect(afterNoop.map((task) => task.title)).toEqual(['A', 'C', 'B']);

    await moveTask(first.id, 'down');
    const afterDown = await db.tasks.where('phaseId').equals('p1').sortBy('sortOrder');
    expect(afterDown.map((task) => task.title)).toEqual(['C', 'A', 'B']);
  });

  it('cascades deletion to related notes, resources and projects', async () => {
    const task = await createTask({ ...base, title: '待删除任务' });
    await db.notes.add({
      id: 'n1',
      roadmapId: 'r1',
      taskId: task.id,
      title: '笔记',
      content: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    await db.resources.add({
      id: 'res1',
      roadmapId: 'r1',
      taskId: task.id,
      title: '资料',
      url: 'https://example.com',
      type: 'other',
    });
    await db.projects.add({
      id: 'prj1',
      roadmapId: 'r1',
      taskId: task.id,
      title: '成果',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
    const otherTask = await createTask({ ...base, title: '保留任务' });
    await db.notes.add({
      id: 'n2',
      roadmapId: 'r1',
      taskId: otherTask.id,
      title: '保留笔记',
      content: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });

    await deleteTaskCascade(task.id);

    expect(await db.tasks.get(task.id)).toBeUndefined();
    expect(await db.notes.count()).toBe(1);
    expect(await db.notes.get('n1')).toBeUndefined();
    expect(await db.resources.count()).toBe(0);
    expect(await db.projects.count()).toBe(0);
    expect(await db.tasks.get(otherTask.id)).toBeTruthy();
  });
});
