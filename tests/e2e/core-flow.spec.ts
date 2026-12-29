import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.describe('Waymark Desk 核心主流程', () => {
  test('Seed 展示 → 新建路线/阶段/任务 → 打卡进度更新 → 刷新持久化 → 导出/清空/导入', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    // 1. 首次打开：Seed 示例数据自动注入，仪表盘展示路线与指标
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '学习总览', level: 1 })).toBeVisible();
    await expect(page.getByText('AI 全栈工程师学习路线').first()).toBeVisible();
    await expect(page.getByText('总体完成率')).toBeVisible();
    await expect(page.getByRole('heading', { name: '活跃路线' })).toBeVisible();

    // 2. 路线列表展示示例路线
    await page.getByRole('link', { name: '学习路线', exact: true }).click();
    await expect(page.getByRole('heading', { name: '学习路线', level: 1 })).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'AI 全栈工程师学习路线', exact: true }),
    ).toBeVisible();

    // 3. 新建路线
    await page.getByRole('button', { name: '新建路线' }).click();
    const roadmapDialog = page.getByRole('dialog', { name: '新建学习路线' });
    await expect(roadmapDialog).toBeVisible();
    await roadmapDialog.getByLabel('路线名称').fill('E2E 测试路线');
    await roadmapDialog.getByLabel('路线简介').fill('端到端测试创建的学习路线');
    await roadmapDialog.getByRole('button', { name: '创建路线' }).click();
    await expect(page.getByText('路线已创建')).toBeVisible();
    await expect(roadmapDialog).toBeHidden();
    const newRoadmapLink = page.getByRole('link', { name: 'E2E 测试路线', exact: true });
    await expect(newRoadmapLink).toBeVisible();

    // 4. 进入详情，新建阶段
    await newRoadmapLink.click();
    await expect(page.getByRole('heading', { name: 'E2E 测试路线', level: 1 })).toBeVisible();
    await expect(page.getByText('还没有学习阶段')).toBeVisible();

    await page.getByRole('button', { name: '添加阶段', exact: true }).click();
    const phaseDialog = page.getByRole('dialog', { name: '添加学习阶段' });
    await expect(phaseDialog).toBeVisible();
    await phaseDialog.getByLabel('阶段名称').fill('阶段一：E2E 基础');
    await phaseDialog.getByRole('button', { name: '添加阶段' }).click();
    await expect(page.getByText('阶段已创建')).toBeVisible();
    await expect(phaseDialog).toBeHidden();
    await expect(page.getByRole('heading', { name: '阶段一：E2E 基础' })).toBeVisible();

    // 5. 阶段内快速添加两个任务
    const quickAdd = page.getByLabel('为「阶段一：E2E 基础」快速添加任务');
    await quickAdd.fill('完成 E2E 第一课');
    await quickAdd.press('Enter');
    await expect(
      page.getByRole('button', { name: '完成 E2E 第一课', exact: true }),
    ).toBeVisible();

    await quickAdd.fill('待办第二课');
    await quickAdd.press('Enter');
    await expect(page.getByRole('button', { name: '待办第二课', exact: true })).toBeVisible();
    await expect(page.getByText('已完成 0 / 2', { exact: true })).toBeVisible();

    // 6. 打卡完成任务：阶段与路线进度更新为 50%
    await page
      .getByRole('button', { name: '标记「完成 E2E 第一课」为已完成', exact: true })
      .click();
    await expect(page.getByText('已完成 1 / 2', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', { name: '取消完成「完成 E2E 第一课」', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('combobox', { name: '切换「完成 E2E 第一课」的状态' }),
    ).toContainText('已完成');
    const progressValues = await page
      .getByRole('progressbar')
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-valuenow')));
    expect(progressValues).toContain('50');

    // 7. 刷新页面：数据与完成状态持久化
    await page.reload();
    await expect(page.getByRole('heading', { name: 'E2E 测试路线', level: 1 })).toBeVisible();
    await expect(page.getByText('已完成 1 / 2', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', { name: '取消完成「完成 E2E 第一课」', exact: true }),
    ).toBeVisible();

    // 8. 数据管理：导出 JSON 备份
    await page.getByRole('link', { name: '数据管理', exact: true }).click();
    await expect(page.getByRole('heading', { name: '数据管理', level: 1 })).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '导出 JSON 备份' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^waymark-desk-backup-\d{8}\.json$/);
    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const exported = await readFile(downloadPath as string, 'utf8');
    const backup = JSON.parse(exported) as {
      schemaVersion: number;
      data: {
        roadmaps: Array<{ title: string }>;
        phases: Array<{ title: string }>;
        tasks: Array<{ title: string; status: string }>;
      };
    };
    expect(typeof backup.schemaVersion).toBe('number');
    expect(backup.data.roadmaps.map((item) => item.title)).toContain('E2E 测试路线');
    expect(backup.data.roadmaps.map((item) => item.title)).toContain('AI 全栈工程师学习路线');
    expect(backup.data.tasks).toEqual(
      expect.arrayContaining([expect.objectContaining({ title: '完成 E2E 第一课', status: 'done' })]),
    );
    await expect(page.getByText(/备份已导出：waymark-desk-backup-\d{8}\.json/)).toBeVisible();

    // 9. 清空全部本地数据
    await page.getByRole('button', { name: '清空本地数据' }).click();
    const clearDialog = page.getByRole('dialog', { name: '清空全部本地数据？' });
    await expect(clearDialog).toBeVisible();
    await expect(clearDialog.getByRole('button', { name: '确认清空' })).toBeDisabled();
    await clearDialog.getByLabel(/请输入「清空」以确认/).fill('清空');
    await clearDialog.getByRole('button', { name: '确认清空' }).click();
    await expect(page.getByText('本地数据已清空')).toBeVisible();
    await expect(clearDialog).toBeHidden();

    await page.getByRole('link', { name: '学习路线', exact: true }).click();
    await expect(page.getByText('还没有学习路线')).toBeVisible();

    // 10. 导入刚才导出的全量备份：二次确认后覆盖恢复
    await page.getByRole('link', { name: '数据管理', exact: true }).click();
    await page.getByRole('button', { name: '导入 JSON 数据' }).click();
    const importDialog = page.getByRole('dialog', { name: '导入数据' });
    await expect(importDialog).toBeVisible();
    await importDialog.getByLabel('导入 JSON 内容').fill(exported);
    await importDialog.getByRole('button', { name: '校验并导入' }).click();

    const confirmDialog = page.getByRole('dialog', { name: '确认覆盖现有数据？' });
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: '覆盖现有数据并导入' }).click();
    await expect(page.getByText(/已从备份恢复 \d+ 条路线、\d+ 个任务/)).toBeVisible();
    await expect(confirmDialog).toBeHidden();

    // 11. 验证恢复结果（路线、阶段、任务及完成状态）
    await page.getByRole('link', { name: '学习路线', exact: true }).click();
    await expect(
      page.getByRole('link', { name: 'AI 全栈工程师学习路线', exact: true }),
    ).toBeVisible();
    await page.getByRole('link', { name: 'E2E 测试路线', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'E2E 测试路线', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: '阶段一：E2E 基础' })).toBeVisible();
    await expect(page.getByText('已完成 1 / 2', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', { name: '取消完成「完成 E2E 第一课」', exact: true }),
    ).toBeVisible();

    // 12. 再次刷新确认恢复后的数据持久化
    await page.reload();
    await expect(page.getByText('已完成 1 / 2', { exact: true })).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('仪表盘可直接对近期任务打卡', async ({ page }) => {
    await page.goto('/');
    const completeButton = page.getByRole('button', {
      name: /标记「[^」]+」为已完成/,
    });
    await expect(completeButton.first()).toBeVisible();
    const label = await completeButton.first().getAttribute('aria-label');
    await completeButton.first().click();
    await expect(page.getByText(/已完成「.+」，进度已更新/)).toBeVisible();
    if (label) {
      // 打卡后任务从「近期任务」列表移除
      await expect(page.getByRole('button', { name: label })).toHaveCount(0);
    }
  });
});
