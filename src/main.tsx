import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import MainApp from './MainApp.tsx';
import './index.css';
import './styles/acrylic.css';
import './components/Workspace/workspace.css';
import './components/Settings/settings.css';
import { initWin11Acrylic } from './lib/acrylicEngine';

// 初始化 Win 11 柔光玻璃微米噪点与追光引擎
initWin11Acrylic();

// 初始化统一清理管理器
import './lib/unifiedCleanupManager';

// 使用自定义域名，不需要 basename
const basename = undefined;

// 简化日志输出

// 错误边界处理
const ErrorFallback = ({ error }: { error: Error }) => (
  <div className="fixed inset-0 acrylic-mica-bg flex flex-col justify-center items-center p-5">
    <div className="relative acrylic-surface rounded-2xl p-6 max-w-2xl w-full text-slate-900 dark:text-slate-100">
      <h1 className="text-lg font-semibold text-red-600 dark:text-red-400 mb-3">应用加载失败</h1>
      <pre className="acrylic-subpanel p-4 rounded-xl text-xs overflow-auto max-h-[60vh]">
        {error.message}
        {'\n\n'}
        {error.stack}
      </pre>
    </div>
  </div>
);

try {
  const rootElement = document.getElementById('root');

  if (!rootElement) {
    throw new Error('无法找到id为"root"的元素');
  }

  const root = createRoot(rootElement);

  // 渲染应用
  root.render(
    <StrictMode>
      <BrowserRouter basename={basename}>
        <MainApp />
        <Toaster position="top-center" />
      </BrowserRouter>
    </StrictMode>
  );
} catch (error) {
  // 保留错误日志，这对生产环境调试很重要
  console.error('❌ React应用初始化失败:', error);

  // 显示错误信息
  const root = createRoot(document.getElementById('root')!);
  root.render(<ErrorFallback error={error as Error} />);
}
