import { describe, expect, it } from 'vitest';
import {
  MAX_PROJECT_IMAGE_DATA_URL_LENGTH,
  computeScaledDimensions,
  estimateDataUrlBytes,
  isProjectImageValue,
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
});
