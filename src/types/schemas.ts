import { z } from 'zod';

export const roadmapStatusSchema = z.enum(['active', 'completed', 'archived']);
export const taskStatusSchema = z.enum(['todo', 'doing', 'done', 'skipped']);
export const taskPrioritySchema = z.enum(['low', 'medium', 'high']);
export const resourceTypeSchema = z.enum(['documentation', 'tutorial', 'github', 'other']);

export const roadmapSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().optional(),
  cover: z.string().optional(),
  status: roadmapStatusSchema,
  startDate: z.string().optional(),
  targetDate: z.string().optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const phaseSchema = z.object({
  id: z.string().min(1),
  roadmapId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().optional(),
  objectives: z.array(z.string()),
  deliverables: z.array(z.string()),
  acceptanceCriteria: z.array(z.string()),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  sortOrder: z.number().int(),
});

export const taskSchema = z.object({
  id: z.string().min(1),
  roadmapId: z.string().min(1),
  phaseId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().optional(),
  objectives: z.string().optional(),
  status: taskStatusSchema,
  priority: taskPrioritySchema,
  plannedDate: z.string().optional(),
  completedAt: z.string().optional(),
  sortOrder: z.number().int(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const noteSchema = z.object({
  id: z.string().min(1),
  roadmapId: z.string().min(1),
  phaseId: z.string().optional(),
  taskId: z.string().optional(),
  title: z.string().min(1),
  content: z.string(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const resourceSchema = z.object({
  id: z.string().min(1),
  roadmapId: z.string().min(1),
  phaseId: z.string().optional(),
  taskId: z.string().optional(),
  title: z.string().min(1),
  url: z.string().min(1),
  type: resourceTypeSchema,
});

export const projectSchema = z.object({
  id: z.string().min(1),
  roadmapId: z.string().min(1),
  phaseId: z.string().optional(),
  taskId: z.string().optional(),
  title: z.string().min(1),
  image: z.string().optional(),
  url: z.string().optional(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export type RoadmapInput = z.infer<typeof roadmapSchema>;
export type PhaseInput = z.infer<typeof phaseSchema>;
export type TaskInput = z.infer<typeof taskSchema>;

/** AI 树形生成格式：无需 id、时间戳与外键 */
export const aiTaskSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  objectives: z.string().optional(),
  priority: taskPrioritySchema.default('medium'),
});

export const aiPhaseSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  objectives: z.array(z.string()).default([]),
  deliverables: z.array(z.string()).default([]),
  acceptanceCriteria: z.array(z.string()).default([]),
  tasks: z.array(aiTaskSchema).default([]),
});

export const aiRoadmapImportSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  phases: z.array(aiPhaseSchema).min(1),
});

export type AiRoadmapImport = z.infer<typeof aiRoadmapImportSchema>;

export const fullBackupSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string().min(1),
  data: z.object({
    roadmaps: z.array(roadmapSchema),
    phases: z.array(phaseSchema),
    tasks: z.array(taskSchema),
    notes: z.array(noteSchema),
    resources: z.array(resourceSchema),
    projects: z.array(projectSchema),
  }),
});

export type FullBackupPayload = z.infer<typeof fullBackupSchema>;
