export type RoadmapStatus = 'active' | 'completed' | 'archived';
export type TaskStatus = 'todo' | 'doing' | 'done' | 'skipped';
export type TaskPriority = 'low' | 'medium' | 'high';
export type ResourceType = 'documentation' | 'tutorial' | 'github' | 'other';

export interface Roadmap {
  id: string;
  title: string;
  description?: string;
  cover?: string;
  status: RoadmapStatus;
  startDate?: string; // YYYY-MM-DD
  targetDate?: string; // YYYY-MM-DD
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
}

export interface Phase {
  id: string;
  roadmapId: string;
  title: string;
  description?: string;
  objectives: string[];
  deliverables: string[];
  acceptanceCriteria: string[];
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  sortOrder: number;
}

export interface Task {
  id: string;
  roadmapId: string;
  phaseId: string;
  title: string;
  description?: string;
  objectives?: string;
  status: TaskStatus;
  priority: TaskPriority;
  plannedDate?: string; // YYYY-MM-DD
  completedAt?: string; // ISO 8601
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Note {
  id: string;
  roadmapId: string;
  phaseId?: string;
  taskId?: string;
  title: string;
  content: string; // Markdown 原文
  createdAt: string;
  updatedAt: string;
}

export interface Resource {
  id: string;
  roadmapId: string;
  phaseId?: string;
  taskId?: string;
  title: string;
  url: string;
  type: ResourceType;
}

export interface Project {
  id: string;
  roadmapId: string;
  phaseId?: string;
  taskId?: string;
  title: string; // 成果名称
  image?: string; // 成果图片（URL 或压缩后的 Base64 Data URL）
  url?: string; // 成果链接（GitHub / Demo 地址）
  createdAt: string;
  updatedAt: string;
}
