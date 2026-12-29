/**
 * 统一的用户可读错误文案工具（纯函数，不依赖 React / DOM / Dexie）。
 * 浏览器本地存储（IndexedDB / localStorage）异常会被映射为明确的中文指引，
 * 其它错误回退到调用方传入的兜底文案。
 */

const QUOTA_MESSAGE = '本地存储空间不足，请清理浏览器存储空间，或先导出备份后重试';
const UNAVAILABLE_MESSAGE = '本地数据库暂时不可用，请刷新页面后重试';
const BLOCKED_MESSAGE = '本地数据库被其它标签页占用，请关闭其它标签页后重试';
const SECURITY_MESSAGE = '当前浏览器禁止访问本地存储（可能处于隐私模式），请更换浏览器或关闭无痕模式';

interface ErrorLike {
  name?: unknown;
  message?: unknown;
  code?: unknown;
  inner?: unknown;
}

function asErrorLike(error: unknown): ErrorLike | null {
  if (typeof error === 'object' && error !== null) {
    return error as ErrorLike;
  }
  return null;
}

/** 收集错误对象本身、其 inner（Dexie 包装）以及 message 中的可识别名称 */
function collectErrorSignals(error: unknown): { names: string[]; message: string } {
  const names: string[] = [];
  const messages: string[] = [];
  let current: unknown = error;

  for (let depth = 0; depth < 4 && current; depth += 1) {
    const like = asErrorLike(current);
    if (!like) {
      if (typeof current === 'string') {
        messages.push(current);
      }
      break;
    }
    if (typeof like.name === 'string') {
      names.push(like.name);
    }
    if (like.code === 22 || like.code === 1014) {
      names.push('QuotaExceededError');
    }
    if (typeof like.message === 'string') {
      messages.push(like.message);
    }
    current = like.inner;
  }

  return { names, message: messages.join(' | ') };
}

export type StorageErrorKind = 'quota' | 'unavailable' | 'blocked' | 'security';

/** 判断是否为本地存储相关异常，并归类 */
export function classifyStorageError(error: unknown): StorageErrorKind | null {
  const { names, message } = collectErrorSignals(error);
  const joinedNames = names.join(' ');
  const text = `${joinedNames} ${message}`;

  if (/QuotaExceeded|NS_ERROR_DOM_QUOTA_REACHED|storage quota/i.test(text)) {
    return 'quota';
  }
  if (/SecurityError|InvalidAccessError/i.test(text)) {
    return 'security';
  }
  if (/BlockedError|blocked/i.test(text) && /Database|IndexedDB|Dexie/i.test(text)) {
    return 'blocked';
  }
  if (
    /DatabaseClosed|InvalidState|VersionError|MissingAPI|UnsupportedError|UnknownError|IndexedDB|Dexie|IDB/i.test(
      text,
    )
  ) {
    return 'unavailable';
  }
  if (names.includes('QuotaExceededError')) {
    return 'quota';
  }
  return null;
}

/** 是否属于本地存储类异常（可被全局兜底逻辑处理） */
export function isStorageError(error: unknown): boolean {
  return classifyStorageError(error) !== null;
}

/** 将任意错误转换为可展示给用户的中文文案；非存储类错误使用 fallback */
export function getUserFacingError(error: unknown, fallback: string): string {
  switch (classifyStorageError(error)) {
    case 'quota':
      return QUOTA_MESSAGE;
    case 'security':
      return SECURITY_MESSAGE;
    case 'blocked':
      return BLOCKED_MESSAGE;
    case 'unavailable':
      return UNAVAILABLE_MESSAGE;
    default:
      return fallback;
  }
}

/** 从任意错误中提取可读的原始错误信息（用于 ErrorBoundary 详情展示） */
export function getErrorDetail(error: unknown): string {
  if (error instanceof Error) {
    return error.message || error.name;
  }
  if (typeof error === 'string') {
    return error;
  }
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

/** 判断是否为懒加载分包加载失败（通常发生在发版后浏览器仍引用旧资源） */
export function isChunkLoadError(error: unknown): boolean {
  const { message, names } = collectErrorSignals(error);
  const text = `${names.join(' ')} ${message}`;
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk \d+ failed|ChunkLoadError/i.test(
    text,
  );
}
