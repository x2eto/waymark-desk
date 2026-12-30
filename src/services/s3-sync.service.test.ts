import { describe, expect, it } from 'vitest';
import {
  S3SyncError,
  buildHistoryKey,
  buildLatestKey,
  buildObjectUrl,
  buildPreRestoreBackupKey,
  checkUploadConflict,
  describeS3Error,
  downloadLatestBackup,
  headLatestBackup,
  normalizeEtag,
  normalizeS3Config,
  testS3Connection,
  uploadLatestBackup,
  uploadPreRestoreBackup,
  validateS3Config,
  type S3SyncConfig,
  type S3SyncState,
} from '@/services/s3-sync.service';
import { buildBackupPayload, serializeBackup } from '@/services/import-export.service';

const CONFIG: S3SyncConfig = {
  endpoint: 'https://s3.example.com/',
  region: 'auto',
  bucket: 'my-bucket',
  prefix: 'waymark-desk',
  accessKey: 'AKIAEXAMPLE',
  secretKey: 'secret-example',
};

const PAYLOAD = buildBackupPayload(
  { roadmaps: [], phases: [], tasks: [], notes: [], resources: [], projects: [] },
  '2026-12-29T03:00:00.000Z',
);

interface CapturedRequest {
  method: string;
  url: string;
  headers: Headers;
  body: string | null;
}

function capture() {
  const requests: CapturedRequest[] = [];
  return { requests };
}

async function record(request: Request): Promise<CapturedRequest> {
  return {
    method: request.method,
    url: request.url,
    headers: request.headers,
    body: request.method === 'GET' || request.method === 'HEAD' ? null : await request.text(),
  };
}

function makeFetch(
  requests: CapturedRequest[],
  handler: (request: Request, captured: CapturedRequest) => Response | Promise<Response>,
) {
  return async (request: Request): Promise<Response> => {
    const captured = await record(request);
    requests.push(captured);
    return handler(request, captured);
  };
}

function expectSyncError(error: unknown, code: S3SyncError['code']): S3SyncError {
  expect(error).toBeInstanceOf(S3SyncError);
  const syncError = error as S3SyncError;
  expect(syncError.code).toBe(code);
  return syncError;
}

async function rejectError(promise: Promise<unknown>): Promise<unknown> {
  let resolved = false;
  try {
    await promise;
    resolved = true;
  } catch (error) {
    return error;
  }
  if (resolved) {
    throw new Error('期望 Promise 被拒绝，但它成功返回了');
  }
  return undefined;
}

describe('s3-sync 配置与 URL', () => {
  it('normalizeS3Config 去空白、默认前缀并去掉前缀首尾斜杠', () => {
    expect(
      normalizeS3Config({
        endpoint: ' https://s3.example.com/// ',
        region: ' auto ',
        bucket: ' my-bucket ',
        prefix: ' /custom/prefix/ ',
        accessKey: ' AK ',
        secretKey: ' SK ',
      }),
    ).toEqual({
      endpoint: 'https://s3.example.com',
      region: 'auto',
      bucket: 'my-bucket',
      prefix: 'custom/prefix',
      accessKey: 'AK',
      secretKey: 'SK',
    });

    expect(normalizeS3Config({ ...CONFIG, prefix: '  ' }).prefix).toBe('waymark-desk');
  });

  it('validateS3Config 校验必填项、Endpoint 格式与 Bucket 斜杠', () => {
    expect(validateS3Config(CONFIG)).toEqual([]);
    const errors = validateS3Config({
      endpoint: 'ftp://s3.example.com',
      region: '',
      bucket: 'bad/bucket',
      prefix: '',
      accessKey: '',
      secretKey: '',
    });
    expect(errors).toEqual(
      expect.arrayContaining([
        'Bucket 名称不能包含斜杠',
        '请填写 Region（Cloudflare R2 填 auto）',
        '请填写 Access Key',
        '请填写 Secret Key',
        'Endpoint 需以 http:// 或 https:// 开头',
      ]),
    );
    expect(validateS3Config({ ...CONFIG, endpoint: 'not a url' })).toContain(
      'Endpoint 格式不正确，应形如 https://s3.example.com',
    );
  });

  it('buildObjectUrl：自定义 Endpoint 走 path-style，AWS 留空走 virtual-hosted', () => {
    expect(buildObjectUrl(CONFIG, 'waymark-desk/latest.json')).toBe(
      'https://s3.example.com/my-bucket/waymark-desk/latest.json',
    );
    expect(buildObjectUrl({ ...CONFIG, endpoint: '' }, 'waymark-desk/latest.json')).toBe(
      'https://my-bucket.s3.auto.amazonaws.com/waymark-desk/latest.json',
    );
  });

  it('buildLatestKey / buildHistoryKey 生成约定对象键', () => {
    expect(buildLatestKey('waymark-desk')).toBe('waymark-desk/latest.json');
    expect(buildLatestKey('/waymark-desk/')).toBe('waymark-desk/latest.json');
    expect(buildHistoryKey('waymark-desk', '2026-12-29T03:00:00.000Z')).toBe(
      'waymark-desk/history/2026-12-29T03-00-00-000Z.json',
    );
  });

  it('normalizeEtag 去掉引号与 W/ 前缀', () => {
    expect(normalizeEtag('"abc123"')).toBe('abc123');
    expect(normalizeEtag('W/"abc"')).toBe('abc');
    expect(normalizeEtag(null)).toBeNull();
    expect(normalizeEtag('  ')).toBeNull();
  });
});

