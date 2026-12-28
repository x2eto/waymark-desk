import { db } from '@/database/db';
import type { Phase } from '@/types/entities';

export interface CreatePhaseInput {
  roadmapId: string;
  title: string;
  description?: string;
  objectives?: string[];
  deliverables?: string[];
  acceptanceCriteria?: string[];
  startDate?: string;
  endDate?: string;
}

export type UpdatePhaseInput = Partial<
  Omit<Phase, 'id' | 'roadmapId' | 'sortOrder'>
>;

export type ReorderDirection = 'up' | 'down';

export async function listPhasesByRoadmap(roadmapId: string): Promise<Phase[]> {
  return db.phases.where('roadmapId').equals(roadmapId).sortBy('sortOrder');
}

export async function listAllPhases(): Promise<Phase[]> {
  return db.phases.toArray();
}

export async function getPhase(id: string): Promise<Phase | undefined> {
  return db.phases.get(id);
}

export async function createPhase(input: CreatePhaseInput): Promise<Phase> {
  const existing = await listPhasesByRoadmap(input.roadmapId);
  const sortOrder = existing.length === 0 ? 0 : Math.max(...existing.map((p) => p.sortOrder)) + 1;
  const phase: Phase = {
    id: crypto.randomUUID(),
    roadmapId: input.roadmapId,
    title: input.title,
    description: input.description,
    objectives: input.objectives ?? [],
    deliverables: input.deliverables ?? [],
    acceptanceCriteria: input.acceptanceCriteria ?? [],
    startDate: input.startDate,
    endDate: input.endDate,
    sortOrder,
  };
  await db.phases.add(phase);
  return phase;
}

export async function updatePhase(id: string, patch: UpdatePhaseInput): Promise<Phase> {
  const existing = await db.phases.get(id);
  if (!existing) {
    throw new Error(`Phase not found: ${id}`);
  }
  const updated: Phase = {
    ...existing,
    ...patch,
    id: existing.id,
    roadmapId: existing.roadmapId,
    sortOrder: existing.sortOrder,
  };
  await db.phases.put(updated);
  return updated;
}

export async function deletePhaseCascade(phaseId: string): Promise<void> {
  await db.transaction(
    'rw',
    [db.phases, db.tasks, db.notes, db.resources, db.projects],
    async () => {
      const tasks = await db.tasks.where('phaseId').equals(phaseId).toArray();
      const taskIds = tasks.map((task) => task.id);

      await db.projects.where('phaseId').equals(phaseId).delete();
      await db.resources.where('phaseId').equals(phaseId).delete();
      await db.notes.where('phaseId').equals(phaseId).delete();

      if (taskIds.length > 0) {
        await db.projects.where('taskId').anyOf(taskIds).delete();
        await db.resources.where('taskId').anyOf(taskIds).delete();
        await db.notes.where('taskId').anyOf(taskIds).delete();
      }

      await db.tasks.where('phaseId').equals(phaseId).delete();
      await db.phases.delete(phaseId);
    },
  );
}

export async function movePhase(id: string, direction: ReorderDirection): Promise<void> {
  await db.transaction('rw', db.phases, async () => {
    const target = await db.phases.get(id);
    if (!target) {
      throw new Error(`Phase not found: ${id}`);
    }
    const phases = await db.phases.where('roadmapId').equals(target.roadmapId).sortBy('sortOrder');
    const index = phases.findIndex((phase) => phase.id === id);
    const swapIndex = direction === 'up' ? index - 1 : index + 1;
    if (index < 0 || swapIndex < 0 || swapIndex >= phases.length) {
      return;
    }
    const current = phases[index];
    const neighbor = phases[swapIndex];
    await db.phases.update(current.id, { sortOrder: neighbor.sortOrder });
    await db.phases.update(neighbor.id, { sortOrder: current.sortOrder });
  });
}
