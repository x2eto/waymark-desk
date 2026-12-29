import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
