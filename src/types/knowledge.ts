/** 笔记 / 参考资料 / 项目成果的归属范围：必须属于某条路线，可进一步挂到阶段或任务 */
export interface KnowledgeScope {
  roadmapId: string;
  phaseId?: string;
  taskId?: string;
}
