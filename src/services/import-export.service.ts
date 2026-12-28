import {
  aiRoadmapImportSchema,
  fullBackupSchema,
  type AiRoadmapImport,
  type FullBackupPayload,
} from '@/types/schemas';
import type { Note, Phase, Project, Resource, Roadmap, Task } from '@/types/entities';
import { emptyToUndefined } from '@/utils/text';

export const BACKUP_SCHEMA_VERSION = 1 as const;

export interface ExportDataset {
  roadmaps: Roadmap[];
  phases: Phase[];
  tasks: Task[];
  notes: Note[];
  resources: Resource[];
  projects: Project[];
}

export type ImportFormat = 'backup' | 'ai';

export type ImportValidationResult =
  | { ok: true; format: 'backup'; payload: FullBackupPayload }
  | { ok: true; format: 'ai'; payload: AiRoadmapImport }
  | { ok: false; errors: string[] };

export interface BackupSummary {
  exportedAt: string;
  roadmapCount: number;
  phaseCount: number;
  taskCount: number;
  noteCount: number;
  resourceCount: number;
  projectCount: number;
}

export interface AiRoadmapSummary {
  title: string;
  phaseCount: number;
  taskCount: number;
}

export interface FlattenAiRoadmapOptions {
  /** 固定时间戳，便于测试 */
  now?: string;
  /** 自定义 ID 生成器，便于测试 */
  generateId?: () => string;
}

export interface FlattenedAiRoadmap {
  roadmap: Roadmap;
  phases: Phase[];
  tasks: Task[];
}

/** 构建全量备份包（纯函数，不读取数据库） */
export function buildBackupPayload(
  data: ExportDataset,
  exportedAt: string = new Date().toISOString(),
): FullBackupPayload {
  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt,
    data: {
      roadmaps: [...data.roadmaps],
      phases: [...data.phases],
      tasks: [...data.tasks],
      notes: [...data.notes],
      resources: [...data.resources],
      projects: [...data.projects],
    },
  };
}

export function serializeBackup(payload: FullBackupPayload): string {
  return JSON.stringify(payload, null, 2);
}

/** 备份文件名：waymark-desk-backup-YYYYMMDD.json（本地日期） */
export function buildBackupFilename(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `waymark-desk-backup-${year}${month}${day}.json`;
}

/** 剥离大模型常见的 ```json ... ``` 代码围栏 */
export function stripJsonCodeFence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed.startsWith('```')) {
    return trimmed;
  }
  const match = /^```[a-zA-Z0-9_-]*\s*\n?([\s\S]*?)\n?```$/.exec(trimmed);
  return match ? match[1].trim() : trimmed;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function formatZodIssues(error: { issues: ReadonlyArray<{ path: readonly PropertyKey[]; message: string }> }): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.map(String).join('.');
    return path ? `${path}：${issue.message}` : issue.message;
  });
}

/** 自动识别导入格式：全量备份 vs AI 树形路线 */
export function detectImportFormat(raw: unknown): ImportFormat | null {
  if (!isRecord(raw)) {
    return null;
  }
  if ('schemaVersion' in raw || 'data' in raw || 'exportedAt' in raw) {
    return 'backup';
  }
  if ('phases' in raw || 'title' in raw) {
    return 'ai';
  }
  return null;
}

function findDuplicateIdErrors(kind: string, items: ReadonlyArray<{ id: string }>): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) {
      duplicates.add(item.id);
    }
    seen.add(item.id);
  }
  return [...duplicates].map((id) => `${kind} ID 重复：${id}`);
}

/**
 * 引用完整性校验：避免导入孤儿数据。
 * 校验 Phase.roadmapId、Task.phaseId、Note/Resource/Project 的关联外键。
 */
export function validateReferentialIntegrity(data: ExportDataset): string[] {
  const errors: string[] = [];

  errors.push(...findDuplicateIdErrors('路线', data.roadmaps));
  errors.push(...findDuplicateIdErrors('阶段', data.phases));
  errors.push(...findDuplicateIdErrors('任务', data.tasks));
  errors.push(...findDuplicateIdErrors('笔记', data.notes));
  errors.push(...findDuplicateIdErrors('资料', data.resources));
  errors.push(...findDuplicateIdErrors('项目成果', data.projects));

  const roadmapIds = new Set(data.roadmaps.map((roadmap) => roadmap.id));
  const phaseById = new Map(data.phases.map((phase) => [phase.id, phase]));
  const taskById = new Map(data.tasks.map((task) => [task.id, task]));

  for (const phase of data.phases) {
    if (!roadmapIds.has(phase.roadmapId)) {
      errors.push(`阶段「${phase.title}」引用了不存在的路线（${phase.roadmapId}）`);
    }
  }

  for (const task of data.tasks) {
    if (!roadmapIds.has(task.roadmapId)) {
      errors.push(`任务「${task.title}」引用了不存在的路线（${task.roadmapId}）`);
    }
    const phase = phaseById.get(task.phaseId);
    if (!phase) {
      errors.push(`任务「${task.title}」引用了不存在的阶段（${task.phaseId}）`);
    } else if (phase.roadmapId !== task.roadmapId) {
      errors.push(`任务「${task.title}」所属路线与阶段「${phase.title}」不一致`);
    }
  }

  function checkOwnedEntity(
    kind: string,
    title: string,
    roadmapId: string,
    phaseId?: string,
    taskId?: string,
  ): void {
    if (!roadmapIds.has(roadmapId)) {
      errors.push(`${kind}「${title}」引用了不存在的路线（${roadmapId}）`);
    }
    if (phaseId !== undefined) {
      const phase = phaseById.get(phaseId);
      if (!phase) {
        errors.push(`${kind}「${title}」引用了不存在的阶段（${phaseId}）`);
      } else if (phase.roadmapId !== roadmapId) {
        errors.push(`${kind}「${title}」所属路线与阶段「${phase.title}」不一致`);
      }
    }
    if (taskId !== undefined) {
      const task = taskById.get(taskId);
      if (!task) {
        errors.push(`${kind}「${title}」引用了不存在的任务（${taskId}）`);
      } else if (task.roadmapId !== roadmapId) {
        errors.push(`${kind}「${title}」所属路线与任务「${task.title}」不一致`);
      }
    }
  }

  for (const note of data.notes) {
    checkOwnedEntity('笔记', note.title, note.roadmapId, note.phaseId, note.taskId);
  }
  for (const resource of data.resources) {
    checkOwnedEntity('资料', resource.title, resource.roadmapId, resource.phaseId, resource.taskId);
  }
  for (const project of data.projects) {
    checkOwnedEntity('项目成果', project.title, project.roadmapId, project.phaseId, project.taskId);
  }

  return errors;
}