describe('s3-sync 上传与历史版本', () => {
  it('uploadLatestBackup 签名 PUT latest 并写入 history，返回 ETag 与体积', async () => {
    const { requests } = capture();
    const fetchImpl = makeFetch(requests, () =>
      new Response(null, { status: 200, headers: { ETag: '"etag-1"' } }),
    );

    const result = await uploadLatestBackup(CONFIG, PAYLOAD, { ifMatch: '"etag-0"' }, { fetchImpl });

    expect(result.etag).toBe('etag-1');
    expect(result.exportedAt).toBe('2026-12-29T03:00:00.000Z');
    expect(result.size).toBeGreaterThan(0);
    expect(requests).toHaveLength(2);

    const [latest, history] = requests;
    expect(latest.method).toBe('PUT');
    expect(latest.url).toBe('https://s3.example.com/my-bucket/waymark-desk/latest.json');
    expect(latest.headers.get('authorization')).toMatch(/^AWS4-HMAC-SHA256 /);
    expect(latest.headers.get('x-amz-date')).toMatch(/^\d{8}T\d{6}Z$/);
    expect(latest.headers.get('if-match')).toBe('"etag-0"');
    expect(latest.headers.get('content-type')).toBe('application/json');
    expect(JSON.parse(latest.body ?? '')).toEqual(PAYLOAD);

    expect(history.method).toBe('PUT');
    expect(history.url).toBe(
      'https://s3.example.com/my-bucket/waymark-desk/history/2026-12-29T03-00-00-000Z.json',
    );
    expect(history.headers.get('if-match')).toBeNull();
  });

  it('未提供 If-Match 时不带该请求头', async () => {
    const { requests } = capture();
    const fetchImpl = makeFetch(
      requests,
      () => new Response(null, { status: 200, headers: { ETag: '"etag-1"' } }),
    );
    await uploadLatestBackup(CONFIG, PAYLOAD, {}, { fetchImpl });
    expect(requests[0].headers.get('if-match')).toBeNull();
  });

  it('history 写入失败不影响上传成功', async () => {
    const { requests } = capture();
    let call = 0;
    const fetchImpl = makeFetch(requests, () => {
      call += 1;
      if (call === 1) {
        return new Response(null, { status: 200, headers: { ETag: '"etag-1"' } });
      }
      return new Response('denied', { status: 403 });
    });
    const result = await uploadLatestBackup(CONFIG, PAYLOAD, {}, { fetchImpl });
    expect(result.etag).toBe('etag-1');
  });

  it('上传返回 412 抛 CONFLICT，403 抛 AUTH，网络异常抛 NETWORK', async () => {
    const { requests } = capture();
    const conflict = await rejectError(
      uploadLatestBackup(
        CONFIG,
        PAYLOAD,
        {},
        { fetchImpl: makeFetch(requests, () => new Response('precondition', { status: 412 })) },
      ),
    );
    expect(expectSyncError(conflict, 'CONFLICT').status).toBe(412);

    const auth = await rejectError(
      uploadLatestBackup(
        CONFIG,
        PAYLOAD,
        {},
        { fetchImpl: makeFetch(requests, () => new Response('denied', { status: 403 })) },
      ),
    );
    expect(expectSyncError(auth, 'AUTH').status).toBe(403);

    const networkError = await rejectError(
      uploadLatestBackup(
        CONFIG,
        PAYLOAD,
        {},
        {
          fetchImpl: async () => {
            throw new TypeError('Failed to fetch');
          },
        },
      ),
    );
    const syncError = expectSyncError(networkError, 'NETWORK');
    expect(syncError.message).toContain('CORS');
  });

  it('响应未暴露 ETag 时通过 HEAD 回查', async () => {
    const { requests } = capture();
    let call = 0;
    const fetchImpl = makeFetch(requests, () => {
      call += 1;
      if (call === 1) {
        return new Response(null, { status: 200 });
      }
      if (call === 2) {
        return new Response(null, { status: 200, headers: { ETag: '"etag-head"' } });
      }
      return new Response(null, { status: 200 });
    });
    const result = await uploadLatestBackup(CONFIG, PAYLOAD, {}, { fetchImpl });
    expect(result.etag).toBe('etag-head');
    expect(requests[1].method).toBe('HEAD');
  });
});

