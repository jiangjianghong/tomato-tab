import { memo } from 'react';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import WorkspaceCard from './WorkspaceCard';
import LoadingSpinner from '../LoadingSpinner';
import { AlertCircleIcon, SearchIcon, InboxIcon } from '../WorkspaceIcons';

interface CardViewProps {
  className?: string;
}

function CardViewComponent({ className = '' }: CardViewProps) {
  const {
    filteredItems,
    isLoading,
    error,
    focusedItemIndex,
    searchQuery,
    onlyWithCredentials,
    selectedCategory,
    clearFilters,
    expandedCredentialId,
  } = useWorkspace();

  const { isMobile } = useResponsiveLayout();
  const hasFilter = Boolean(searchQuery.trim() || onlyWithCredentials || selectedCategory !== 'all');

  if (isLoading) {
    return (
      <div className={`card-view h-full flex items-center justify-center ${className}`}>
        <LoadingSpinner message="正在同步工作空间数据..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className={`card-view h-full flex flex-col items-center justify-center px-6 text-center ${className}`}>
        <div className="w-12 h-12 rounded-xl bg-red-500/12 border border-red-400/25 flex items-center justify-center mb-3 text-red-500 dark:text-red-400">
          <AlertCircleIcon className="w-5 h-5" />
        </div>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">同步失败</h3>
        <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md leading-relaxed">{error}</p>
      </div>
    );
  }

  if (filteredItems.length === 0) {
    return (
      <div className={`card-view h-full flex flex-col items-center justify-center px-6 text-center ${className}`}>
        <div className="w-12 h-12 rounded-xl acrylic-subpanel flex items-center justify-center mb-3 text-slate-400 dark:text-slate-500">
          {hasFilter ? <SearchIcon className="w-5 h-5" /> : <InboxIcon className="w-5 h-5" />}
        </div>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
          {hasFilter ? '没有找到匹配的链接' : '工作空间暂无链接'}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
          {searchQuery
            ? `未找到包含「${searchQuery}」的条目，可尝试更换关键词或清除筛选条件。`
            : hasFilter
              ? '当前筛选条件下没有匹配条目。'
              : '请先在数据源设置中同步您的 Notion 数据库。'}
        </p>
        {hasFilter && (
          <button
            type="button"
            onClick={clearFilters}
            className="mt-4 h-8 px-3.5 acrylic-btn rounded-lg text-xs font-medium text-blue-600 dark:text-blue-400"
          >
            重置全部筛选
          </button>
        )}
      </div>
    );
  }

  const gridClass = isMobile
    ? 'ws-card-grid grid grid-cols-1 sm:grid-cols-2 gap-2.5'
    : 'ws-card-grid grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3';

  return (
    <div className={`card-view h-full flex flex-col select-none ${className}`}>
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden ws-scroll">
        <div className={isMobile ? 'p-2.5 pb-6' : 'px-5 py-4 pb-6'}>
          <div className={gridClass}>
            {filteredItems.map((item, index) => (
              <WorkspaceCard
                key={item.id}
                item={item}
                index={index}
                isFocused={focusedItemIndex === index}
                isCredExpanded={expandedCredentialId === item.id}
                searchQuery={searchQuery}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const CardView = memo(CardViewComponent);
export default CardView;
