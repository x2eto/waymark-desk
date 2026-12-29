import { expect, test, type Page } from '@playwright/test';

interface MockS3State {
  latestBody: string | null;
  latestEtag: string | null;
  counter: number;
  puts: { key: string; ifMatch: string | null; body: string }[];
  deletes: string[];
}

async function setupMockS3(page: Page): Promise<MockS3State> {
  const state: MockS3State = {
    latestBody: null,
    latestEtag: null,
    counter: 0,
    puts: [],
    deletes: [],
  };
  const corsHeaders: Record<string, string> = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, PUT, HEAD, DELETE, OPTIONS',
    'access-control-allow-headers':
      'authorization, x-amz-content-sha256, x-amz-date, content-type, if-match',
    'access-control-expose-headers': 'ETag',
  };
  const quoted = (etag: string) => `"${etag}"`;

  await page.route(/^http:\/\/s3\.mock\.local\//, async (route) => {
    const request = route.request();
    const method = request.method();
    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    const url = new URL(request.url());
    const key = decodeURIComponent(url.pathname.replace(/^\/my-bucket\//, ''));

    if (key === 'waymark-desk/.waymark-probe') {
      if (method === 'PUT') {
        await route.fulfill({ status: 200, headers: { ...corsHeaders, ETag: '"probe"' } });
        return;
      }
      if (method === 'DELETE') {
        state.deletes.push(key);
        await route.fulfill({ status: 204, headers: corsHeaders });
        return;
      }
    }

    if (key === 'waymark-desk/latest.json') {
      if (method === 'HEAD') {
        if (!state.latestBody || !state.latestEtag) {
          await route.fulfill({ status: 404, headers: corsHeaders });
          return;
        }
        await route.fulfill({
          status: 200,
          headers: { ...corsHeaders, ETag: quoted(state.latestEtag) },
        });
        return;
      }
      if (method === 'GET') {
        if (!state.latestBody || !state.latestEtag) {
          await route.fulfill({ status: 404, headers: corsHeaders });
          return;
        }
        await route.fulfill({
          status: 200,
          headers: {
            ...corsHeaders,
            'content-type': 'application/json',
            ETag: quoted(state.latestEtag),
          },
          body: state.latestBody,
        });
        return;
      }
      if (method === 'PUT') {
        const ifMatch = request.headers()['if-match'] ?? null;
        if (ifMatch && state.latestEtag && ifMatch !== quoted(state.latestEtag)) {
          await route.fulfill({ status: 412, headers: corsHeaders, body: 'precondition failed' });
          return;
        }
        state.counter += 1;
        state.latestEtag = `etag-${state.counter}`;
        state.latestBody = request.postData() ?? '';
        state.puts.push({ key, ifMatch, body: state.latestBody });
        await route.fulfill({
          status: 200,
          headers: { ...corsHeaders, ETag: quoted(state.latestEtag) },
        });
        return;
      }
    }

    if (key.startsWith('waymark-desk/history/') && method === 'PUT') {
      state.puts.push({
        key,
        ifMatch: request.headers()['if-match'] ?? null,
        body: request.postData() ?? '',
      });
      await route.fulfill({ status: 200, headers: { ...corsHeaders, ETag: '"history"' } });
      return;
    }

    await route.fulfill({ status: 404, headers: corsHeaders });
  });

  return state;
}

async function fillS3Config(page: Page) {
  await page.getByLabel('Endpoint（选填）', { exact: true }).fill('http://s3.mock.local');
  await page.getByLabel('Region', { exact: true }).fill('auto');
  await page.getByLabel('Bucket', { exact: true }).fill('my-bucket');
  await page.getByLabel('对象前缀（Prefix）', { exact: true }).fill('waymark-desk');
  await page.getByLabel('Access Key', { exact: true }).fill('AKIAEXAMPLE');
  await page.getByLabel('Secret Key', { exact: true }).fill('secret-example');
}

