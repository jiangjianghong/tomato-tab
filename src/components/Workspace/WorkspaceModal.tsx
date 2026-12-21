import { useState, useEffect, memo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { EASE_EXIT, EASE_FLUENT, useMotionPresets } from '@/lib/motionPresets';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useKeyboardNavigation } from './hooks/useKeyboardNavigation';

// 导航组件
import CategoryTabs from './Navigation/CategoryTabs';
import SearchBar from './Navigation/SearchBar';
import ViewSwitcher from './Navigation/ViewSwitcher';

// 视图组件
import ListView from './Views/ListView';
import CardView from './Views/CardView';

// 设置与图标
import WorkspaceSettings from './WorkspaceSettings';
import {
  WorkspaceLogoIcon,
  RefreshIcon,
  SlidersIcon,
  CloseIcon,
  CheckIcon,
  AlertCircleIcon,
  getCategoryDisplayName,
} from './WorkspaceIcons';

interface WorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function WorkspaceModalComponent({ isOpen, onClose }: WorkspaceModalProps) {
  const {
    workspaceItems,
    isLoading,
    error,
    isConfigured,
    lastSync,
    viewType,
    selectedCategory,
    filteredItems,
    refreshItems,
    copyToast,
  } = useWorkspace();

  const { isMobile } = useResponsiveLayout();
  const [showSettings, setShowSettings] = useState(false);
  const { modalTransition, modalExitTransition, backdropTransition } = useMotionPresets();

  // 键盘导航
  useKeyboardNavigation({
    isEnabled: isOpen && !showSettings,
    onEscape: onClose,
  });

  // 如果未配置，默认显示设置
  useEffect(() => {
    if (isOpen && !isConfigured) {
      setShowSettings(true);
    } else if (!isOpen) {
      setShowSettings(false);
    }
  }, [isOpen, isConfigured]);

  // 格式化同步时间
  const formatSyncTime = (isoString: string | null) => {
    if (!isoString) return '未同步';
    const date = new Date(isoString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));

