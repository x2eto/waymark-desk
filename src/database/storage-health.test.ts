import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkStorageHealth, isIndexedDBSupported } from '@/database/storage-health';

describe('storage health', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('在 IndexedDB 可用时通过探测', async () => {
    expect(isIndexedDBSupported()).toBe(true);
    await expect(checkStorageHealth()).resolves.toEqual({ available: true });
  });

  it('浏览器不提供 IndexedDB 时返回降级信息', async () => {
    vi.stubGlobal('indexedDB', undefined);
    expect(isIndexedDBSupported()).toBe(false);
    const health = await checkStorageHealth();
    expect(health.available).toBe(false);
    if (!health.available) {
      expect(health.reason).toBe('unsupported');
      expect(health.message).toContain('IndexedDB');
    }
  });
});