describe('s3-sync 下载与连接测试', () => {
  it('headLatestBackup 处理 404 与 200', async () => {
    const { requests } = capture();
    const missing = await headLatestBackup(CONFIG, {
      fetchImpl: makeFetch(requests, () => new Response(null, { status: 404 })),
    });
    expect(missing).toEqual({ exists: false, etag: null });

    const exists = await headLatestBackup(CONFIG, {
      fetchImpl: makeFetch(requests, () =>
        new Response(null, { status: 200, headers: { ETag: '"abc"' } }),
      ),
    });
    expect(exists).toEqual({ exists: true, etag: 'abc' });
    expect(requests[0].method).toBe('HEAD');
  });

  it('downloadLatestBackup：404 返回 null，合法备份返回载荷与 ETag', async () => {
    const { requests } = capture();
    const missing = await downloadLatestBackup(CONFIG, {
      fetchImpl: makeFetch(requests, () => new Response(null, { status: 404 })),
    });
    expect(missing).toBeNull();

    const remote = await downloadLatestBackup(CONFIG, {
      fetchImpl: makeFetch(requests, () =>
        new Response(serializeBackup(PAYLOAD), {
          status: 200,
          headers: { ETag: '"etag-1"', 'content-type': 'application/json' },
        }),
      ),
    });
    expect(remote?.etag).toBe('etag-1');
    expect(remote?.payload.exportedAt).toBe(PAYLOAD.exportedAt);
    expect(remote?.size).toBeGreaterThan(0);
  });

  it('downloadLatestBackup：非法 JSON 或非备份格式抛 VALIDATION', async () => {
    const { requests } = capture();
    const invalidJson = await rejectError(
      downloadLatestBackup(CONFIG, {
        fetchImpl: makeFetch(requests, () => new Response('not json', { status: 200 })),
      }),
    );
    expectSyncError(invalidJson, 'VALIDATION');

    const aiFormat = JSON.stringify({
      title: 'AI 路线',
      phases: [{ title: '阶段一', tasks: [] }],
    });
    const aiResult = await rejectError(
      downloadLatestBackup(CONFIG, {
        fetchImpl: makeFetch(requests, () => new Response(aiFormat, { status: 200 })),
      }),
    );
    expectSyncError(aiResult, 'VALIDATION');
  });

  it('testS3Connection 写入并删除探针对象；失败时按状态码抛错', async () => {
    const { requests } = capture();
    await testS3Connection(CONFIG, {
      fetchImpl: makeFetch(requests, () => new Response(null, { status: 200 })),
    });
    expect(requests.map((item) => item.method)).toEqual(['PUT', 'DELETE']);
    expect(requests[0].url).toBe('https://s3.example.com/my-bucket/waymark-desk/.waymark-probe');

    const failing = capture();
    const denied = await rejectError(
      testS3Connection(CONFIG, {
        fetchImpl: makeFetch(failing.requests, () => new Response('denied', { status: 403 })),
      }),
    );
    expectSyncError(denied, 'AUTH');

    const invalidConfig = await rejectError(testS3Connection({ ...CONFIG, bucket: '' }));
    expectSyncError(invalidConfig, 'CONFIG');
  });
});

