import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Home, RefreshCw, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getErrorDetail, isChunkLoadError } from '@/utils/errors';
import { cn } from '@/utils/cn';

interface ErrorBoundaryProps {
  children: ReactNode;
  /** app：整页兜底（占满视口）；page：内容区局部兜底（保留侧边栏导航） */
  scope?: 'app' | 'page';
  /** 值变化时自动重置错误状态（例如路由 pathname 变化） */
  resetKeys?: readonly unknown[];
  onError?: (error: Error, info: ErrorInfo) => void;
}

interface ErrorBoundaryState {
  error: Error | null;
}

function areKeysEqual(a?: readonly unknown[], b?: readonly unknown[]): boolean {
  if (!a || !b || a.length !== b.length) {
    return false;
  }
  return a.every((value, index) => Object.is(value, b[index]));
}

/**
 * 全局错误边界：捕获渲染阶段异常与懒加载分包失败，避免白屏。
 * 本地数据仍保存在 IndexedDB 中，兜底页提供刷新、重试与返回首页。
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled UI error captured by ErrorBoundary', error, info.componentStack);
    this.props.onError?.(error, info);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (
      this.state.error &&
      !areKeysEqual(prevProps.resetKeys, this.props.resetKeys)
    ) {
      this.reset();
    }
  }

  reset = () => {
    this.setState({ error: null });
  };

  render() {
    const { error } = this.state;
    if (!error) {
      return this.props.children;
    }

    const { scope = 'page' } = this.props;
    const chunkFailed = isChunkLoadError(error);
    const title = chunkFailed ? '页面资源加载失败' : '页面出错了';
    const description = chunkFailed
      ? '应用可能刚刚更新，或网络出现波动导致资源加载失败。请刷新页面获取最新版本。'
      : '页面在渲染时遇到未预期的异常。你的学习数据仍然保存在本机浏览器中，刷新或返回首页即可继续使用。';

    return (
      <div
        role="alert"
        className={cn(
          'flex flex-col items-center justify-center px-4 py-12 text-center',
          scope === 'app' ? 'min-h-screen bg-background' : 'min-h-[50vh]',
        )}
      >
        <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertTriangle className="size-5" />
        </div>
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <Button type="button" size="sm" onClick={() => window.location.reload()}>
            <RefreshCw data-icon="inline-start" />
            刷新页面
          </Button>
          {!chunkFailed && (
            <Button type="button" variant="outline" size="sm" onClick={this.reset}>
              <RotateCcw data-icon="inline-start" />
              重试
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <a href="/">
              <Home data-icon="inline-start" />
              返回首页
            </a>
          </Button>
        </div>

        <details className="mt-6 w-full max-w-lg rounded-lg border bg-muted/30 p-3 text-left text-xs text-muted-foreground">
          <summary className="cursor-pointer font-medium select-none">查看错误详情</summary>
          <pre className="mt-2 max-h-40 overflow-auto break-words whitespace-pre-wrap">
            {getErrorDetail(error)}
          </pre>
        </details>
      </div>
    );
  }
}
