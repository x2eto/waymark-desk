import { describe, expect, it } from 'vitest';
import {
  PairingError,
  buildPairingLink,
  decryptPairingConfig,
  encryptPairingConfig,
  generatePairingPin,
  isValidPairingPin,
  normalizePairingPin,
  parsePairingHash,
  type PairingErrorCode,
} from '@/services/pairing.service';
import type { S3SyncConfig } from '@/services/s3-sync.service';

const CONFIG: S3SyncConfig = {
  endpoint: 'https://s3.example.com',
  region: 'auto',
  bucket: 'my-bucket',
  prefix: 'waymark-desk',
  accessKey: 'AKIAEXAMPLE',
  secretKey: 'secret-example',
};

async function expectPairingError(promise: Promise<unknown>, code: PairingErrorCode) {
  let caught: unknown;
  try {
    await promise;
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(PairingError);
  expect((caught as PairingError).code).toBe(code);
  return caught as PairingError;
}

describe('pairing.service', () => {
  it('配对码规范化与校验', () => {
    expect(normalizePairingPin('12a34-5678')).toBe('123456');
    expect(normalizePairingPin('1234567')).toBe('123456');
    expect(isValidPairingPin('123456')).toBe(true);
    expect(isValidPairingPin('12345')).toBe(false);
    expect(isValidPairingPin('12345a')).toBe(false);
    const generated = generatePairingPin();
    expect(generated).toMatch(/^\d{6}$/);
  });

  it('加密后可正确解密还原配置，且 token 不含明文密钥', async () => {
    const token = await encryptPairingConfig(CONFIG, '246810');
    expect(token.startsWith('wmp1.')).toBe(true);
    expect(token).not.toContain('AKIAEXAMPLE');
    expect(token).not.toContain('secret-example');
    const decrypted = await decryptPairingConfig(token, '246810');
    expect(decrypted.accessKey).toBe('AKIAEXAMPLE');
    expect(decrypted.secretKey).toBe('secret-example');
    expect(decrypted.endpoint).toBe('https://s3.example.com');
    expect(decrypted.prefix).toBe('waymark-desk');
  });

  it('每次加密使用随机盐与 IV，token 不相同', async () => {
    const first = await encryptPairingConfig(CONFIG, '111111');
    const second = await encryptPairingConfig(CONFIG, '111111');
    expect(first).not.toBe(second);
    await expect(decryptPairingConfig(first, '111111')).resolves.toMatchObject({
      bucket: 'my-bucket',
    });
  });

  it('配对码错误或数据被篡改时抛 WRONG_PIN', async () => {
    const token = await encryptPairingConfig(CONFIG, '246810');
    await expectPairingError(decryptPairingConfig(token, '246811'), 'WRONG_PIN');
    const parts = token.split('.');
    const last = parts[4];
    const tampered = [...parts.slice(0, 4), (last.startsWith('A') ? 'B' : 'A') + last.slice(1)].join(
      '.',
    );
    await expectPairingError(decryptPairingConfig(tampered, '246810'), 'WRONG_PIN');
  });

  it('非法 token 与非法配对码分别报错', async () => {
    await expectPairingError(decryptPairingConfig('', '246810'), 'MALFORMED');
    await expectPairingError(decryptPairingConfig('not-a-valid-token', '246810'), 'MALFORMED');
    await expectPairingError(
      decryptPairingConfig('wmp9.150000.aaaa.bbbb.cccc', '246810'),
      'UNSUPPORTED',
    );
    await expectPairingError(
      decryptPairingConfig('wmp1.150000.@@@.bbbb.cccc', '246810'),
      'MALFORMED',
    );
    await expectPairingError(decryptPairingConfig('wmp1.150000.aaaa.bbbb.cccc', '12345'), 'INVALID_PIN');
  });

  it('加密时会拒绝非法配对码与不完整配置', async () => {
    await expectPairingError(encryptPairingConfig(CONFIG, '12345'), 'INVALID_PIN');
    await expectPairingError(
      encryptPairingConfig({ ...CONFIG, bucket: '', region: '' }, '123456'),
      'INVALID_CONFIG',
    );
  });

  it('配对链接与 hash 解析往返一致', () => {
    const token = 'wmp1.150000.abc_def-ghi.jkl.mno';
    const link = buildPairingLink('https://app.example.com/', token);
    expect(link).toBe(`https://app.example.com/pair#p=${token}`);
    expect(parsePairingHash(link.slice(link.indexOf('#')))).toBe(token);
    expect(parsePairingHash('#p=abc.def')).toBe('abc.def');
    expect(parsePairingHash('')).toBeNull();
    expect(parsePairingHash('#foo=bar')).toBeNull();
  });
});