describe('s3-sync 冲突判定', () => {
  const state: S3SyncState = {
    lastSyncedAt: '2026-12-29T02:00:00.000Z',
    lastEtag: 'etag-1',
    lastExportedAt: '2026-12-29T01:00:00.000Z',
  };

  it('云端不存在 → 无冲突', async () => {
    const { requests } = capture();
    const result = await checkUploadConflict(CONFIG, state, {
      fetchImpl: makeFetch(requests, () => new Response(null, { status: 404 })),
    });
    expect(result).toEqual({ conflict: false, remoteEtag: null, remoteExportedAt: null });
    expect(requests).toHaveLength(1);
  });

  it('ETag 与本地记录一致 → 无冲突且不再下载', async () => {
    const { requests } = capture();
    const result = await checkUploadConflict(CONFIG, state, {
      fetchImpl: makeFetch(requests, () =>
        new Response(null, { status: 200, headers: { ETag: '"etag-1"' } }),
      ),
    });
    expect(result).toEqual({
      conflict: false,
      remoteEtag: 'etag-1',
      remoteExportedAt: '2026-12-29T01:00:00.000Z',
    });
    expect(requests).toHaveLength(1);
  });

  it('ETag 不同且云端 exportedAt 更新 → 冲突', async () => {
    const { requests } = capture();
    const remotePayload = buildBackupPayload(
      { roadmaps: [], phases: [], tasks: [], notes: [], resources: [], projects: [] },
      '2026-12-29T05:00:00.000Z',
    );
    const fetchImpl = makeFetch(requests, (_request, captured) => {
      if (captured.method === 'HEAD') {
        return new Response(null, { status: 200, headers: { ETag: '"etag-2"' } });
      }
      return new Response(serializeBackup(remotePayload), {
        status: 200,
        headers: { ETag: '"etag-2"' },
      });
    });
    const result = await checkUploadConflict(CONFIG, state, { fetchImpl });
    expect(result).toEqual({
      conflict: true,
      remoteEtag: 'etag-2',
      remoteExportedAt: '2026-12-29T05:00:00.000Z',
    });
    expect(requests.map((item) => item.method)).toEqual(['HEAD', 'GET']);
  });

  it('ETag 未暴露但 exportedAt 一致 → 无冲突', async () => {
    const { requests } = capture();
    const remotePayload = buildBackupPayload(
      { roadmaps: [], phases: [], tasks: [], notes: [], resources: [], projects: [] },
      state.lastExportedAt ?? '',
    );
    const fetchImpl = makeFetch(requests, (_request, captured) => {
      if (captured.method === 'HEAD') {
        return new Response(null, { status: 200 });
      }
      return new Response(serializeBackup(remotePayload), { status: 200 });
    });
    const result = await checkUploadConflict(CONFIG, state, { fetchImpl });
    expect(result.conflict).toBe(false);
  });

  it('本地无同步记录但云端已有备份 → 冲突', async () => {
    const { requests } = capture();
    const fetchImpl = makeFetch(requests, (_request, captured) => {
      if (captured.method === 'HEAD') {
        return new Response(null, { status: 200, headers: { ETag: '"etag-9"' } });
      }
      return new Response(serializeBackup(PAYLOAD), {
        status: 200,
        headers: { ETag: '"etag-9"' },
      });
    });
    const result = await checkUploadConflict(CONFIG, null, { fetchImpl });
    expect(result.conflict).toBe(true);
    expect(result.remoteExportedAt).toBe(PAYLOAD.exportedAt);
  });
});

describe('describeS3Error', () => {
  it('优先返回 S3SyncError 文案，其余回退默认文案', () => {
    expect(describeS3Error(new S3SyncError('AUTH', '鉴权失败'), '默认')).toBe('鉴权失败');
    expect(describeS3Error(new Error('boom'), '默认')).toBe('默认');
    expect(describeS3Error('boom', '默认')).toBe('默认');
  });
});


