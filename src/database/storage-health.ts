import { db } from '@/database/db';
import { getUserFacingError } from '@/utils/errors';

export interface StorageHealthOk {
  available: true;
}

export interface StorageHealthFailure {
  available: false;
  reason: 'unsupported' | 'timeout' | 'error';
  message: string;
}

export type StorageHealth = StorageHealthOk | StorageHealthFailure;

const OPEN_TIMEOUT_MS = 5000;

/** 同步检测当前环境是否暴露 IndexedDB API（某些隐私模式 / 嵌入式 WebView 会直接禁用） */
export function isIndexedDBSupported(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

/**
 * 启动时探测本地数据库是否可用：尝试打开数据库并执行一次只读查询。
 * 失败（浏览器不支持 / 被禁用 / 打开超时）时返回可展示的降级信息，由调用方渲染兜底页。
 */
export async function checkStorageHealth(): Promise<StorageHealth> {
  if (!isIndexedDBSupported()) {
    return {
      available: false,
      reason: 'unsupported',
      message:
        '当前浏览器不支持或已禁用 IndexedDB 本地存储。请更换为最新版 Chrome / Edge / Safari / Firefox，或关闭无痕（隐私）模式后重试。',
    };
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => resolve('timeout'), OPEN_TIMEOUT_MS);
    });
    const probe = (async () => {
      await db.open();
      await db.roadmaps.count();
      return 'ok' as const;
    })();
    const result = await Promise.race([probe, timeout]);
    if (result === 'timeout') {
      return {
        available: false,
        reason: 'timeout',
        message: '本地数据库打开超时，可能被其它标签页占用。请关闭其它打开本应用的标签页后刷新重试。',
      };
    }
    return { available: true };
  } catch (error) {
    console.error('Storage health check failed', error);
    return {
      available: false,
      reason: 'error',
      message: getUserFacingError(
        error,
        '无法打开本地数据库。请检查浏览器是否处于无痕模式或禁用了站点数据，然后刷新重试。',
      ),
    };
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}
