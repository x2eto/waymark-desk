import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/database/db';
import { clearAllData } from '@/database/repositories/backup.repo';
import {
  createNote,
  deleteNote,
  getNote,
  listNotesByPhase,
  listNotesByRoadmap,
  listNotesByTask,
  updateNote,
} from '@/database/repositories/note.repo';
import { createPhase, deletePhaseCascade } from '@/database/repositories/phase.repo';
import { deleteRoadmapCascade } from '@/database/repositories/roadmap.repo';
import { createProject } from '@/database/repositories/project.repo';
import { createResource } from '@/database/repositories/resource.repo';

const base = { roadmapId: 'r1' };

beforeEach(async () => {
  await clearAllData();
});

describe('note.repo CRUD and scoping', () => {
  it('creates notes with timestamps and omits empty scope fields', async () => {
    const phaseNote = await createNote({ ...base, phaseId: 'p1', title: '阶段笔记', content: '# 标题' });
    expect(phaseNote.id).toBeTruthy();
    expect(phaseNote.content).toBe('# 标题');
    expect(phaseNote.createdAt).toBe(phaseNote.updatedAt);
    expect(phaseNote.phaseId).toBe('p1');
    expect('taskId' in phaseNote).toBe(false);

    const quickNote = await createNote({ ...base, title: '无内容笔记' });
    expect(quickNote.content).toBe('');
    expect('phaseId' in quickNote).toBe(false);
  });

  it('lists notes by roadmap ordered by updatedAt desc, and by phase/task scope', async () => {
    await db.notes.bulkAdd([
      {
        id: 'n-old',
        roadmapId: 'r1',
        phaseId: 'p1',
        title: '较早笔记',
        content: '',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'n-new',
        roadmapId: 'r1',
        phaseId: 'p1',
        title: '较新笔记',
        content: '',
        createdAt: '2026-01-02T00:00:00.000Z',
        updatedAt: '2026-01-03T00:00:00.000Z',
      },
      {
        id: 'n-task',
        roadmapId: 'r1',
        phaseId: 'p1',
        taskId: 't1',
        title: '任务笔记',
        content: '',
        createdAt: '2026-01-02T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
      {
        id: 'n-other',
        roadmapId: 'r2',
        title: '其他路线笔记',
        content: '',
        createdAt: '2026-01-04T00:00:00.000Z',
        updatedAt: '2026-01-04T00:00:00.000Z',
      },
    ]);

    const roadmapNotes = await listNotesByRoadmap('r1');
    expect(roadmapNotes.map((note) => note.id)).toEqual(['n-new', 'n-task', 'n-old']);

    const phaseNotes = await listNotesByPhase('p1');
    expect(phaseNotes.map((note) => note.id)).toEqual(['n-new', 'n-old']);

    const taskNotes = await listNotesByTask('t1');
    expect(taskNotes.map((note) => note.id)).toEqual(['n-task']);
  });

  it('updates note content, refreshes updatedAt and preserves createdAt', async () => {
    const note = await createNote({ ...base, title: '原标题', content: '旧内容' });
    const updated = await updateNote(note.id, { title: '新标题', content: '新内容' });

    expect(updated.title).toBe('新标题');
    expect(updated.content).toBe('新内容');
    expect(updated.createdAt).toBe(note.createdAt);
    expect(updated.updatedAt >= note.updatedAt).toBe(true);
    expect(await getNote(note.id)).toEqual(updated);
  });

  it('rejects updating a missing note and deletes existing notes', async () => {
    await expect(updateNote('missing', { title: 'x' })).rejects.toThrow('Note not found');
    const note = await createNote({ ...base, title: '待删除' });
    await deleteNote(note.id);
    expect(await getNote(note.id)).toBeUndefined();
  });
});

describe('knowledge cascade cleanup', () => {
  it('deletes phase-scoped and task-scoped knowledge when deleting a phase', async () => {
    const phase = await createPhase({ roadmapId: 'r1', title: '阶段一' });
    const phaseNote = await createNote({ roadmapId: 'r1', phaseId: phase.id, title: '阶段笔记' });
    const taskNote = await createNote({
      roadmapId: 'r1',
      phaseId: phase.id,
      taskId: 't1',
      title: '任务笔记',
    });
    await createResource({
      roadmapId: 'r1',
      phaseId: phase.id,
      title: '阶段资料',
      url: 'https://example.com',
      type: 'documentation',
    });
    await createProject({
      roadmapId: 'r1',
      phaseId: phase.id,
      taskId: 't1',
      title: '任务成果',
      url: 'https://example.com/demo',
    });
    const keptPhase = await createPhase({ roadmapId: 'r1', title: '保留阶段' });
    await createNote({ roadmapId: 'r1', phaseId: keptPhase.id, title: '保留笔记' });

    await deletePhaseCascade(phase.id);

    expect(await db.notes.get(phaseNote.id)).toBeUndefined();
    expect(await db.notes.get(taskNote.id)).toBeUndefined();
    expect(await db.resources.count()).toBe(0);
    expect(await db.projects.count()).toBe(0);
    expect(await db.notes.count()).toBe(1);
  });

  it('deletes all knowledge when deleting a roadmap', async () => {
    await createNote({ roadmapId: 'r1', title: '路线笔记' });
    await createResource({
      roadmapId: 'r1',
      title: '路线资料',
      url: 'https://example.com',
      type: 'other',
    });
    await createProject({ roadmapId: 'r1', title: '路线成果' });
    await createNote({ roadmapId: 'r2', title: '其他路线笔记' });

    await deleteRoadmapCascade('r1');

    expect(await db.notes.count()).toBe(1);
    expect(await db.resources.count()).toBe(0);
    expect(await db.projects.count()).toBe(0);
  });
});
