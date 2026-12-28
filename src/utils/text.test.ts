import { describe, expect, it } from 'vitest';
import { markdownExcerpt } from '@/utils/text';

describe('markdownExcerpt', () => {
  it('strips common markdown syntax into a single-line excerpt', () => {
    expect(
      markdownExcerpt('# 标题\n\n- **重点** 内容\n\n`code` [链接](https://example.com)'),
    ).toBe('标题 重点 内容 code 链接');
  });

  it('removes fenced code blocks and images', () => {
    expect(
      markdownExcerpt('说明\n```ts\nconst a = 1;\n```\n![图片](https://example.com/a.png)结束'),
    ).toBe('说明 结束');
  });

  it('keeps short text unchanged and truncates long text with ellipsis', () => {
    expect(markdownExcerpt('短文本', 10)).toBe('短文本');
    expect(markdownExcerpt('abcdefghij', 5)).toBe('abcde…');
    expect(markdownExcerpt('', 10)).toBe('');
  });
});
