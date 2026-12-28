import { db } from '@/database/db';
import type { Resource, ResourceType } from '@/types/entities';

export interface CreateResourceInput {
  roadmapId: string;
  phaseId?: string;
  taskId?: string;
  title: string;
  url: string;
  type: ResourceType;
}

export type UpdateResourceInput = Partial<Pick<Resource, 'title' | 'url' | 'type'>>;

/** Resource 无时间戳字段，按标题做确定性的码点排序保证列表顺序稳定 */
function compareText(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

function sortResources(resources: Resource[]): Resource[] {
  return [...resources].sort(
    (a, b) => compareText(a.title, b.title) || compareText(a.type, b.type),
  );
}

export async function listResourcesByRoadmap(roadmapId: string): Promise<Resource[]> {
  const resources = await db.resources.where('roadmapId').equals(roadmapId).toArray();
  return sortResources(resources);
}

/** 阶段级资料：仅返回直接挂在阶段上的资料，不含其下任务的资料 */
export async function listResourcesByPhase(phaseId: string): Promise<Resource[]> {
  const resources = await db.resources.where('phaseId').equals(phaseId).toArray();
  return sortResources(resources.filter((resource) => !resource.taskId));
}

export async function listResourcesByTask(taskId: string): Promise<Resource[]> {
  const resources = await db.resources.where('taskId').equals(taskId).toArray();
  return sortResources(resources);
}

export async function getResource(id: string): Promise<Resource | undefined> {
  return db.resources.get(id);
}

export async function createResource(input: CreateResourceInput): Promise<Resource> {
  const resource: Resource = {
    id: crypto.randomUUID(),
    roadmapId: input.roadmapId,
    ...(input.phaseId ? { phaseId: input.phaseId } : {}),
    ...(input.taskId ? { taskId: input.taskId } : {}),
    title: input.title,
    url: input.url,
    type: input.type,
  };
  await db.resources.add(resource);
  return resource;
}

export async function updateResource(
  id: string,
  patch: UpdateResourceInput,
): Promise<Resource> {
  const existing = await db.resources.get(id);
  if (!existing) {
    throw new Error(`Resource not found: ${id}`);
  }
  const updated: Resource = {
    ...existing,
    title: patch.title ?? existing.title,
    url: patch.url ?? existing.url,
    type: patch.type ?? existing.type,
    id: existing.id,
    roadmapId: existing.roadmapId,
  };
  await db.resources.put(updated);
  return updated;
}

export async function deleteResource(id: string): Promise<void> {
  await db.resources.delete(id);
}
