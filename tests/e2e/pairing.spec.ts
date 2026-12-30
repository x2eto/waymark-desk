import { expect, test, type Page } from '@playwright/test';

interface StoredObject {
  body: string;
  etag: string;
}

interface MockS3Store {
  objects: Map<string, StoredObject>;
  puts: { key: string; ifMatch: string | null; body: string }[];
  etagCounter: number;
}

function createStore(): MockS3Store {
  return { objects: new Map(), puts: [], etagCounter: 0 };
}

/** 共享同一个内存 Mock S3（PC 与手机两个浏览器上下文都指向它） */
async function attachMockS3(page: Page, store: MockS3Store): Promise<void> {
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
    if (!url.pathname.startsWith('/my-bucket/')) {
      await route.fulfill({ status: 404, headers: corsHeaders });
      return;
    }
    const key = decodeURIComponent(url.pathname.slice('/my-bucket/'.length));

    if (key === 'waymark-desk/.waymark-probe') {
      if (method === 'PUT') {
        await route.fulfill({ status: 200, headers: { ...corsHeaders, ETag: '"probe"' } });
        return;
      }
      if (method === 'DELETE') {
        await route.fulfill({ status: 204, headers: corsHeaders });
        return;
      }
    }

    if (method === 'PUT' && (key.endsWith('/latest.json') || key.includes('/history/'))) {
      store.etagCounter += 1;
      const etag = `etag-${store.etagCounter}`;
      const body = request.postData() ?? '';
      store.objects.set(key, { body, etag });
      store.puts.push({ key, ifMatch: request.headers()['if-match'] ?? null, body });
      await route.fulfill({ status: 200, headers: { ...corsHeaders, ETag: quoted(etag) } });
      return;
    }

    if (method === 'HEAD' || method === 'GET') {
      const object = store.objects.get(key);
      if (!object) {
        await route.fulfill({ status: 404, headers: corsHeaders });
        return;
      }
      if (method === 'HEAD') {
        await route.fulfill({
          status: 200,
          headers: { ...corsHeaders, ETag: quoted(object.etag) },
        });
        return;
      }
      await route.fulfill({
        status: 200,
        headers: {
          ...corsHeaders,
          'content-type': 'application/json',
          ETag: quoted(object.etag),
        },
        body: object.body,
      });
      return;
    }

    await route.fulfill({ status: 404, headers: corsHeaders });
  });
}

async function fillS3Config(page: Page): Promise<void> {
  await page.getByLabel('Endpoint（选填）', { exact: true }).fill('http://s3.mock.local');
  await page.getByLabel('Region', { exact: true }).fill('auto');
  await page.getByLabel('Bucket', { exact: true }).fill('my-bucket');
  await page.getByLabel('对象前缀（Prefix）', { exact: true }).fill('waymark-desk');
  await page.getByLabel('Access Key', { exact: true }).fill('AKIAEXAMPLE');
  await page.getByLabel('Secret Key', { exact: true }).fill('secret-example');
}

/** 在电脑端创建一条带阶段与任务的路线，作为跨端同步的标记数据 */
async function createPcRoadmap(page: Page): Promise<void> {
  await page.goto('/roadmaps');
  await page.getByRole('button', { name: '新建路线' }).click();
  const roadmapDialog = page.getByRole('dialog', { name: '新建学习路线' });
  await expect(roadmapDialog).toBeVisible();
  await roadmapDialog.getByLabel('路线名称').fill('PC 配对路线');
  await roadmapDialog.getByRole('button', { name: '创建路线' }).click();
  await expect(page.getByText('路线已创建')).toBeVisible();
  await page.getByRole('link', { name: 'PC 配对路线', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'PC 配对路线', level: 1 })).toBeVisible();

  await page.getByRole('button', { name: '添加阶段', exact: true }).click();
  const phaseDialog = page.getByRole('dialog', { name: '添加学习阶段' });
  await expect(phaseDialog).toBeVisible();
  await phaseDialog.getByLabel('阶段名称').fill('配对阶段');
  await phaseDialog.getByRole('button', { name: '添加阶段' }).click();
  await expect(page.getByText('阶段已创建')).toBeVisible();
  await expect(page.getByRole('heading', { name: '配对阶段' })).toBeVisible();

  const quickAdd = page.getByLabel('为「配对阶段」快速添加任务');
  await quickAdd.fill('手机端打卡任务');
  await quickAdd.press('Enter');
  await expect(
    page.getByRole('button', { name: '标记「手机端打卡任务」为已完成', exact: true }),
  ).toBeVisible();
}

