import { expect, test } from '@playwright/test';

test.describe('异常边界兜底', () => {
  test('浏览器禁用 IndexedDB 时展示本地存储不可用降级页', async ({ page }) => {
    await page.addInitScript(() => {
      const target = window as unknown as Record<string, unknown>;
      try {
        delete target.indexedDB;
      } catch {
        // 忽略删除失败，下面用 defineProperty 覆盖
      }
      if (typeof indexedDB !== 'undefined') {
        try {
          Object.defineProperty(window, 'indexedDB', {
            configurable: true,
            get: () => undefined,
          });
        } catch {
          // 属性不可配置时保持原样
        }
      }
    });

    await page.goto('/');

    await expect(page.getByRole('heading', { name: '本地存储不可用' })).toBeVisible();
    await expect(page.getByText(/不支持或已禁用 IndexedDB 本地存储/)).toBeVisible();
    await expect(page.getByRole('button', { name: '刷新重试' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '学习总览' })).toHaveCount(0);
  });

  test('项目成果上传图片前拦截过大文件与不支持的格式', async ({ page }) => {
    await page.goto('/roadmaps');
    await page.getByRole('link', { name: 'AI 全栈工程师学习路线', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'AI 全栈工程师学习路线', level: 1 }),
    ).toBeVisible();

    // 展开第一个阶段的「目标、笔记、资料与成果」区域
    await page.getByRole('button', { name: '目标、笔记、资料与成果' }).first().click();
    await page.getByRole('button', { name: '添加成果' }).first().click();

    const imageInput = page.getByLabel('选择本地图片').first();

    // 超过 20MB 的图片：前置拦截并给出体积提示，不进入压缩流程
    await imageInput.setInputFiles({
      name: 'huge.png',
      mimeType: 'image/png',
      buffer: Buffer.alloc(21 * 1024 * 1024),
    });
    const tooLargeToast = page.getByText(/图片文件过大（21\.0 MB），请裁剪到 20MB 以内/);
    await expect(tooLargeToast).toBeVisible();
    await expect(page.getByText('压缩中…')).toHaveCount(0);

    // 不支持的格式：直接提示允许的类型
    await imageInput.setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not an image'),
    });
    await expect(page.getByText('仅支持 JPG、PNG、WebP 或 GIF 图片')).toBeVisible();
    await expect(page.getByAltText('成果图片预览')).toHaveCount(0);
  });

  test('懒加载分包失败时展示错误边界而非白屏', async ({ page }) => {
    await page.route('**/assets/StatisticsPage-*.js', (route) =>
      route.fulfill({ status: 500, contentType: 'text/plain', body: 'chunk failed' }),
    );

    await page.goto('/');
    await expect(page.getByText('AI 全栈工程师学习路线').first()).toBeVisible();

    await page.getByRole('link', { name: '学习统计', exact: true }).click();

    // 页面级兜底：主内容区展示错误边界，侧边栏仍可导航
    await expect(page.getByRole('heading', { name: '页面资源加载失败' })).toBeVisible();
    await expect(page.getByRole('button', { name: '刷新页面' })).toBeVisible();
    await expect(page.getByRole('link', { name: '学习路线', exact: true })).toBeVisible();

    // 切换到其它页面后错误边界随路由重置
    await page.getByRole('link', { name: '学习路线', exact: true }).click();
    await expect(page.getByRole('heading', { name: '学习路线', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: '页面资源加载失败' })).toHaveCount(0);
  });

  test('未找到路线时展示空状态引导', async ({ page }) => {
    await page.goto('/roadmaps/not-exist-id');
    await expect(page.getByText('未找到该学习路线')).toBeVisible();
    await page.getByRole('link', { name: '返回路线列表' }).click();
    await expect(page.getByRole('heading', { name: '学习路线', level: 1 })).toBeVisible();
  });
});
