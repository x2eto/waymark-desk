import { expect, test } from '@playwright/test';

test.describe('移动端冒烟', () => {
  test('移动端导航、快速添加任务与任务抽屉可用', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '学习总览', level: 1 })).toBeVisible();

    // 折叠的侧边栏不可见，通过抽屉导航进入路线列表
    await page.getByRole('button', { name: '打开导航菜单' }).click();
    const navDialog = page.getByRole('dialog', { name: 'Waymark Desk' });
    await expect(navDialog).toBeVisible();
    await navDialog.getByRole('link', { name: '学习路线', exact: true }).click();
    await expect(navDialog).toBeHidden();

    await expect(page.getByRole('heading', { name: '学习路线', level: 1 })).toBeVisible();
    await page.getByRole('link', { name: 'AI 全栈工程师学习路线', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'AI 全栈工程师学习路线', level: 1 }),
    ).toBeVisible();

    // 阶段内快速添加任务
    const quickAdd = page.getByLabel('为「阶段一：Web 工程基础与 TypeScript 进阶」快速添加任务');
    await quickAdd.scrollIntoViewIfNeeded();
    await quickAdd.fill('移动端快速添加任务');
    await quickAdd.press('Enter');
    const taskButton = page.getByRole('button', { name: '移动端快速添加任务', exact: true });
    await expect(taskButton).toBeVisible();

    // 打开全局任务抽屉（移动端全宽/可滚动）
    await taskButton.click();
    const taskSheet = page.getByRole('dialog', { name: '任务详情' });
    await expect(taskSheet).toBeVisible();
    await expect(taskSheet.getByLabel('任务标题')).toHaveValue('移动端快速添加任务');
    await expect(taskSheet.getByRole('button', { name: '保存修改' })).toBeVisible();

    // Esc 关闭抽屉
    await page.keyboard.press('Escape');
    await expect(taskSheet).toBeHidden();
  });
});