test.describe('S3 云同步', () => {
  test('测试连接 → 上传快照 → 清空本地 → 从云端恢复', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    const s3 = await setupMockS3(page);

    await page.goto('/data');
    await expect(page.getByRole('heading', { name: '数据管理', level: 1 })).toBeVisible();
    await expect(page.getByText('S3 云同步')).toBeVisible();

    await fillS3Config(page);
    await page.getByRole('button', { name: '保存配置' }).click();
    await expect(page.getByText('S3 配置已保存', { exact: true })).toBeVisible();

    // 测试连接：PUT + DELETE 探针对象
    await page.getByRole('button', { name: '测试连接' }).click();
    await expect(page.getByText('连接成功：S3 配置与写入权限可用')).toBeVisible();
    expect(s3.deletes).toContain('waymark-desk/.waymark-probe');

    // 首次上传：无 If-Match，写入 latest.json 与 history/
    await page.getByRole('button', { name: '立即上传' }).click();
    await expect(page.getByText(/已上传到 S3/)).toBeVisible();
    const latestPuts = s3.puts.filter((item) => item.key === 'waymark-desk/latest.json');
    expect(latestPuts).toHaveLength(1);
    expect(latestPuts[0].ifMatch).toBeNull();
    const uploaded = JSON.parse(latestPuts[0].body) as {
      schemaVersion: number;
      data: { roadmaps: unknown[] };
    };
    expect(uploaded.schemaVersion).toBe(1);
    expect(uploaded.data.roadmaps.length).toBeGreaterThan(0);
    expect(s3.puts.some((item) => item.key.startsWith('waymark-desk/history/'))).toBe(true);
    await expect(page.getByText(/上次同步：/)).toBeVisible();

    // 清空本地全部数据
    await page.getByRole('button', { name: '清空本地数据' }).click();
    const clearDialog = page.getByRole('dialog', { name: '清空全部本地数据？' });
    await expect(clearDialog).toBeVisible();
    await clearDialog.getByLabel('请输入「清空」以确认').fill('清空');
    await clearDialog.getByRole('button', { name: '确认清空' }).click();
    await expect(page.getByText('本地数据已清空')).toBeVisible();

    // 从云端恢复：校验后二次确认，覆盖本地数据
    await page.getByRole('button', { name: '从云端恢复' }).click();
    const restoreDialog = page.getByRole('alertdialog', { name: '从云端恢复备份' });
    await expect(restoreDialog).toBeVisible();
    await expect(restoreDialog.getByText(/恢复会覆盖当前浏览器中的全部学习数据/)).toBeVisible();
    await restoreDialog.getByRole('button', { name: '覆盖本地并恢复' }).click();
    await expect(page.getByText('已从云端恢复全部数据')).toBeVisible();

    // 恢复后的数据重新出现在仪表盘
    await page.getByRole('link', { name: '学习总览', exact: true }).click();
    await expect(page.getByRole('heading', { name: '学习总览', level: 1 })).toBeVisible();
    await expect(page.getByText('AI 全栈工程师学习路线').first()).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('云端被其他设备更新时提示冲突，可取消或强制覆盖', async ({ page }) => {
    const s3 = await setupMockS3(page);

    await page.goto('/data');
    await fillS3Config(page);
    await page.getByRole('button', { name: '保存配置' }).click();
    await expect(page.getByText('S3 配置已保存', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: '立即上传' }).click();
    await expect(page.getByText(/已上传到 S3/)).toBeVisible();
    expect(s3.puts).toHaveLength(2);

    // 模拟另一台设备写入了更新的云端备份
    s3.latestEtag = 'remote-etag';
    s3.latestBody = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2030-01-01T00:00:00.000Z',
      data: { roadmaps: [], phases: [], tasks: [], notes: [], resources: [], projects: [] },
    });

    await page.getByRole('button', { name: '立即上传' }).click();
    const conflictDialog = page.getByRole('alertdialog', { name: '云端备份已更新，确认覆盖？' });
    await expect(conflictDialog).toBeVisible();
    await expect(conflictDialog.getByText(/云端版本导出时间：/)).toBeVisible();
    await conflictDialog.getByRole('button', { name: '取消' }).click();
    await expect(conflictDialog).toBeHidden();
    expect(s3.puts).toHaveLength(2);

    // 再次上传并强制覆盖：携带 If-Match 防并发
    await page.getByRole('button', { name: '立即上传' }).click();
    await expect(conflictDialog).toBeVisible();
    await conflictDialog.getByRole('button', { name: '用本地覆盖云端' }).click();
    await expect(page.getByText(/已用本地数据覆盖云端备份/)).toBeVisible();
    const latestPuts = s3.puts.filter((item) => item.key === 'waymark-desk/latest.json');
    expect(latestPuts).toHaveLength(2);
    expect(latestPuts[1].ifMatch).toBe('"remote-etag"');
    expect(s3.latestEtag).toBe('etag-2');

    // 配置默认持久化：刷新后回填
    await page.reload();
    await expect(page.getByLabel('Endpoint（选填）', { exact: true })).toHaveValue(
      'http://s3.mock.local',
    );
    await expect(page.getByLabel('Bucket', { exact: true })).toHaveValue('my-bucket');
  });
});
