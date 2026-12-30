import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

const deepLinks = [
  { path: '/statistics', heading: '学习统计' },
  { path: '/roadmaps', heading: '学习路线' },
  { path: '/data', heading: '数据管理' },
];

test.describe('SPA 子路由刷新兜底', () => {
  for (const { path, heading } of deepLinks) {
    test(`直接访问并刷新 ${path} 不出现 404`, async ({ page }) => {
      const first = await page.goto(path);
      expect(first?.status()).toBe(200);
      await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`${path}$`));

      const reloaded = await page.reload();
      expect(reloaded?.status()).toBe(200);
      await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
    });
  }

  test('动态子路由 /roadmaps/:roadmapId 刷新后停留在详情页', async ({ page }) => {
    await page.goto('/roadmaps');
    await page.getByRole('link', { name: 'AI 全栈工程师学习路线', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'AI 全栈工程师学习路线', level: 1 }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/roadmaps\/[^/]+$/);

    const detailUrl = page.url();
    const reloaded = await page.reload();
    expect(reloaded?.status()).toBe(200);
    await expect(
      page.getByRole('heading', { name: 'AI 全栈工程师学习路线', level: 1 }),
    ).toBeVisible();
    expect(page.url()).toBe(detailUrl);
  });

  test('构建产物包含各平台 SPA 回退配置', async () => {
    const distDir = resolve(process.cwd(), 'dist');
    const [indexHtml, notFoundHtml, redirects] = await Promise.all([
      readFile(resolve(distDir, 'index.html'), 'utf8'),
      readFile(resolve(distDir, '404.html'), 'utf8'),
      readFile(resolve(distDir, '_redirects'), 'utf8'),
    ]);

    // GitHub Pages 等纯静态平台：404.html 与 index.html 内容一致，刷新子路由仍由 SPA 接管
    expect(notFoundHtml).toBe(indexHtml);
    // Cloudflare Pages / Netlify：注释行以 # 开头；所有路径重写到 index.html 并返回 200
    expect(redirects.trimStart().startsWith('#')).toBe(true);
    expect(redirects).toMatch(/^\/\*\s+\/index\.html\s+200$/m);
  });
});
