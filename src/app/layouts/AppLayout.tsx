import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import {
  BarChart3,
  BookOpen,
  Database,
  LayoutDashboard,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Toaster } from '@/components/ui/sonner';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { AppLogo } from '@/components/common/AppLogo';
import { TaskSheet } from '@/modules/tasks/components/TaskSheet';
import { useTheme } from '@/app/providers/ThemeProvider';
import { consumeStartupIssue } from '@/database/startup';
import { useUIStore } from '@/stores/ui.store';
import { cn } from '@/utils/cn';
import { getUserFacingError, isStorageError } from '@/utils/errors';

const NAV_ITEMS = [
  { to: '/', label: '学习总览', icon: LayoutDashboard, end: true },
  { to: '/roadmaps', label: '学习路线', icon: BookOpen, end: false },
  { to: '/statistics', label: '学习统计', icon: BarChart3, end: false },
  { to: '/data', label: '数据管理', icon: Database, end: false },
] as const;

function SidebarNav({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex flex-col gap-1">
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          title={collapsed ? item.label : undefined}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              collapsed && 'justify-center px-2',
              isActive
                ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                : 'text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
            )
          }
        >
          <item.icon className="size-4 shrink-0" />
          <span className={cn(collapsed && 'sr-only')}>{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

function ThemeToggle() {
  const { resolvedTheme, toggleTheme } = useTheme();
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggleTheme}
      aria-label={resolvedTheme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
    >
      {resolvedTheme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  );
}

export function AppLayout() {
  const location = useLocation();
  const sidebarCollapsed = useUIStore((state) => state.sidebarCollapsed);
  const toggleSidebar = useUIStore((state) => state.toggleSidebar);
  const { resolvedTheme } = useTheme();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // 启动阶段（渲染前）遗留的问题，以及未被捕获的本地存储异常，统一以 Toast 兜底提示
  useEffect(() => {
    const startupIssue = consumeStartupIssue();
    if (startupIssue) {
      toast.error(startupIssue.message, { id: 'storage-error' });
    }

    function handleUnhandledRejection(event: PromiseRejectionEvent) {
      if (!isStorageError(event.reason)) {
        return;
      }
      event.preventDefault();
      console.error('Unhandled storage error', event.reason);
      toast.error(getUserFacingError(event.reason, '本地数据操作失败，请重试'), {
        id: 'storage-unhandled',
      });
    }

    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    return () => window.removeEventListener('unhandledrejection', handleUnhandledRejection);
  }, []);

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside
        className={cn(
          'hidden shrink-0 flex-col border-r bg-sidebar transition-[width] duration-200 md:flex',
          sidebarCollapsed ? 'w-16' : 'w-60',
        )}
      >
        <div className="flex h-14 items-center gap-2 border-b px-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <AppLogo />
            {!sidebarCollapsed && (
              <span className="truncate text-sm font-semibold">Waymark Desk</span>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? '展开侧边栏' : '折叠侧边栏'}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </Button>
        </div>
        <div className="flex flex-1 flex-col justify-between p-2">
          <SidebarNav collapsed={sidebarCollapsed} />
          <div className="flex items-center justify-end py-1">
            <ThemeToggle />
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* 移动端顶栏：菜单入口 + 分割线 + 24px 品牌图标与单行品牌名 + 主题切换，48px 高 */}
        <header className="flex h-12 items-center justify-between border-b px-3 md:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="打开导航菜单">
                  <Menu className="size-4" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-64 max-w-[82vw]">
                <SheetHeader>
                  <SheetTitle className="flex items-center gap-2">
                    <AppLogo className="size-6" />
                    Waymark Desk
                  </SheetTitle>
                </SheetHeader>
                <div className="px-4 pb-4">
                  <SidebarNav onNavigate={() => setMobileNavOpen(false)} />
                </div>
              </SheetContent>
            </Sheet>
            <span aria-hidden="true" className="h-4 w-px shrink-0 bg-border" />
            <AppLogo className="size-6" />
            <span className="truncate text-sm font-semibold">
              waymark-<span className="text-muted-foreground">desk</span>
            </span>
          </div>
          <ThemeToggle />
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-3 py-4 sm:px-4 sm:py-6 md:px-8">
          <ErrorBoundary key={location.pathname} scope="page" resetKeys={[location.pathname]}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
      <Toaster theme={resolvedTheme} />
      <TaskSheet />
    </div>
  );
}
