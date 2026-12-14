import { lazy, Suspense } from 'react';

// Lazy load the Settings component
const Settings = lazy(() => import('@/pages/Settings'));

// Lazy load the WorkspaceModal component
const WorkspaceModal = lazy(() => import('@/components/Workspace/WorkspaceModal'));

// Preload functions - 预加载函数，用于在用户交互前预先加载组件
export const preloadSettings = () => import('@/pages/Settings');
export const preloadWorkspaceModal = () => import('@/components/Workspace/WorkspaceModal');

// Wrapper component for lazy-loaded Settings with Suspense
export const LazySettings = (props: any) => (
  <Suspense
    fallback={
      <div className="fixed inset-0 acrylic-backdrop z-[10000] flex items-center justify-center">
        <div className="relative acrylic-surface rounded-2xl px-6 py-4">
          <div className="animate-pulse flex items-center space-x-2.5">
            <div className="rounded-full h-3.5 w-3.5 bg-blue-500"></div>
            <span className="text-slate-800 dark:text-slate-100 text-sm font-medium">加载设置中...</span>
          </div>
        </div>
      </div>
    }
  >
    <Settings {...props} />
  </Suspense>
);

// Wrapper component for lazy-loaded WorkspaceModal with Suspense
export const LazyWorkspaceModal = (props: any) => (
  <Suspense fallback={null}>
    <WorkspaceModal {...props} />
  </Suspense>
);