/** 校验已解析的 JSON 值，返回规范化后的导入载荷或可读错误列表 */
export function validateImportValue(raw: unknown): ImportValidationResult {
  const format = detectImportFormat(raw);

  if (format === 'backup') {
    if (isRecord(raw) && typeof raw.schemaVersion === 'number' && raw.schemaVersion !== BACKUP_SCHEMA_VERSION) {
      return {
        ok: false,
        errors: [
          `不支持的备份版本：${raw.schemaVersion}。当前仅支持 schemaVersion ${BACKUP_SCHEMA_VERSION}。`,
        ],
      };
    }
    const parsed = fullBackupSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, errors: formatZodIssues(parsed.error) };
    }
    const integrityErrors = validateReferentialIntegrity(parsed.data.data);
    if (integrityErrors.length > 0) {
      return { ok: false, errors: integrityErrors };
    }
    return { ok: true, format: 'backup', payload: parsed.data };
  }

  if (format === 'ai') {
    const parsed = aiRoadmapImportSchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, errors: formatZodIssues(parsed.error) };
    }
    return { ok: true, format: 'ai', payload: parsed.data };
  }

  return {
    ok: false,
    errors: [
      '无法识别的 JSON 格式：需要 Waymark Desk 全量备份（含 schemaVersion / data）或 AI 树形路线（含 title / phases）。',
    ],
  };
}

/** 解析并校验粘贴/上传的 JSON 文本（自动剥离 Markdown 代码围栏） */
export function parseImportText(text: string): ImportValidationResult {
  const cleaned = stripJsonCodeFence(text);
  if (!cleaned) {
    return { ok: false, errors: ['请输入要导入的 JSON 内容。'] };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(cleaned);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, errors: [`JSON 解析失败：${detail}`] };
  }
  return validateImportValue(raw);
}

/**
 * AI 树形 JSON → 扁平实体：自动补全 UUID、外键、sortOrder 与时间戳。
 * 路线默认状态 active，任务默认状态 todo。
 */
export function flattenAiRoadmap(
  input: AiRoadmapImport,
  options: FlattenAiRoadmapOptions = {},
): FlattenedAiRoadmap {
  const now = options.now ?? new Date().toISOString();
  const generateId = options.generateId ?? (() => crypto.randomUUID());
  const roadmapId = generateId();

  const roadmap: Roadmap = {
    id: roadmapId,
    title: input.title,
    description: emptyToUndefined(input.description),
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  const phases: Phase[] = [];
  const tasks: Task[] = [];

  input.phases.forEach((phase, phaseIndex) => {
    const phaseId = generateId();
    phases.push({
      id: phaseId,
      roadmapId,
      title: phase.title,
      description: emptyToUndefined(phase.description),
      objectives: [...phase.objectives],
      deliverables: [...phase.deliverables],
      acceptanceCriteria: [...phase.acceptanceCriteria],
      sortOrder: phaseIndex,
    });

    phase.tasks.forEach((task, taskIndex) => {
      tasks.push({
        id: generateId(),
        roadmapId,
        phaseId,
        title: task.title,
        description: emptyToUndefined(task.description),
        objectives: emptyToUndefined(task.objectives),
        status: 'todo',
        priority: task.priority,
        sortOrder: taskIndex,
        createdAt: now,
        updatedAt: now,
      });
    });
  });

  return { roadmap, phases, tasks };
}

export function summarizeBackup(payload: FullBackupPayload): BackupSummary {
  return {
    exportedAt: payload.exportedAt,
    roadmapCount: payload.data.roadmaps.length,
    phaseCount: payload.data.phases.length,
    taskCount: payload.data.tasks.length,
    noteCount: payload.data.notes.length,
    resourceCount: payload.data.resources.length,
    projectCount: payload.data.projects.length,
  };
}

export function summarizeAiRoadmap(input: AiRoadmapImport): AiRoadmapSummary {
  return {
    title: input.title,
    phaseCount: input.phases.length,
    taskCount: input.phases.reduce((total, phase) => total + phase.tasks.length, 0),
  };
}
