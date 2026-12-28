import { db } from '@/database/db';
import type { Task, TaskPriority, TaskStatus } from '@/types/entities';

export interface CreateTaskInput {
  roadmapId: string;
  phaseId: string;
  title: string;
  description?: string;
  objectives?: string;
  priority?: TaskPriority;
  plannedDate?: string;
}

export type UpdateTaskInput = Partial<
  Omit<Task, 'id' | 'roadmapId' | 'phaseId' | 'completedAt' | 'createdAt' | 'updatedAt'>
>;

export type ReorderDirection = 'up' | 'down';

export async function listTasksByPhase(phaseId: string): Promise<Task[]> {
  return db.tasks.where('phaseId').equals(phaseId).sortBy('sortOrder');
}

export async function listTasksByRoadmap(roadmapId: string): Promise<Task[]> {
  return db.tasks.where('roadmapId').equals(roadmapId).toArray();
}

export async function listAllTasks(): Promise<Task[]> {
  return db.tasks.toArray();
}

export async function getTask(id: string): Promise<Task | undefined> {
  return db.tasks.get(id);
}

export async function createTask(input: CreateTaskInput): Promise<Task> {
  const existing = await db.tasks.where('phaseId').equals(input.phaseId).toArray();
  const sortOrder = existing.length === 0 ? 0 : Math.max(...existing.map((t) => t.sortOrder)) + 1;
  const now = new Date().toISOString();
  const task: Task = {
    id: crypto.randomUUID(),
    roadmapId: input.roadmapId,
    phaseId: input.phaseId,
    title: input.title,
    description: input.description,
    objectives: input.objectives,
    status: 'todo',
    priority: input.priority ?? 'medium',
    plannedDate: input.plannedDate,
    sortOrder,
    createdAt: now,
    updatedAt: now,
  };
  await db.tasks.add(task);
  return task;
}

/**
 * 更新任务；严格维护 completedAt 不变量：
 * - 切换到 done 时写入当前 ISO 时间
 * - 离开 done 时清空 completedAt
 */
export async function updateTask(id: string, patch: UpdateTaskInput): Promise<Task> {
  const existing = await db.tasks.get(id);
  if (!existing) {
    throw new Error(`Task not found: ${id}`);
  }

  const now = new Date().toISOString();
  let completedAt = existing.completedAt;
  if (patch.status !== undefined) {
    if (patch.status === 'done') {
      if (existing.status !== 'done') {
        completedAt = now;
      }
    } else {
      completedAt = undefined;
    }
  }

  const updated: Task = {
    ...existing,
    ...patch,
    id: existing.id,
    roadmapId: existing.roadmapId,
    phaseId: existing.phaseId,
    completedAt,
    createdAt: existing.createdAt,
    updatedAt: now,
  };
  await db.tasks.put(updated);
  return updated;
}

export async function updateTaskStatus(id: string, status: TaskStatus): Promise<Task> {
  return updateTask(id, { status });
}

export async function deleteTaskCascade(taskId: string): Promise<void> {
  await db.transaction('rw', [db.tasks, db.notes, db.resources, db.projects], async () => {
    await db.projects.where('taskId').equals(taskId).delete();
    await db.resources.where('taskId').equals(taskId).delete();
    await db.notes.where('taskId').equals(taskId).delete();
    await db.tasks.delete(taskId);
  });
}

export async function moveTask(id: string, direction: ReorderDirection): Promise<void> {
  await db.transaction('rw', db.tasks, async () => {
    const target = await db.tasks.get(id);
    if (!target) {
      throw new Error(`Task not found: ${id}`);
    }
    const tasks = await db.tasks.where('phaseId').equals(target.phaseId).sortBy('sortOrder');
    const index = tasks.findIndex((task) => task.id === id);
    const swapIndex = direction === 'up' ? index - 1 : index + 1;
    if (index < 0 || swapIndex < 0 || swapIndex >= tasks.length) {
      return;
    }
    const current = tasks[index];
    const neighbor = tasks[swapIndex];
    await db.tasks.update(current.id, { sortOrder: neighbor.sortOrder });
    await db.tasks.update(neighbor.id, { sortOrder: current.sortOrder });
  });
}