test.describe('手机配对与单写端快照', () => {
  test('配对二维码 → 手机免配恢复并打卡 → 手机快照回传电脑端（覆盖前自动历史备份）', async ({
    page,
    browser,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    const store = createStore();
    await attachMockS3(page, store);

    // 1. 电脑端创建标记路线，配置 S3 并上传
    await createPcRoadmap(page);
    await page.goto('/data');
    await fillS3Config(page);
    await page.getByRole('button', { name: '保存配置' }).click();
    await expect(page.getByText('S3 配置已保存', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '立即上传' }).click();
    await expect(page.getByText(/已上传到 S3/)).toBeVisible();
    expect(store.puts.some((item) => item.key === 'waymark-desk/latest.json')).toBe(true);

    // 2. 电脑端生成配对二维码（token 放在 # hash 中）
    await page.getByLabel('配对码（6 位数字）').fill('246810');
    await page.getByRole('button', { name: '生成配对二维码' }).click();
    await expect(page.getByRole('img', { name: '配对二维码' })).toBeVisible();
    const pairingLink = await page.getByLabel('配对链接').inputValue();
    expect(pairingLink).toMatch(/\/pair#p=wmp1\./);

    // 3. 全新的手机浏览器上下文（独立 localStorage / IndexedDB），扫码直达配对页
    const baseURL = new URL(page.url()).origin;
    const phoneContext = await browser.newContext({
      baseURL,
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const phonePage = await phoneContext.newPage();
    const phoneErrors: string[] = [];
    phonePage.on('pageerror', (error) => phoneErrors.push(error.message));
    await attachMockS3(phonePage, store);

    await phonePage.goto(pairingLink);
    await expect(phonePage.getByRole('heading', { name: '手机配对', level: 1 })).toBeVisible();
    // 未配对成功前 hash 保留在地址栏，允许刷新后重试
    expect(new URL(phonePage.url()).hash).toContain('#p=wmp1.');

    await phonePage.getByLabel('配对码（6 位数字）').fill('246810');
    await phonePage.getByRole('button', { name: '解锁并连接' }).click();
    await expect(phonePage.getByText('配对成功，已连接电脑端备份')).toBeVisible();
    await expect(phonePage.getByText(/电脑端备份导出时间：/)).toBeVisible();
    // 配对成功后清除地址栏中的 token
    expect(new URL(phonePage.url()).hash).toBe('');

    // 4. 手机端确认恢复：覆盖前先把本机现有数据写入 mobile/history/pre-restore-*.json
    await phonePage.getByRole('button', { name: '恢复电脑端备份' }).click();
    const restoreDialog = phonePage.getByRole('alertdialog', { name: '从电脑端恢复备份' });
    await expect(restoreDialog).toBeVisible();
    await restoreDialog.getByRole('button', { name: '覆盖本机并恢复' }).click();
    await expect(phonePage.getByText(/已恢复电脑端备份（/)).toBeVisible();
    expect(
      store.puts.some((item) => item.key.startsWith('waymark-desk/mobile/history/pre-restore-')),
    ).toBe(true);

    // 5. 手机端已具备电脑端数据：能看到「PC 配对路线」并打卡
    await phonePage.goto('/roadmaps');
    const phoneRoadmapLink = phonePage.getByRole('link', { name: 'PC 配对路线', exact: true });
    await expect(phoneRoadmapLink).toBeVisible();
    await phoneRoadmapLink.click();
    await phonePage
      .getByRole('button', { name: '标记「手机端打卡任务」为已完成', exact: true })
      .click();
    await expect(
      phonePage.getByRole('button', { name: '取消完成「手机端打卡任务」', exact: true }),
    ).toBeVisible();

    // 6. 手机端上传：写入 mobile/latest.json，不覆盖电脑端 latest.json
    await phonePage.goto('/data');
    await expect(phonePage.getByText('手机端（已配对 · 单写端）').first()).toBeVisible();
    await phonePage.getByRole('button', { name: '立即上传' }).click();
    await expect(phonePage.getByText(/已上传到 S3/)).toBeVisible();

    const mobilePut = store.puts.filter((item) => item.key === 'waymark-desk/mobile/latest.json').at(-1);
    expect(mobilePut).toBeDefined();
    const mobilePayload = JSON.parse(mobilePut?.body ?? '{}') as {
      data: { tasks: { title: string; status: string }[] };
    };
    expect(mobilePayload.data.tasks.find((task) => task.title === '手机端打卡任务')?.status).toBe(
      'done',
    );
    const primaryPut = JSON.parse(
      store.puts.filter((item) => item.key === 'waymark-desk/latest.json').at(-1)?.body ?? '{}',
    ) as { data: { tasks: { title: string; status: string }[] } };
    expect(primaryPut.data.tasks.find((task) => task.title === '手机端打卡任务')?.status).toBe(
      'todo',
    );

    // 7. 电脑端检查并采用手机端快照：采用前自动把电脑端现有数据写入 history/pre-restore-*.json
    await page.goto('/data');
    await page.getByRole('button', { name: '检查手机端快照' }).click();
    await expect(page.getByText(/手机端快照导出时间：/)).toBeVisible();
    await page.getByRole('button', { name: '用手机快照替换本机' }).click();
    const adoptDialog = page.getByRole('alertdialog', { name: '用手机快照替换本机数据' });
    await expect(adoptDialog).toBeVisible();
    await expect(adoptDialog.getByText(/替换前会自动/)).toBeVisible();
    await adoptDialog.getByRole('button', { name: '覆盖本地并恢复' }).click();
    await expect(page.getByText(/已用手机端快照替换本机数据/).first()).toBeVisible();
    expect(
      store.puts.some((item) => item.key.startsWith('waymark-desk/history/pre-restore-')),
    ).toBe(true);

    // 8. 电脑端已拿到手机端的打卡结果
    await page.goto('/roadmaps');
    await page.getByRole('link', { name: 'PC 配对路线', exact: true }).click();
    await expect(
      page.getByRole('button', { name: '取消完成「手机端打卡任务」', exact: true }),
    ).toBeVisible();

    // 9. 采用手机快照后电脑端上传不会误报冲突；手机端再次“恢复 → 上传”同样不误报冲突
    await page.goto('/data');
    await page.getByRole('button', { name: '立即上传' }).click();
    await expect(page.getByText(/已上传到 S3/).first()).toBeVisible();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);

    await phonePage.goto('/data');
    await phonePage.getByRole('button', { name: '从云端恢复' }).click();
    const secondRestore = phonePage.getByRole('alertdialog', { name: '从云端恢复备份' });
    await expect(secondRestore).toBeVisible();
    await secondRestore.getByRole('button', { name: '覆盖本地并恢复' }).click();
    await expect(phonePage.getByText('已从云端恢复全部数据')).toBeVisible();
    await phonePage.getByRole('button', { name: '立即上传' }).click();
    await expect(phonePage.getByText(/已上传到 S3/).last()).toBeVisible();
    await expect(phonePage.getByRole('alertdialog')).toHaveCount(0);

    expect(pageErrors).toEqual([]);
    expect(phoneErrors).toEqual([]);
    await phoneContext.close();
  });

  test('无效配对链接与错误配对码有明确提示；未上传备份时提示先上传', async ({ page }) => {
    const store = createStore();
    await attachMockS3(page, store);

    // 无 hash 的 /pair：提示无效并引导回数据管理
    await page.goto('/pair');
    await expect(page.getByRole('heading', { name: '手机配对', level: 1 })).toBeVisible();
    await expect(page.getByText('配对链接无效')).toBeVisible();

    // 电脑端未保存也可生成配对码（仅校验表单值）
    await page.goto('/data');
    await fillS3Config(page);
    await page.getByLabel('配对码（6 位数字）').fill('135790');
    await page.getByRole('button', { name: '生成配对二维码' }).click();
    const pairingLink = await page.getByLabel('配对链接').inputValue();
    expect(pairingLink).toContain('/pair#p=');

    await page.goto(pairingLink);
    await page.getByLabel('配对码（6 位数字）').fill('000000');
    await page.getByRole('button', { name: '解锁并连接' }).click();
    await expect(page.getByRole('alert')).toContainText('配对码不正确');

    await page.getByLabel('配对码（6 位数字）').fill('135790');
    await page.getByRole('button', { name: '解锁并连接' }).click();
    await expect(page.getByText('配对成功，已连接电脑端备份')).toBeVisible();
    await expect(page.getByText(/配对已成功，但电脑端还没有上传过备份/)).toBeVisible();
  });
});
