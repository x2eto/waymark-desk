import { describe, expect, it } from 'vitest';
import { calculateProgress } from '@/services/progress.service';
import type { Task, TaskStatus } from '@/types/entities';

function makeTask(status: TaskStatus, overrides: Partial<Task> = {}): Task {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    roadmapId: 'roadmap-1',
    phaseId: 'phase-1',
    title: 'Task',
    status,
    priority: 'medium',
    sortOrder: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('calculateProgress', () => {
  it('returns zero stats for an empty task list', () => {
    expect(calculateProgress([])).toEqual({
      totalCount: 0,
      effectiveCount: 0,
      doneCount: 0,
      doingCount: 0,
      todoCount: 0,
      skippedCount: 0,
      percentage: 0,
    });
  });

  it('excludes skipped tasks from effective count and percentage', () => {
    const tasks = [
      makeTask('todo'),
      makeTask('doing'),
      makeTask('done'),
      makeTask('done'),
      makeTask('skipped'),
    ];
    expect(calculateProgress(tasks)).toEqual({
      totalCount: 5,
      effectiveCount: 4,
      doneCount: 2,
      doingCount: 1,
      todoCount: 1,
      skippedCount: 1,
      percentage: 50,
    });
  });

  it('returns 0 percentage when all tasks are skipped', () => {
    const result = calculateProgress([makeTask('skipped'), makeTask('skipped')]);
    expect(result.effectiveCount).toBe(0);
    expect(result.percentage).toBe(0);
    expect(Number.isNaN(result.percentage)).toBe(false);
  });

  it('rounds percentage to the nearest integer', () => {
    const oneOfThree = calculateProgress([makeTask('done'), makeTask('todo'), makeTask('todo')]);
    expect(oneOfThree.percentage).toBe(33);

    const twoOfThree = calculateProgress([makeTask('done'), makeTask('done'), makeTask('todo')]);
    expect(twoOfThree.percentage).toBe(67);
  });
});
