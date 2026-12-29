import { describe, expect, it } from 'vitest';
import {
  classifyStorageError,
  getErrorDetail,
  getUserFacingError,
  isChunkLoadError,
  isStorageError,
} from './errors';

describe('errors utils', () => {
  it('识别配额不足错误（DOMException）', () => {
    const quota = new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    expect(classifyStorageError(quota)).toBe('quota');
    expect(getUserFacingError(quota, '保存失败')).toContain('存储空间不足');
  });

  it('识别 Dexie 包装后的配额错误（inner）', () => {
    const wrapped = {
      name: 'Error',
      message: 'Failed',
      inner: new DOMException('QuotaExceededError: quota', 'QuotaExceededError'),
    };
    expect(classifyStorageError(wrapped)).toBe('quota');
  });

  it('识别隐私模式 / 安全限制错误', () => {
    const security = new DOMException('The operation is insecure.', 'SecurityError');
    expect(classifyStorageError(security)).toBe('security');
    expect(getUserFacingError(security, '保存失败')).toContain('隐私模式');
  });

  it('识别数据库不可用错误', () => {
    expect(
      classifyStorageError(new Error('DatabaseClosedError: Database has been closed')),
    ).toBe('unavailable');
    expect(getUserFacingError(new Error('InvalidStateError'), '保存失败')).toContain(
      '本地数据库暂时不可用',
    );
  });

  it('识别数据库被占用错误', () => {
    const blocked = { name: 'BlockedError', message: 'IndexedDB Database is blocked' };
    expect(classifyStorageError(blocked)).toBe('blocked');
    expect(getUserFacingError(blocked, '保存失败')).toContain('被其它标签页占用');
  });

  it('普通错误回退到调用方文案', () => {
    const error = new Error('unexpected');
    expect(classifyStorageError(error)).toBeNull();
    expect(isStorageError(error)).toBe(false);
    expect(getUserFacingError(error, '保存任务失败，请重试')).toBe('保存任务失败，请重试');
    expect(getUserFacingError('oops', '兜底')).toBe('兜底');
    expect(getUserFacingError(null, '兜底')).toBe('兜底');
  });

  it('提取错误详情用于展示', () => {
    expect(getErrorDetail(new Error('渲染失败'))).toBe('渲染失败');
    expect(getErrorDetail('字符串错误')).toBe('字符串错误');
    expect(getErrorDetail({ code: 500 })).toBe('{"code":500}');
  });

  it('识别懒加载分包失败', () => {
    expect(
      isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: /assets/x.js')),
    ).toBe(true);
    expect(isChunkLoadError(new Error('Loading chunk 12 failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('普通错误'))).toBe(false);
  });
});
