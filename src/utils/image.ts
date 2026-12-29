import { normalizeExternalUrl } from '@/utils/url';

/** 单张项目成果图片压缩后的体积上限 */
export const MAX_PROJECT_IMAGE_BYTES = 200 * 1024;
/** 压缩后的最长边像素 */
export const MAX_PROJECT_IMAGE_DIMENSION = 800;
/** Base64 编码体积约为原始字节的 4/3，作为 Data URL 字符串长度上限 */
export const MAX_PROJECT_IMAGE_DATA_URL_LENGTH =
  Math.ceil((MAX_PROJECT_IMAGE_BYTES * 4) / 3) + 64;
/** 允许上传的本地图片格式 */
export const ACCEPTED_PROJECT_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

/** 允许上传的本地图片原始文件大小上限（超过时直接拦截并提示） */
export const MAX_SOURCE_IMAGE_BYTES = 20 * 1024 * 1024;
const QUALITY_STEPS = [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3] as const;

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface ImageFileLike {
  name?: string;
  type: string;
  size: number;
}

/** 将字节数格式化为可读文本（B / KB / MB） */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(bytes >= 10 * 1024 ? 0 : 1)} KB`;
  }
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * 上传前的前置校验：类型不支持 / 文件为空 / 超过 20MB 时返回可直接展示的错误文案。
 * 通过校验返回 null（是否能在压缩后落入 200KB 仍需压缩阶段判断）。
 */
export function validateImageFile(file: ImageFileLike): string | null {
  if (!(ACCEPTED_PROJECT_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return '仅支持 JPG、PNG、WebP 或 GIF 图片';
  }
  if (file.size <= 0) {
    return '图片文件为空，请重新选择';
  }
  if (file.size > MAX_SOURCE_IMAGE_BYTES) {
    return `图片文件过大（${formatFileSize(file.size)}），请裁剪到 ${MAX_SOURCE_IMAGE_BYTES / 1024 / 1024}MB 以内，或改用图床 URL`;
  }
  return null;
}

/** 等比缩放尺寸：最长边不超过 maxDimension，且不放大原图 */
export function computeScaledDimensions(
  width: number,
  height: number,
  maxDimension: number = MAX_PROJECT_IMAGE_DIMENSION,
): ImageDimensions {
  if (width <= 0 || height <= 0) {
    return { width: 0, height: 0 };
  }
  const longest = Math.max(width, height);
  if (longest <= maxDimension) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** 估算 base64 Data URL 解码后的字节数 */
export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIndex = dataUrl.indexOf(',');
  if (commaIndex < 0) {
    return 0;
  }
  const payload = dataUrl.slice(commaIndex + 1);
  const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((payload.length * 3) / 4) - padding);
}

/** 校验成果图片值：允许 http(s) 图片外链或限定体积内的 data:image Data URL */
export function isProjectImageValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }
  if (trimmed.startsWith('data:image/')) {
    return trimmed.length <= MAX_PROJECT_IMAGE_DATA_URL_LENGTH;
  }
  return normalizeExternalUrl(trimmed) !== null;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('图片加载失败，请更换图片'));
    image.src = src;
  });
}

function renderToDataUrl(
  image: HTMLImageElement,
  width: number,
  height: number,
  mime: string,
  quality: number,
  background?: string,
): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('当前浏览器不支持图片压缩');
  }
  if (background) {
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
  }
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL(mime, quality);
}

/** 优先 WebP；浏览器不支持 WebP 编码时回退为白底 JPEG */
function encodeImage(
  image: HTMLImageElement,
  width: number,
  height: number,
  quality: number,
): string {
  const webp = renderToDataUrl(image, width, height, 'image/webp', quality);
  if (webp.startsWith('data:image/webp')) {
    return webp;
  }
  return renderToDataUrl(image, width, height, 'image/jpeg', quality, '#ffffff');
}

export interface CompressImageOptions {
  maxBytes?: number;
  maxDimension?: number;
}

/**
 * 将本地图片压缩为 Data URL：
 * 1. 最长边缩放到 maxDimension（默认 800px）
 * 2. 逐步降低编码质量，必要时继续等比缩小
 * 3. 最终体积仍超过 maxBytes（默认 200KB）时抛出可展示的错误
 */
export async function compressImageFile(
  file: File,
  options: CompressImageOptions = {},
): Promise<string> {
  const maxBytes = options.maxBytes ?? MAX_PROJECT_IMAGE_BYTES;
  const maxDimension = options.maxDimension ?? MAX_PROJECT_IMAGE_DIMENSION;

  const invalidMessage = validateImageFile(file);
  if (invalidMessage) {
    throw new Error(invalidMessage);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(objectUrl);
    const baseDimensions = computeScaledDimensions(
      image.naturalWidth || image.width,
      image.naturalHeight || image.height,
      maxDimension,
    );
    if (baseDimensions.width === 0 || baseDimensions.height === 0) {
      throw new Error('无法读取图片尺寸，请更换图片');
    }

    let width = baseDimensions.width;
    let height = baseDimensions.height;

    for (let resizeAttempt = 0; resizeAttempt < 4; resizeAttempt += 1) {
      for (const quality of QUALITY_STEPS) {
        const dataUrl = encodeImage(image, width, height, quality);
        if (estimateDataUrlBytes(dataUrl) <= maxBytes) {
          return dataUrl;
        }
      }
      if (width <= 64 || height <= 64) {
        break;
      }
      width = Math.max(1, Math.round(width * 0.75));
      height = Math.max(1, Math.round(height * 0.75));
    }

    throw new Error('图片压缩后仍超过 200KB，请裁剪图片或改用图床 URL');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