    if (diffMins < 1) return '刚刚同步';
    if (diffMins < 60) return `${diffMins} 分钟前`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)} 小时前`;
    return date.toLocaleDateString();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="ws-backdrop"
          data-workspace-backdrop="true"
          className="fixed inset-0 acrylic-backdrop z-[10000]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: backdropTransition }}
          exit={{ opacity: 0, transition: modalExitTransition }}
          onClick={onClose}
        />
      )}

      {isOpen && (
        <div
          key="ws-dialog-wrap"
          className={`fixed inset-0 z-[10010] flex items-center justify-center pointer-events-none select-none ${isMobile ? 'p-0' : 'p-4 sm:p-6'}`}
        >
            <motion.div
              data-workspace-modal
              data-acrylic-specular=""
              className={`acrylic-surface pointer-events-auto relative flex overflow-hidden select-none ${
                isMobile
                  ? 'w-full h-full flex-col rounded-none'
                  : 'w-full max-w-[1220px] h-[86vh] max-h-[860px] flex-row rounded-2xl'
              }`}
              initial={{ scale: 0.96, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0, transition: modalTransition }}
              exit={{ scale: 0.96, opacity: 0, y: 8, transition: modalExitTransition }}
            >
              {/* ======================== 桌面端：左侧导航轨 ======================== */}
              {!isMobile && (
                <aside className="w-[228px] flex-shrink-0 flex flex-col border-r border-slate-900/[0.07] dark:border-white/[0.08] bg-white/35 dark:bg-white/[0.02]">
                  {/* 品牌与状态 */}
                  <div className="h-[60px] px-4 flex items-center gap-3 border-b border-slate-900/[0.06] dark:border-white/[0.07] flex-shrink-0">
                    <div className="w-8 h-8 rounded-lg bg-blue-500/12 dark:bg-blue-400/15 border border-blue-500/20 dark:border-blue-400/25 flex items-center justify-center text-blue-600 dark:text-blue-400 flex-shrink-0">
                      <WorkspaceLogoIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h1 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 leading-tight truncate">
                        工作空间
                      </h1>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate tabular-nums">
                        {isConfigured
                          ? `${workspaceItems.length} 项 · ${formatSyncTime(lastSync)}`
                          : '未连接数据源'}
                      </p>
                    </div>
                  </div>

                  {/* 中部可滚动分类导航 */}
                  <div className="flex-1 min-h-0 overflow-y-auto ws-scroll py-3 px-2.5">
                    {isConfigured ? (
                      <CategoryTabs
                        variant="sidebar"
                        onSelect={() => {
                          if (showSettings) setShowSettings(false);
                        }}
                      />
                    ) : (
                      <div className="px-3 py-4 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        连接 Notion 数据库后，将自动按分类汇总工作与常用链接。
                      </div>
                    )}
                  </div>

                  {/* 底部固定工具坞 */}
                  <div className="p-2.5 border-t border-slate-900/[0.06] dark:border-white/[0.07] flex-shrink-0 space-y-1">
                    {isConfigured && (
                      <button
                        type="button"
                        onClick={refreshItems}
                        disabled={isLoading}
                        className="w-full h-8 px-2.5 rounded-lg flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white/65 dark:hover:bg-white/[0.07] transition-colors disabled:opacity-50"
                        title="同步 Notion 数据"
                      >
                        <span className="flex items-center gap-2">
                          <RefreshIcon className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 ${isLoading ? 'animate-spin' : ''}`} />
                          <span>{isLoading ? '同步中...' : '同步数据'}</span>
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setShowSettings((prev) => !prev)}
                      className={`w-full h-8 px-2.5 rounded-lg flex items-center gap-2 text-xs font-medium transition-colors ${
                        showSettings
                          ? 'bg-white/80 dark:bg-white/[0.11] text-blue-600 dark:text-blue-400 border border-slate-900/[0.06] dark:border-white/[0.1]'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-white/65 dark:hover:bg-white/[0.07]'
                      }`}
                    >
                      <SlidersIcon className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>数据源设置</span>
                    </button>
                  </div>
                </aside>
              )}

              {/* ======================== 移动端：紧凑顶部栏 ======================== */}
              {isMobile && (
                <header className="flex-shrink-0 bg-white/35 dark:bg-white/[0.03] border-b border-slate-900/[0.07] dark:border-white/[0.08] pt-[max(0.5rem,env(safe-area-inset-top))]">
                  <div className="h-12 px-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-blue-500/12 dark:bg-blue-400/15 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 flex-shrink-0">
                        <WorkspaceLogoIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h1 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-tight truncate">
                          工作空间
                        </h1>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                          {isConfigured ? `${workspaceItems.length} 项` : '未配置'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {isConfigured && (
                        <>
                          <button
                            type="button"
                            onClick={refreshItems}
                            disabled={isLoading}
                            className="w-8 h-8 rounded-lg acrylic-btn flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-50"
                            title="同步数据"
                          >
                            <RefreshIcon className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowSettings((prev) => !prev)}
                            className={`w-8 h-8 rounded-lg acrylic-btn flex items-center justify-center ${
                              showSettings
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                            title="数据源设置"
                          >
                            <SlidersIcon className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={onClose}
                        className="w-8 h-8 rounded-lg acrylic-btn flex items-center justify-center text-slate-600 dark:text-slate-300"
                        title="关闭"
                      >
                        <CloseIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isConfigured && !showSettings && (
                    <div className="border-t border-slate-900/[0.05] dark:border-white/[0.06]">
                      <CategoryTabs variant="horizontal" />
                      <div className="px-3 pb-2.5 pt-1 flex items-center gap-2">
                        <div className="flex-1 min-w-0">
                          <SearchBar placeholder="搜索标题、域名或描述..." />
                        </div>
                        <ViewSwitcher compact />
                      </div>
                    </div>
                  )}
                </header>
              )}

              {/* ======================== 主工作区内容 ======================== */}
              <main className="flex-1 min-w-0 flex flex-col overflow-hidden relative">
                {showSettings ? (
                  /* 设置页：桌面端补齐右上角关闭按钮 */
                  <div className="flex-1 min-h-0 flex flex-col overflow-hidden relative">
                    {!isMobile && (
                      <button
                        type="button"
                        onClick={onClose}
                        className="absolute top-3.5 right-5 z-20 w-8 h-8 rounded-lg acrylic-btn flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                        title="关闭 (Esc)"
                        aria-label="关闭工作空间"
                      >
                        <CloseIcon className="w-4 h-4" />
                      </button>
                    )}
                    <WorkspaceSettings
                      onClose={() => setShowSettings(false)}
                      onConfigured={() => {
                        setShowSettings(false);
                        refreshItems();
                      }}
                    />
                  </div>
                ) : isConfigured ? (
                  <>
                    {/* 桌面端单行极简指令顶栏 */}
                    {!isMobile && (
                      <div className="h-[60px] px-5 flex items-center justify-between gap-4 border-b border-slate-900/[0.06] dark:border-white/[0.07] bg-white/20 dark:bg-white/[0.015] flex-shrink-0">
                        <div className="flex-1 max-w-[460px] min-w-0">
                          <SearchBar placeholder="搜索工作空间标题、域名或描述..." />
                        </div>

                        <div className="flex items-center gap-3 flex-shrink-0">
                          <ViewSwitcher />
                          <div className="w-px h-5 bg-slate-900/10 dark:bg-white/10" />
                          <button
                            type="button"
                            onClick={onClose}
                            className="w-9 h-9 rounded-xl acrylic-btn flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
                            title="关闭 (Esc)"
                            aria-label="关闭工作空间"
                          >
                            <CloseIcon className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 错误提示条 */}
                    <AnimatePresence>
                      {error && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.18, ease: EASE_FLUENT }}
                          className="flex-shrink-0 overflow-hidden"
                        >
                          <div className="mx-5 mt-3 px-4 py-2.5 acrylic-subpanel bg-red-500/10 border-red-400/35 rounded-xl flex items-center gap-2.5">
                            <AlertCircleIcon className="w-4 h-4 text-red-500 dark:text-red-400 flex-shrink-0" />
                            <p className="text-xs text-red-700 dark:text-red-300 truncate">{error}</p>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* 主视图区（丝滑交叉淡入切换） */}
                    <div className="flex-1 min-h-0 overflow-hidden">
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.div
                          key={viewType}
                          className="h-full"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{
                            opacity: 1,
                            y: 0,
                            transition: { duration: 0.16, ease: EASE_FLUENT },
                          }}
                          exit={{
                            opacity: 0,
                            y: -4,
                            transition: { duration: 0.1, ease: EASE_EXIT },
                          }}
                        >
                          {viewType === 'list' ? <ListView /> : <CardView />}
                        </motion.div>
                      </AnimatePresence>
                    </div>

                    {/* 桌面端极简底部状态栏 */}
                    {!isMobile && (
                      <footer className="h-9 px-5 flex-shrink-0 flex items-center justify-between border-t border-slate-900/[0.06] dark:border-white/[0.07] bg-white/20 dark:bg-white/[0.015] text-[11px] text-slate-500 dark:text-slate-400">
                        <div className="flex items-center gap-3.5 overflow-hidden">
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <kbd className="ws-kbd">Space</kbd>搜索
                          </span>
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <kbd className="ws-kbd">↑↓←→</kbd>导航
                          </span>
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <kbd className="ws-kbd">Enter</kbd>打开
                          </span>
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <kbd className="ws-kbd">C</kbd>复制
                          </span>
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <kbd className="ws-kbd">D</kbd>凭据
                          </span>
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <kbd className="ws-kbd">0-9</kbd>分类
                          </span>
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <kbd className="ws-kbd">Esc</kbd>关闭
                          </span>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0 tabular-nums">
                          <span>{getCategoryDisplayName(selectedCategory)}</span>
                          <span className="opacity-40">·</span>
                          <span>{filteredItems.length} 项</span>
                        </div>
                      </footer>
                    )}
                  </>
                ) : (
                  /* 未配置引导态 */
                  <div className="flex-1 flex flex-col items-center justify-center p-8 text-center relative">
                    {!isMobile && (
                      <button
                        type="button"
                        onClick={onClose}
                        className="absolute top-3.5 right-5 w-8 h-8 rounded-lg acrylic-btn flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                        title="关闭 (Esc)"
                      >
                        <CloseIcon className="w-4 h-4" />
                      </button>
                    )}
                    <div className="w-16 h-16 rounded-2xl bg-blue-500/12 dark:bg-blue-400/15 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 mb-5">
                      <WorkspaceLogoIcon className="w-8 h-8" />
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-2">
                      连接工作空间数据源
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 max-w-sm mb-6 leading-relaxed">
                      绑定您的 Notion 数据库后，即可在此统一检索工作链接、常用工具与账号凭据。
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowSettings(true)}
                      className="h-9 px-5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-medium hover:opacity-90 transition-opacity shadow-sm"
                    >
                      开始配置数据源
                    </button>
                  </div>
                )}

                {/* 全局统一复制轻提示 */}
                <AnimatePresence>
                  {copyToast && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.96 }}
                      transition={{ duration: 0.15 }}
                      className="pointer-events-none absolute bottom-12 right-5 z-30 acrylic-elevated px-3.5 py-2 rounded-xl flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-100"
                    >
                      <span className="w-4 h-4 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center flex-shrink-0">
                        <CheckIcon className="w-3 h-3" />
                      </span>
                      <span className="max-w-[260px] truncate">{copyToast}</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </main>
            </motion.div>
          </div>
      )}
    </AnimatePresence>
  );
}

const WorkspaceModal = memo(WorkspaceModalComponent);
export default WorkspaceModal;
