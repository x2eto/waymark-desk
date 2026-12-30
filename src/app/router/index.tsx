import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout } from '@/app/layouts/AppLayout';

const DashboardPage = lazy(() => import('@/modules/dashboard/DashboardPage'));
const RoadmapsPage = lazy(() => import('@/modules/roadmaps/RoadmapsPage'));
const RoadmapDetailPage = lazy(() => import('@/modules/roadmaps/RoadmapDetailPage'));
const StatisticsPage = lazy(() => import('@/modules/statistics/StatisticsPage'));
const DataManagementPage = lazy(() => import('@/modules/data-management/DataManagementPage'));
const PairPage = lazy(() => import('@/modules/pairing/PairPage'));

function lazyPage(Component: LazyExoticComponent<ComponentType>) {
  return (
    <Suspense
      fallback={<div className="py-16 text-center text-sm text-muted-foreground">加载中…</div>}
    >
      <Component />
    </Suspense>
  );
}

export const router = createBrowserRouter([
  // 手机配对页：独立于 AppLayout（手机扫码直达，不显示侧边栏/导航）
  { path: '/pair', element: lazyPage(PairPage) },
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: lazyPage(DashboardPage) },
      { path: 'roadmaps', element: lazyPage(RoadmapsPage) },
      { path: 'roadmaps/:roadmapId', element: lazyPage(RoadmapDetailPage) },
      { path: 'statistics', element: lazyPage(StatisticsPage) },
      { path: 'data', element: lazyPage(DataManagementPage) },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);
