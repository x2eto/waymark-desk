/** 多行文本 → 去除首尾空白并过滤空行的数组 */
export function splitLines(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function joinLines(items?: readonly string[]): string {
  return (items ?? []).join('\n');
}

/** 表单空字符串统一转为 undefined，避免写入无意义的空字段 */
export function emptyToUndefined(value?: string): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}
