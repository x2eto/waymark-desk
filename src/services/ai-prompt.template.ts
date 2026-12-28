/**
 * 内置 AI Prompt：引导外部大模型输出符合 aiRoadmapImportSchema 的树形 JSON。
 * 该模板会出现在「数据管理 → AI 辅助生成路线」中，供用户一键复制。
 */
export const AI_ROADMAP_PROMPT = `你是一位资深的学习规划导师。请根据我提供的学习主题，设计一条结构清晰、可执行、循序渐进的个人学习路线。

## 输出要求
1. 只输出一个合法的 JSON 对象，不要输出任何解释文字，也不要用 Markdown 代码块包裹。
2. JSON 必须严格符合以下结构（不要增删字段名，不要输出 id、sortOrder、时间戳等字段）：
{
  "title": "路线标题",
  "description": "路线简介（1-2 句话说明目标与适用人群）",
  "phases": [
    {
      "title": "阶段标题",
      "description": "阶段说明",
      "objectives": ["阶段学习目标 1", "阶段学习目标 2"],
      "deliverables": ["可验证的交付物 1"],
      "acceptanceCriteria": ["验收标准 1"],
      "tasks": [
        {
          "title": "任务标题（具体可执行）",
          "description": "任务说明（做什么、怎么做）",
          "objectives": "完成该任务要达成的学习目标",
          "priority": "high"
        }
      ]
    }
  ]
}

## 内容约束
- phases 至少 1 个，建议 3-5 个，按从基础到进阶的顺序排列。
- 每个阶段包含 3-6 个具体可执行的任务；每个阶段至少包含 1 个 objectives、deliverables 和 acceptanceCriteria 条目。
- priority 只能是 "high"、"medium"、"low" 之一。
- 所有文本使用简体中文；任务标题简洁明确，避免空泛表述。

## 我的学习主题
请在这里补充你想学习的主题、当前基础、期望周期与每周可投入时间（例如：我想在 8 周内系统学习 TypeScript 类型体操，已有 JavaScript 基础，每周可投入 6 小时）。

请直接输出 JSON。`;

/** 用于界面中展示一个最小可运行的 JSON 示例 */
export const AI_ROADMAP_JSON_EXAMPLE = `{
  "title": "示例：TypeScript 类型体操进阶",
  "description": "用 4 周系统掌握泛型、条件类型与类型工具。",
  "phases": [
    {
      "title": "阶段一：泛型基础",
      "description": "重新理解泛型约束与推导。",
      "objectives": ["掌握泛型约束", "理解类型推导"],
      "deliverables": ["泛型工具函数集"],
      "acceptanceCriteria": ["能独立实现 Pick / Omit"],
      "tasks": [
        {
          "title": "实现 Pick 与 Omit",
          "description": "手写 MyPick、MyOmit 并写出对比测试。",
          "objectives": "理解映射类型与 keyof 的组合",
          "priority": "high"
        }
      ]
    }
  ]
}`;
