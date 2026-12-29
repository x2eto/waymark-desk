import { describe, expect, it } from 'vitest';
import {
  MAX_PROJECT_IMAGE_DATA_URL_LENGTH,
  MAX_SOURCE_IMAGE_BYTES,
  computeScaledDimensions,
  estimateDataUrlBytes,
  formatFileSize,
  isProjectImageValue,
  validateImageFile,
} from '@/utils/image';

describe('image utils', () => {
  it('scales dimensions down to the max edge without upscaling', () => {
    expect(computeScaledDimensions(1600, 1200, 800)).toEqual({ width: 800, height: 600 });
    expect(computeScaledDimensions(1000, 3000, 800)).toEqual({ width: 267, height: 800 });
    expect(computeScaledDimensions(400, 300, 800)).toEqual({ width: 400, height: 300 });
    expect(computeScaledDimensions(0, 100)).toEqual({ width: 0, height: 0 });
  });

  it('estimates decoded bytes from base64 data URLs', () => {
    expect(estimateDataUrlBytes('data:image/png;base64,AAAA')).toBe(3);
    expect(estimateDataUrlBytes('data:image/png;base64,AA==')).toBe(1);
    expect(estimateDataUrlBytes('data:image/png;base64,')).toBe(0);
    expect(estimateDataUrlBytes('not-a-data-url')).toBe(0);
  });

  it('accepts http(s) and bounded data:image values, rejects others', () => {
    expect(isProjectImageValue('https://example.com/cover.png')).toBe(true);
    expect(isProjectImageValue('//cdn.example.com/cover.png')).toBe(true);
    expect(isProjectImageValue('data:image/webp;base64,AAAA')).toBe(true);
    expect(isProjectImageValue('')).toBe(false);
    expect(isProjectImageValue('javascript:alert(1)')).toBe(false);
    expect(isProjectImageValue('not an image')).toBe(false);
    expect(
      isProjectImageValue(
        `data:image/png;base64,${'A'.repeat(MAX_PROJECT_IMAGE_DATA_URL_LENGTH)}`,
      ),
    ).toBe(false);
  });

  it('formats file sizes for user facing hints', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(200 * 1024)).toBe('200 KB');
    expect(formatFileSize(2.5 * 1024 * 1024)).toBe('2.5 MB');
  });

  it('validates image files before compression and blocks oversized uploads', () => {
    expect(validateImageFile({ type: 'image/png', size: 1024 })).toBeNull();
    expect(validateImageFile({ type: 'image/gif', size: MAX_SOURCE_IMAGE_BYTES })).toBeNull();
    expect(validateImageFile({ type: 'application/pdf', size: 1024 })).toContain('仅支持 JPG');
    expect(validateImageFile({ type: 'image/png', size: 0 })).toContain('文件为空');
    const tooLarge = validateImageFile({
      type: 'image/jpeg',
      size: MAX_SOURCE_IMAGE_BYTES + 1024 * 1024,
    });
    expect(tooLarge).toContain('图片文件过大');
    expect(tooLarge).toContain('21.0 MB');
    expect(tooLarge).toContain('20MB');
  });
});
