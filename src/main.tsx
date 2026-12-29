import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import '@/index.css';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { StorageUnavailableScreen } from '@/components/common/StorageUnavailableScreen';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { router } from '@/app/router';
import { seedInitialData } from '@/database/seed';
import { reportStartupIssue } from '@/database/startup';
import { checkStorageHealth } from '@/database/storage-health';
import { getUserFacingError } from '@/utils/errors';

async function bootstrap() {
  const rootElement = document.getElementById('root');
  if (!rootElement) {
    throw new Error('Root element #root not found');
  }
  const root = createRoot(rootElement);

  // 先探测本地数据库是否可用；不可用时直接渲染降级页，避免整页白屏与无限加载
  const health = await checkStorageHealth();
  if (!health.available) {
    root.render(<StorageUnavailableScreen status={health} />);
    return;
  }

  try {
    await seedInitialData();
  } catch (error) {
    console.error('Seed initialization failed', error);
    reportStartupIssue({
      message: getUserFacingError(
        error,
        '示例数据初始化失败，你仍可以手动创建路线或导入备份数据',
      ),
    });
  }

  if (navigator.storage?.persist) {
    navigator.storage.persist().catch(() => {});
  }

  root.render(
    <StrictMode>
      <ErrorBoundary scope="app">
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </ErrorBoundary>
    </StrictMode>,
  );
}

void bootstrap();
