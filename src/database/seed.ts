import { db } from '@/database/db';
import type { Note, Phase, Project, Resource, Roadmap, Task } from '@/types/entities';
import { readStorageItem, STORAGE_KEYS, writeStorageItem } from '@/utils/storage';

interface SeedPhase {
  title: string;
  description: string;
  objectives: string[];
  deliverables: string[];
  acceptanceCriteria: string[];
  tasks: Array<{
    title: string;
    description: string;
    priority: Task['priority'];
    status?: Task['status'];
  }>;
}

export interface SeedDataset {
  roadmap: Roadmap;
  phases: Phase[];
  tasks: Task[];
  notes: Note[];
  resources: Resource[];
  projects: Project[];
}

export interface SampleImportResult {
  roadmap: Roadmap;
  phaseCount: number;
  taskCount: number;
}

const SEED_PHASES: SeedPhase[] = [
  {
    title: '阶段一：Web 工程基础与 TypeScript 进阶',
    description: '打牢现代前端工程化基础，掌握 TypeScript 类型系统。',
    objectives: ['熟悉 Vite + React 19 工程配置', '掌握 TypeScript 泛型与类型推导'],
    deliverables: ['可运行的工程模板', '类型安全的组件示例'],
    acceptanceCriteria: ['严格模式下无类型错误', '理解组件与状态边界'],
    tasks: [
      {
        title: '搭建 Vite + React + TypeScript 工程模板',
        description: '初始化项目并完成严格模式、路径别名、Tailwind CSS v4 配置。',
        priority: 'high',
        status: 'done',
      },
      {
        title: '掌握 TypeScript 泛型与类型体操基础',
        description: '练习泛型约束、条件类型与工具类型。',
        priority: 'high',
        status: 'doing',
      },
      {
        title: '使用 Tailwind CSS 实现响应式布局',
        description: '完成侧边栏与移动端适配的基础布局。',
        priority: 'medium',
      },
    ],
  },
  {
    title: '阶段二：前端架构与本地数据层',
    description: '掌握组件架构设计与 IndexedDB 本地持久化方案。',
    objectives: ['理解单一数据源架构', '掌握 Dexie.js 与事务处理'],
    deliverables: ['Repository 数据访问层', '可复用的数据 Hooks'],
    acceptanceCriteria: ['所有写入经由 Repository', '级联删除完整且事务安全'],
    tasks: [
      {
        title: '深入理解 React 状态与组件设计模式',
        description: '梳理本地 UI 状态与持久化状态的边界。',
        priority: 'high',
      },
      {
        title: '使用 Dexie.js 实现本地数据持久化',
        description: '设计表索引并实现路线、阶段、任务的基础 CRUD。',
        priority: 'high',
      },
      {
        title: '构建可复用的表单校验体系',
        description: '使用 React Hook Form + Zod 统一表单与导入校验。',
        priority: 'medium',
      },
    ],
  },
  {
    title: '阶段三：全栈能力与 AI 应用实战',
    description: '补齐后端与 AI 应用开发能力，完成可展示的实战项目。',
    objectives: ['掌握 API 设计与鉴权基础', '具备调用大模型 API 的实战经验'],
    deliverables: ['全栈 Demo 项目', '项目成果展示页'],
    acceptanceCriteria: ['核心流程可完整演示', '代码与文档沉淀完整'],
    tasks: [
      {
        title: '实现 REST API 与鉴权基础',
        description: '设计接口规范并实现基础认证授权流程。',
        priority: 'medium',
      },
      {
        title: '接入大模型 API 实现智能助手',
        description: '封装模型调用、上下文管理与错误处理。',
        priority: 'high',
      },
      {
        title: '部署全栈应用到生产环境',
        description: '完成静态构建、环境变量与部署验证。',
        priority: 'medium',
      },
    ],
  },
];

