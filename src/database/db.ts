import Dexie, { type Table } from 'dexie';
import type { Roadmap, Phase, Task, Note, Resource, Project } from '@/types/entities';

export class WaymarkDeskDB extends Dexie {
  roadmaps!: Table<Roadmap, string>;
  phases!: Table<Phase, string>;
  tasks!: Table<Task, string>;
  notes!: Table<Note, string>;
  resources!: Table<Resource, string>;
  projects!: Table<Project, string>;

  constructor() {
    super('waymark_desk_db');

    this.version(1).stores({
      roadmaps: 'id, status, updatedAt',
      phases: 'id, roadmapId, [roadmapId+sortOrder]',
      tasks: 'id, roadmapId, phaseId, status, priority, plannedDate, [phaseId+sortOrder]',
      notes: 'id, roadmapId, phaseId, taskId, updatedAt',
      resources: 'id, roadmapId, phaseId, taskId',
      projects: 'id, roadmapId, phaseId, taskId, updatedAt',
    });
  }
}

export const db = new WaymarkDeskDB();