describe('s3-sync 单写端角色与覆盖前备份', () => {
  it('companion 角色使用 mobile/ 独立目录，不覆盖 primary 对象', () => {
    expect(buildLatestKey('waymark-desk', 'companion')).toBe('waymark-desk/mobile/latest.json');
    expect(buildLatestKey('/waymark-desk/', 'companion')).toBe('waymark-desk/mobile/latest.json');
    expect(buildHistoryKey('waymark-desk', '2026-12-29T03:00:00.000Z', 'companion')).toBe(
      'waymark-desk/mobile/history/2026-12-29T03-00-00-000Z.json',
    );
    expect(buildPreRestoreBackupKey('waymark-desk', '2026-12-29T03:00:00.000Z')).toBe(
      'waymark-desk/history/pre-restore-2026-12-29T03-00-00-000Z.json',
    );
    expect(buildPreRestoreBackupKey('waymark-desk', '2026-12-29T03:00:00.000Z', 'companion')).toBe(
      'waymark-desk/mobile/history/pre-restore-2026-12-29T03-00-00-000Z.json',
    );
    expect(buildPreRestoreBackupKey('', '2026-12-29T03:00:00.000Z')).toBe(
      'waymark-desk/history/pre-restore-2026-12-29T03-00-00-000Z.json',
    );
  });

  it('companion 上传写入 mobile/latest.json 与 mobile/history，不触碰 primary latest', async () => {
    const { requests } = capture();
    const fetchImpl = makeFetch(
      requests,
      () => new Response(null, { status: 200, headers: { ETag: '"etag-c1"' } }),
    );
    const result = await uploadLatestBackup(CONFIG, PAYLOAD, {}, { fetchImpl, role: 'companion' });
    expect(result.etag).toBe('etag-c1');
    expect(requests.map((item) => item.url)).toEqual([
      'https://s3.example.com/my-bucket/waymark-desk/mobile/latest.json',
      'https://s3.example.com/my-bucket/waymark-desk/mobile/history/2026-12-29T03-00-00-000Z.json',
    ]);
  });

  it('companion 下载与冲突检查读取 mobile/latest.json', async () => {
    const { requests } = capture();
    const remote = await downloadLatestBackup(CONFIG, {
      fetchImpl: makeFetch(
        requests,
        () =>
          new Response(serializeBackup(PAYLOAD), {
            status: 200,
            headers: { ETag: '"etag-c1"' },
          }),
      ),
      role: 'companion',
    });
    expect(remote?.payload.exportedAt).toBe(PAYLOAD.exportedAt);
    expect(requests[0].url).toBe(
      'https://s3.example.com/my-bucket/waymark-desk/mobile/latest.json',
    );

    const conflictRequests = capture();
    await checkUploadConflict(CONFIG, null, {
      fetchImpl: makeFetch(conflictRequests.requests, () => new Response(null, { status: 404 })),
      role: 'companion',
    });
    expect(conflictRequests.requests[0].url).toBe(
      'https://s3.example.com/my-bucket/waymark-desk/mobile/latest.json',
    );
  });

  it('uploadPreRestoreBackup 写入 pre-restore 历史快照并返回键与体积', async () => {
    const { requests } = capture();
    const fetchImpl = makeFetch(requests, () => new Response(null, { status: 200 }));
    const result = await uploadPreRestoreBackup(CONFIG, PAYLOAD, { fetchImpl });
    expect(result.key).toBe('waymark-desk/history/pre-restore-2026-12-29T03-00-00-000Z.json');
    expect(result.size).toBeGreaterThan(0);
    expect(requests).toHaveLength(1);
    expect(requests[0].method).toBe('PUT');
    expect(requests[0].url).toBe(
      'https://s3.example.com/my-bucket/waymark-desk/history/pre-restore-2026-12-29T03-00-00-000Z.json',
    );
    expect(JSON.parse(requests[0].body ?? '')).toEqual(PAYLOAD);
  });

  it('uploadPreRestoreBackup 失败会抛错而不吞掉（403 → AUTH，配置不完整 → CONFIG）', async () => {
    const { requests } = capture();
    const denied = await rejectError(
      uploadPreRestoreBackup(CONFIG, PAYLOAD, {
        fetchImpl: makeFetch(requests, () => new Response('denied', { status: 403 })),
      }),
    );
    expectSyncError(denied, 'AUTH');

    const invalid = await rejectError(
      uploadPreRestoreBackup({ ...CONFIG, bucket: '' }, PAYLOAD, {
        fetchImpl: makeFetch(requests, () => new Response(null, { status: 200 })),
      }),
    );
    expectSyncError(invalid, 'CONFIG');
  });
});
