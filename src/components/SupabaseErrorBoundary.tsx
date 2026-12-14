import React from 'react';

interface SupabaseErrorBoundaryProps {
  children: React.ReactNode;
}

interface SupabaseErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class SupabaseErrorBoundary extends React.Component<
  SupabaseErrorBoundaryProps,
  SupabaseErrorBoundaryState
> {
  constructor(props: SupabaseErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): SupabaseErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Supabase配置错误:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      const isSupabaseConfigError = this.state.error?.message?.includes(
        'Supabase environment variables'
      );

      if (isSupabaseConfigError) {
        return (
          <div className="fixed inset-0 acrylic-mica-bg flex flex-col justify-center items-center p-5">
            <div
              data-acrylic-specular=""
              className="relative acrylic-surface rounded-2xl p-10 text-center max-w-xl text-slate-900 dark:text-slate-100"
            >
              <h1 className="mb-5 text-3xl font-bold">🔧 系统配置中...</h1>
              <p className="mb-5 text-base text-slate-600 dark:text-slate-300">
                应用正在更新配置，请稍后片刻
              </p>
              <div className="acrylic-subpanel rounded-xl p-5 mb-5">
                <p className="m-0 text-sm text-slate-700 dark:text-slate-200">
                  <strong>技术说明：</strong> Supabase环境变量配置中，GitHub Actions正在重新部署...
                </p>
              </div>
              <p className="m-0 text-sm text-slate-500 dark:text-slate-400">
                如果问题持续，请联系管理员
              </p>
            </div>
          </div>
        );
      }
    }

    return this.props.children;
  }
}

export default SupabaseErrorBoundary;
