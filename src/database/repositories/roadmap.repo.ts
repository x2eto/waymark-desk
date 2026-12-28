import { db } from '@/database/db';
import type { Roadmap, RoadmapStatus } from '@/types/entities';

export interface CreateRoadmapInput {
  title: string;
  description?: string;
  cover?: string;
  status?: RoadmapStatus;
  startDate?: string;
  targetDate?: string;
}

export type UpdateRoadmapInput = Partial<Omit<Roadmap, 'id' | 'createdAt' | 'updatedAt'>>;

export async function listRoadmaps(): Promise<Roadmap[]> {
  return db.roadmaps.orderBy('updatedAt').reverse().toArray();
}

export async function listRoadmapsByStatus(status: RoadmapStatus): Promise<Roadmap[]> {
  return db.roadmaps.where('status').equals(status).toArray();
}

export async function getRoadmap(id: string): Promise<Roadmap | undefined> {
  return db.roadmaps.get(id);
}

export async function createRoadmap(input: CreateRoadmapInput): Promise<Roadmap> {
  const now = new Date().toISOString();
  const roadmap: Roadmap = {
    id: crypto.randomUUID(),
    title: input.title,
    description: input.description,
    cover: input.cover,
    status: input.status ?? 'active',
    startDate: input.startDate,
    targetDate: input.targetDate,
    createdAt: now,
    updatedAt: now,
  };
  await db.roadmaps.add(roadmap);
  return roadmap;
}

export async function updateRoadmap(id: string, patch: UpdateRoadmapInput): Promise<Roadmap> {
  const existing = await db.roadmaps.get(id);
  if (!existing) {
    throw new Error(`Roadmap not found: ${id}`);
  }
  const updated: Roadmap = {
    ...existing,
    ...patch,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  };
  await db.roadmaps.put(updated);
  return updated;
}

export async function deleteRoadmapCascade(roadmapId: string): Promise<void> {
  await db.transaction(
    'rw',
    [db.roadmaps, db.phases, db.tasks, db.notes, db.resources, db.projects],
    async () => {
      await db.projects.where('roadmapId').equals(roadmapId).delete();
      await db.resources.where('roadmapId').equals(roadmapId).delete();
      await db.notes.where('roadmapId').equals(roadmapId).delete();
      await db.tasks.where('roadmapId').equals(roadmapId).delete();
      await db.phases.where('roadmapId').equals(roadmapId).delete();
      await db.roadmaps.delete(roadmapId);
    },
  );
}
