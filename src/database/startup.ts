/** 启动阶段（渲染前）产生的可展示问题，交给 AppLayout 挂载后统一以 Toast 提示 */
export interface StartupIssue {
  message: string;
}

let pendingIssue: StartupIssue | null = null;

export function reportStartupIssue(issue: StartupIssue): void {
  pendingIssue = issue;
}

export function consumeStartupIssue(): StartupIssue | null {
  const issue = pendingIssue;
  pendingIssue = null;
  return issue;
}
