import { db } from '@/database/db';
import type { Note } from '@/types/entities';

export interface CreateNoteInput {
  roadmapId: string;
  phaseId?: string;
  taskId?: string;
  title: string;
  content?: string;
}

export type UpdateNoteInput = Partial<Pick<Note, 'title' | 'content'>>;

function sortByUpdatedAtDesc(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function listNotesByRoadmap(roadmapId: string): Promise<Note[]> {
  const notes = await db.notes.where('roadmapId').equals(roadmapId).toArray();
  return sortByUpdatedAtDesc(notes);
}

/** 阶段级笔记：仅返回直接挂在阶段上的笔记，不含其下任务的笔记 */
export async function listNotesByPhase(phaseId: string): Promise<Note[]> {
  const notes = await db.notes.where('phaseId').equals(phaseId).toArray();
  return sortByUpdatedAtDesc(notes.filter((note) => !note.taskId));
}

export async function listNotesByTask(taskId: string): Promise<Note[]> {
  const notes = await db.notes.where('taskId').equals(taskId).toArray();
  return sortByUpdatedAtDesc(notes);
}

export async function getNote(id: string): Promise<Note | undefined> {
  return db.notes.get(id);
}

export async function createNote(input: CreateNoteInput): Promise<Note> {
  const now = new Date().toISOString();
  const note: Note = {
    id: crypto.randomUUID(),
    roadmapId: input.roadmapId,
    ...(input.phaseId ? { phaseId: input.phaseId } : {}),
    ...(input.taskId ? { taskId: input.taskId } : {}),
    title: input.title,
    content: input.content ?? '',
    createdAt: now,
    updatedAt: now,
  };
  await db.notes.add(note);
  return note;
}

export async function updateNote(id: string, patch: UpdateNoteInput): Promise<Note> {
  const existing = await db.notes.get(id);
  if (!existing) {
    throw new Error(`Note not found: ${id}`);
  }
  const updated: Note = {
    ...existing,
    title: patch.title ?? existing.title,
    content: patch.content ?? existing.content,
    id: existing.id,
    roadmapId: existing.roadmapId,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  };
  await db.notes.put(updated);
  return updated;
}

export async function deleteNote(id: string): Promise<void> {
  await db.notes.delete(id);
}
