const EXPLICIT_SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

/**
 * 归一化外部链接：
 * - 去掉首尾空白；包含空白字符视为无效
 * - `//example.com` 补全为 https
 * - 缺少协议时自动补全 https://
 * - 仅接受 http / https 协议，其余（如 javascript:）一律返回 null
 */
export function normalizeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) {
    return null;
  }

  let candidate = trimmed;
  if (candidate.startsWith('//')) {
    candidate = `https:${candidate}`;
  } else if (!EXPLICIT_SCHEME.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}
