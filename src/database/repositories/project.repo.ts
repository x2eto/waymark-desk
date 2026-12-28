import { db } from '@/database/db';
import type { Project } from '@/types/entities';

export interface CreateProjectInput {
  roadmapId: string;
  phaseId?: string;
  taskId?: string;
  title: string;
  image?: string;
  url?: string;
}

export type UpdateProjectInput = Partial<Pick<Project, 'title' | 'image' | 'url'>>;

function sortByUpdatedAtDesc(projects: Project[]): Project[] {
  return [...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function listProjectsByRoadmap(roadmapId: string): Promise<Project[]> {
  const projects = await db.projects.where('roadmapId').equals(roadmapId).toArray();
  return sortByUpdatedAtDesc(projects);
}

/** 阶段级成果：仅返回直接挂在阶段上的成果，不含其下任务的成果 */
export async function listProjectsByPhase(phaseId: string): Promise<Project[]> {
  const projects = await db.projects.where('phaseId').equals(phaseId).toArray();
  return sortByUpdatedAtDesc(projects.filter((project) => !project.taskId));
}

export async function listProjectsByTask(taskId: string): Promise<Project[]> {
  const projects = await db.projects.where('taskId').equals(taskId).toArray();
  return sortByUpdatedAtDesc(projects);
}

export async function getProject(id: string): Promise<Project | undefined> {
  return db.projects.get(id);
}

export async function createProject(input: CreateProjectInput): Promise<Project> {
  const now = new Date().toISOString();
  const project: Project = {
    id: crypto.randomUUID(),
    roadmapId: input.roadmapId,
    ...(input.phaseId ? { phaseId: input.phaseId } : {}),
    ...(input.taskId ? { taskId: input.taskId } : {}),
    title: input.title,
    ...(input.image ? { image: input.image } : {}),
    ...(input.url ? { url: input.url } : {}),
    createdAt: now,
    updatedAt: now,
  };
  await db.projects.add(project);
  return project;
}

export async function updateProject(id: string, patch: UpdateProjectInput): Promise<Project> {
  const existing = await db.projects.get(id);
  if (!existing) {
    throw new Error(`Project not found: ${id}`);
  }
  const updated: Project = {
    ...existing,
    title: patch.title ?? existing.title,
    image: 'image' in patch ? patch.image : existing.image,
    url: 'url' in patch ? patch.url : existing.url,
    id: existing.id,
    roadmapId: existing.roadmapId,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  };
  await db.projects.put(updated);
  return updated;
}

export async function deleteProject(id: string): Promise<void> {
  await db.projects.delete(id);
}
