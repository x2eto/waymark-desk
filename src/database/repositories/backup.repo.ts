import { db } from '@/database/db';
import { flattenAiRoadmap, type ExportDataset } from '@/services/import-export.service';
import type { AiRoadmapImport, FullBackupPayload } from '@/types/schemas';
import type { Roadmap } from '@/types/entities';

export interface DataCounts {
  roadmaps: number;
  phases: number;
  tasks: number;
  notes: number;
  resources: number;
  projects: number;
}

export interface AiImportResult {
  roadmap: Roadmap;
  phaseCount: number;
  taskCount: number;
}

const ALL_TABLES = [
  db.roadmaps,
  db.phases,
  db.tasks,
  db.notes,
  db.resources,
  db.projects,
];

async function clearAllTables(): Promise<void> {
  await db.projects.clear();
  await db.resources.clear();
  await db.notes.clear();
  await db.tasks.clear();
  await db.phases.clear();
  await db.roadmaps.clear();
}

/** 读取全量数据用于导出（不含任何写入） */
export async function collectExportData(): Promise<ExportDataset> {
  const [roadmaps, phases, tasks, notes, resources, projects] = await Promise.all([
    db.roadmaps.toArray(),
    db.phases.toArray(),
    db.tasks.toArray(),
    db.notes.toArray(),
    db.resources.toArray(),
    db.projects.toArray(),
  ]);
  return { roadmaps, phases, tasks, notes, resources, projects };
}

export async function countAllData(): Promise<DataCounts> {
  const [roadmaps, phases, tasks, notes, resources, projects] = await Promise.all([
    db.roadmaps.count(),
    db.phases.count(),
    db.tasks.count(),
    db.notes.count(),
    db.resources.count(),
    db.projects.count(),
  ]);
  return { roadmaps, phases, tasks, notes, resources, projects };
}

/**
 * 全量备份覆盖导入：清空全部表并批量写入，全程处于单一读写事务中，
 * 任意一步失败都会整体回滚，不会破坏原有数据。
 */
export async function restoreFullBackup(payload: FullBackupPayload): Promise<void> {
  const { roadmaps, phases, tasks, notes, resources, projects } = payload.data;
  await db.transaction('rw', ALL_TABLES, async () => {
    await clearAllTables();
    if (roadmaps.length > 0) {
      await db.roadmaps.bulkAdd(roadmaps);
    }
    if (phases.length > 0) {
      await db.phases.bulkAdd(phases);
    }
    if (tasks.length > 0) {
      await db.tasks.bulkAdd(tasks);
    }
    if (notes.length > 0) {
      await db.notes.bulkAdd(notes);
    }
    if (resources.length > 0) {
      await db.resources.bulkAdd(resources);
    }
    if (projects.length > 0) {
      await db.projects.bulkAdd(projects);
    }
  });
}

/**
 * AI 树形路线追加导入：不影响现有路线，在单一事务中写入路线、阶段与任务。
 */
export async function importAiRoadmap(input: AiRoadmapImport): Promise<AiImportResult> {
  const { roadmap, phases, tasks } = flattenAiRoadmap(input);
  await db.transaction('rw', [db.roadmaps, db.phases, db.tasks], async () => {
    await db.roadmaps.add(roadmap);
    if (phases.length > 0) {
      await db.phases.bulkAdd(phases);
    }
    if (tasks.length > 0) {
      await db.tasks.bulkAdd(tasks);
    }
  });
  return { roadmap, phaseCount: phases.length, taskCount: tasks.length };
}

/** 清空全部业务表（事务原子执行） */
export async function clearAllData(): Promise<void> {
  await db.transaction('rw', ALL_TABLES, async () => {
    await clearAllTables();
  });
}
