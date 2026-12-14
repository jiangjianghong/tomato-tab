import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import {
  ArrowLeftIcon,
  FileTextIcon,
  ExternalLinkIcon,
  DatabaseIcon,
  UserIcon,
  BookOpenIcon,
} from './WorkspaceIcons';

interface NotionGuideProps {
  onClose: () => void;
  backText?: string;
}

export default function NotionGuide({ onClose, backText = '返回设置' }: NotionGuideProps) {
  const { isMobile } = useResponsiveLayout();
  const TEMPLATE_URL =
    'https://www.notion.so/2d3197407c238022aee1f6714fa6371a?v=2d3197407c2381a9b63b000c41446d6b&source=copy_link';

  const handleOpenTemplate = () => {
    window.open(TEMPLATE_URL, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="h-full flex flex-col select-none">
      {/* 头部导航 */}
      <div
        className={`h-[60px] flex-shrink-0 px-5 flex items-center justify-between border-b border-slate-900/[0.06] dark:border-white/[0.07] bg-white/20 dark:bg-white/[0.015] ${
          !isMobile ? 'pr-16' : ''
        }`}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-2.5 rounded-lg acrylic-btn flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <ArrowLeftIcon className="w-3.5 h-3.5" />
            <span>{backText}</span>
          </button>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">配置指南</h2>
        </div>
      </div>

      {/* 指南内容 */}
      <div className="flex-1 min-h-0 overflow-y-auto ws-scroll p-5 sm:p-6">
        <div className="max-w-2xl mx-auto space-y-5">
          {/* 步骤 1 */}
          <div className="acrylic-subpanel rounded-2xl p-5">
            <div className="flex items-center gap-2.5 mb-3">
              <span className="w-6 h-6 rounded-lg bg-blue-500/12 text-blue-600 dark:text-blue-400 text-xs font-semibold flex items-center justify-center tabular-nums">
                1
              </span>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                复制官方模板数据库
              </h3>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mb-4">
              为了确保名称、网址、分类、描述及可选账号凭据字段能够正确解析，建议直接复制官方模板到您的 Notion 工作区。
            </p>

            <div className="p-3.5 rounded-xl bg-white/50 dark:bg-white/[0.04] border border-slate-900/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center flex-shrink-0">
                  <FileTextIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    官方工作空间模板
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    已预设名称、网址、Select 分类与登录凭据列
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleOpenTemplate}
                className="h-8 px-3.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 transition-opacity inline-flex items-center gap-1.5 flex-shrink-0"
              >
                <span>打开模板</span>
                <ExternalLinkIcon className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* 步骤 2 */}
          <div className="acrylic-subpanel rounded-2xl p-5">
            <div className="flex items-center gap-2.5 mb-3">
              <span className="w-6 h-6 rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center justify-center tabular-nums">
                2
              </span>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                授权页面并选择数据源
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-white/50 dark:bg-white/[0.04] border border-slate-900/[0.06] dark:border-white/[0.08]">
                <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  A. 勾选数据库页面
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  在 Notion 授权弹窗中勾选您刚刚复制的数据库所在页面。
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-white/50 dark:bg-white/[0.04] border border-slate-900/[0.06] dark:border-white/[0.08]">
                <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  B. 自动识别关联
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  返回后会在「可用数据库」置顶显示，选中确认连接即可同步。
                </p>
              </div>
            </div>
          </div>

          {/* 常见问题 */}
          <div className="acrylic-subpanel rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <BookOpenIcon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>常见问题</span>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="p-3 rounded-xl bg-white/40 dark:bg-white/[0.03] border border-slate-900/[0.05] dark:border-white/[0.07]">
                <div className="font-medium text-slate-800 dark:text-slate-200 mb-1 flex items-center gap-1.5">
                  <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                  <span>如何切换其他 Notion 账号？</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 pl-5 leading-relaxed">
                  点击右上角「断开连接」，随后重新点击「前往 Notion 授权」即可切换不同账号。
                </p>
              </div>

              <div className="p-3 rounded-xl bg-white/40 dark:bg-white/[0.03] border border-slate-900/[0.05] dark:border-white/[0.07]">
                <div className="font-medium text-slate-800 dark:text-slate-200 mb-1 flex items-center gap-1.5">
                  <DatabaseIcon className="w-3.5 h-3.5 text-slate-400" />
                  <span>为什么找不到新建的数据库？</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 pl-5 leading-relaxed">
                  点击「切换或重新授权」确保勾选了目标页面；普通子页面会自动归入底部的折叠列表，便于快速定位 Database。
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