/** 生成一套全新的示例路线数据（每次调用都会生成新的 ID 与时间戳） */
export function buildSeedDataset(now: string = new Date().toISOString()): SeedDataset {
  const roadmapId = crypto.randomUUID();

  const roadmap: Roadmap = {
    id: roadmapId,
    title: 'AI 全栈工程师学习路线',
    description: '从现代前端工程化到全栈与 AI 应用开发的系统学习路线示例。',
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  const phases: Phase[] = [];
  const tasks: Task[] = [];

  SEED_PHASES.forEach((seedPhase, phaseIndex) => {
    const phaseId = crypto.randomUUID();
    phases.push({
      id: phaseId,
      roadmapId,
      title: seedPhase.title,
      description: seedPhase.description,
      objectives: seedPhase.objectives,
      deliverables: seedPhase.deliverables,
      acceptanceCriteria: seedPhase.acceptanceCriteria,
      sortOrder: phaseIndex,
    });

    seedPhase.tasks.forEach((seedTask, taskIndex) => {
      const status = seedTask.status ?? 'todo';
      tasks.push({
        id: crypto.randomUUID(),
        roadmapId,
        phaseId,
        title: seedTask.title,
        description: seedTask.description,
        status,
        priority: seedTask.priority,
        completedAt: status === 'done' ? now : undefined,
        sortOrder: taskIndex,
        createdAt: now,
        updatedAt: now,
      });
    });
  });

  const [firstPhase, secondPhase, thirdPhase] = phases;
  const firstPhaseFirstTask = tasks.find((task) => task.phaseId === firstPhase.id);

  const notes: Note[] = [
    {
      id: crypto.randomUUID(),
      roadmapId,
      phaseId: firstPhase.id,
      title: '阶段一学习笔记：工程化配置要点',
      content:
        '## Vite + React 工程配置\n\n- 使用 `strict: true` 打开严格模式，提前暴露类型问题\n- 通过 `@/` 别名映射 `src/`，减少相对路径嵌套\n- Tailwind CSS v4 通过 `@tailwindcss/vite` 插件直接接入\n\n> 阶段目标：打牢工程化基础，再进入架构设计。',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: crypto.randomUUID(),
      roadmapId,
      phaseId: firstPhase.id,
      taskId: firstPhaseFirstTask?.id,
      title: 'Vite 模板初始化记录',
      content:
        '### 已完成\n\n1. 初始化 Vite + React + TypeScript 工程\n2. 配置路径别名与主题样式\n3. 验证 `pnpm typecheck` 与 `pnpm build` 均通过',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const resources: Resource[] = [
    {
      id: crypto.randomUUID(),
      roadmapId,
      phaseId: firstPhase.id,
      title: 'React 官方文档',
      url: 'https://react.dev/learn',
      type: 'documentation',
    },
    {
      id: crypto.randomUUID(),
      roadmapId,
      phaseId: firstPhase.id,
      title: 'TypeScript 手册',
      url: 'https://www.typescriptlang.org/docs/handbook/intro.html',
      type: 'documentation',
    },
    {
      id: crypto.randomUUID(),
      roadmapId,
      phaseId: secondPhase.id,
      title: 'Dexie.js 文档',
      url: 'https://dexie.org/docs/',
      type: 'documentation',
    },
  ];

  const projects: Project[] = [
    {
      id: crypto.randomUUID(),
      roadmapId,
      phaseId: thirdPhase.id,
      title: 'Waymark Desk 学习管理台',
      url: 'https://github.com/x2eto/waymark-desk',
      createdAt: now,
      updatedAt: now,
    },
  ];

  return { roadmap, phases, tasks, notes, resources, projects };
}

/**
 * 幂等初始化：仅当 localStorage 未标记且数据库无路线时写入示例数据。
 */
export async function seedInitialData(): Promise<void> {
  if (readStorageItem(STORAGE_KEYS.seedInitialized)) {
    return;
  }
  const count = await db.roadmaps.count();
  if (count > 0) {
    return;
  }

  const { roadmap, phases, tasks, notes, resources, projects } = buildSeedDataset();
  await db.transaction(
    'rw',
    [db.roadmaps, db.phases, db.tasks, db.notes, db.resources, db.projects],
    async () => {
      await db.roadmaps.add(roadmap);
      await db.phases.bulkAdd(phases);
      await db.tasks.bulkAdd(tasks);
      await db.notes.bulkAdd(notes);
      await db.resources.bulkAdd(resources);
      await db.projects.bulkAdd(projects);
    },
  );

  writeStorageItem(STORAGE_KEYS.seedInitialized, 'true');
}

/** 手动重新导入示例路线：作为一条新路线追加，不影响现有数据 */
export async function importSampleRoadmap(): Promise<SampleImportResult> {
  const { roadmap, phases, tasks, notes, resources, projects } = buildSeedDataset();
  await db.transaction(
    'rw',
    [db.roadmaps, db.phases, db.tasks, db.notes, db.resources, db.projects],
    async () => {
      await db.roadmaps.add(roadmap);
      await db.phases.bulkAdd(phases);
      await db.tasks.bulkAdd(tasks);
      await db.notes.bulkAdd(notes);
      await db.resources.bulkAdd(resources);
      await db.projects.bulkAdd(projects);
    },
  );
  return { roadmap, phaseCount: phases.length, taskCount: tasks.length };
}
