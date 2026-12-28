import { describe, expect, it } from 'vitest';
import { normalizeExternalUrl } from '@/utils/url';

describe('normalizeExternalUrl', () => {
  it('keeps valid http(s) links and trims whitespace', () => {
    expect(normalizeExternalUrl('https://react.dev/learn')).toBe('https://react.dev/learn');
    expect(normalizeExternalUrl('  http://example.com  ')).toBe('http://example.com/');
    expect(normalizeExternalUrl('HTTPS://Example.com/Path')).toBe('https://example.com/Path');
  });

  it('adds https protocol when missing and supports protocol-relative links', () => {
    expect(normalizeExternalUrl('example.com')).toBe('https://example.com/');
    expect(normalizeExternalUrl('react.dev/learn')).toBe('https://react.dev/learn');
    expect(normalizeExternalUrl('//cdn.example.com/file.pdf')).toBe(
      'https://cdn.example.com/file.pdf',
    );
  });

  it('rejects empty, whitespace-containing and non-http(s) values', () => {
    expect(normalizeExternalUrl('')).toBeNull();
    expect(normalizeExternalUrl('   ')).toBeNull();
    expect(normalizeExternalUrl('not a url')).toBeNull();
    expect(normalizeExternalUrl('https://')).toBeNull();
    expect(normalizeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeExternalUrl('mailto:test@example.com')).toBeNull();
    expect(normalizeExternalUrl('ftp://example.com/file.zip')).toBeNull();
  });
});
