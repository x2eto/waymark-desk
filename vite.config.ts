import { copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * GitHub Pages 等只按静态文件服务的托管平台在子路由刷新时会直接找 `404.html`，
 * 构建结束后复制一份 index.html 作为兜底，让 React Router 在客户端接管路由。
 */
function spaFallback404(): Plugin {
  let outDir = 'dist';
  return {
    name: 'waymark-spa-fallback-404',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      copyFileSync(resolve(outDir, 'index.html'), resolve(outDir, '404.html'));
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), spaFallback404()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    allowedHosts: true,
  },
  test: {
    setupFiles: ['./src/test/setup.ts'],
    // 仅收集 src 下的 Vitest 单元测试；tests/e2e 下的 Playwright 用例由 playwright test 运行
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
