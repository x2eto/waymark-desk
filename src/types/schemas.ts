import { z } from 'zod';
import { parseDateKey } from '@/utils/date';
import { isProjectImageValue } from '@/utils/image';
import { normalizeExternalUrl } from '@/utils/url';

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
  title: z.string().trim().min(1, '任务标题不能为空'),
  description: z.string().optional(),
  objectives: z.string().optional(),
  priority: taskPrioritySchema.default('medium'),
});

export const aiPhaseSchema = z.object({
  title: z.string().trim().min(1, '阶段标题不能为空'),
  description: z.string().optional(),
  objectives: z.array(z.string()).default([]),
  deliverables: z.array(z.string()).default([]),
  acceptanceCriteria: z.array(z.string()).default([]),
  tasks: z.array(aiTaskSchema).default([]),
});

export const aiRoadmapImportSchema = z.object({
  title: z.string().trim().min(1, '路线标题不能为空'),
  description: z.string().optional(),
  phases: z.array(aiPhaseSchema).min(1, '至少需要包含 1 个学习阶段'),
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

/** 路线表单（新建 / 编辑弹窗） */
export const roadmapFormSchema = z
  .object({
    title: z.string().trim().min(1, '请输入路线名称').max(80, '路线名称不能超过 80 个字符'),
    description: z.string().trim().max(500, '路线简介不能超过 500 个字符'),
    status: roadmapStatusSchema,
    startDate: z.string(),
    targetDate: z.string(),
  })
  .refine((value) => !value.startDate || !value.targetDate || value.targetDate >= value.startDate, {
    message: '目标日期不能早于开始日期',
    path: ['targetDate'],
  });

export type RoadmapFormValues = z.infer<typeof roadmapFormSchema>;

/** 阶段表单（新建 / 编辑弹窗）；数组字段以“每行一条”的文本编辑 */
export const phaseFormSchema = z
  .object({
    title: z.string().trim().min(1, '请输入阶段名称').max(100, '阶段名称不能超过 100 个字符'),
    description: z.string().trim().max(500, '阶段说明不能超过 500 个字符'),
    startDate: z.string(),
    endDate: z.string(),
    objectivesText: z.string(),
    deliverablesText: z.string(),
    acceptanceCriteriaText: z.string(),
  })
  .refine((value) => !value.startDate || !value.endDate || value.endDate >= value.startDate, {
    message: '结束日期不能早于开始日期',
    path: ['endDate'],
  });

export type PhaseFormValues = z.infer<typeof phaseFormSchema>;

/** 任务抽屉表单（TaskSheet 基础信息编辑） */
export const taskFormSchema = z.object({
  title: z.string().trim().min(1, '请输入任务标题').max(120, '任务标题不能超过 120 个字符'),
  status: taskStatusSchema,
  priority: taskPrioritySchema,
  plannedDate: z
    .string()
    .trim()
    .refine((value) => value === '' || (/^\d{4}-\d{2}-\d{2}$/.test(value) && parseDateKey(value) !== null), {
      message: '计划完成日期格式不正确',
    }),
  description: z.string().trim().max(1000, '任务描述不能超过 1000 个字符'),
  objectives: z.string().trim().max(1000, '学习目标不能超过 1000 个字符'),
});

export type TaskFormValues = z.infer<typeof taskFormSchema>;

/** 笔记表单（Markdown 原文） */
export const noteFormSchema = z.object({
  title: z.string().trim().min(1, '请输入笔记标题').max(100, '笔记标题不能超过 100 个字符'),
  content: z.string().max(50000, '笔记内容不能超过 50000 个字符'),
});

export type NoteFormValues = z.infer<typeof noteFormSchema>;

/** 参考资料表单：链接自动补全协议并仅接受 http(s) */
export const resourceFormSchema = z.object({
  title: z.string().trim().min(1, '请输入资料名称').max(100, '资料名称不能超过 100 个字符'),
  url: z
    .string()
    .trim()
    .min(1, '请输入资料链接')
    .refine((value) => normalizeExternalUrl(value) !== null, {
      message: '请输入有效的 http(s) 链接',
    })
    .transform((value) => normalizeExternalUrl(value) ?? value),
  type: resourceTypeSchema,
});

export type ResourceFormValues = z.infer<typeof resourceFormSchema>;

/** 项目成果表单：图片可为外链或压缩后的 Data URL，链接可留空 */
export const projectFormSchema = z
  .object({
    title: z.string().trim().min(1, '请输入成果名称').max(100, '成果名称不能超过 100 个字符'),
    image: z.string().trim(),
    url: z.string().trim(),
  })
  .superRefine((value, ctx) => {
    if (value.image && !isProjectImageValue(value.image)) {
      ctx.addIssue({
        code: 'custom',
        path: ['image'],
        message: '图片需为 http(s) 链接，或通过上传压缩后的本地图片（≤ 200KB）',
      });
    }
    if (value.url && normalizeExternalUrl(value.url) === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['url'],
        message: '请输入有效的 http(s) 链接',
      });
    }
  });

export type ProjectFormValues = z.infer<typeof projectFormSchema>;
