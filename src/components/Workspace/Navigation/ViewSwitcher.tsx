import { memo, useId } from 'react';
import { motion } from 'framer-motion';
import { useWorkspace, ViewType } from '@/contexts/WorkspaceContext';
import { ListViewIcon, GridViewIcon } from '../WorkspaceIcons';
import { useMotionPresets } from '@/lib/motionPresets';

interface ViewSwitcherProps {
  className?: string;
  compact?: boolean;
}

function ViewSwitcherComponent({ className = '', compact = false }: ViewSwitcherProps) {
  const {
    viewType,
    setViewType,
    filteredItems,
    workspaceItems,
  } = useWorkspace();
  const pillId = useId();
  const { indicatorTransition } = useMotionPresets();

  const viewOptions = [
    {
      type: 'list' as ViewType,
      label: '列表',
      title: '列表视图（信息密集扫描）',
    },
    {
      type: 'card' as ViewType,
      label: '卡片',
      title: '卡片视图（Bento 网格）',
    },
  ];

  const handleKeyDown = (e: React.KeyboardEvent, action: () => void, currentIndex: number) => {
    switch (e.key) {
      case 'Enter':
      case ' ':
        e.preventDefault();
        action();
        break;
      case 'ArrowLeft':
        e.preventDefault();
        if (currentIndex === 0) {
          const searchInput = document.querySelector('.search-bar input') as HTMLElement | null;
          searchInput?.focus();
        } else {
          const buttons = document.querySelectorAll('.view-switcher-button');
          (buttons[currentIndex - 1] as HTMLElement | undefined)?.focus();
        }
        break;
      case 'ArrowRight':
        e.preventDefault();
        if (currentIndex < viewOptions.length - 1) {
          const buttons = document.querySelectorAll('.view-switcher-button');
          (buttons[currentIndex + 1] as HTMLElement | undefined)?.focus();
        }
        break;
    }
  };

  const countText =
    filteredItems.length !== workspaceItems.length
      ? `${filteredItems.length} / ${workspaceItems.length} 项`
      : `${workspaceItems.length} 项`;

  return (
    <div className={`view-switcher flex items-center gap-3 select-none ${className}`}>
      {!compact && (
        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
          {countText}
        </span>
      )}

      <div className="h-9 p-1 rounded-xl acrylic-subpanel flex items-center gap-0.5">
        {viewOptions.map((option, index) => {
          const active = viewType === option.type;
          return (
            <button
              key={option.type}
              type="button"
              onClick={() => setViewType(option.type)}
              onKeyDown={(e) => handleKeyDown(e, () => setViewType(option.type), index)}
              className={`relative view-switcher-button h-7 rounded-lg flex items-center gap-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                compact ? 'px-2' : 'px-2.5'
              } ${
                active
                  ? 'text-slate-900 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title={option.title}
              aria-pressed={active}
            >
              {active && (
                <motion.span
                  layoutId={`ws-view-pill-${pillId}`}
                  transition={indicatorTransition}
                  className="absolute inset-0 rounded-lg bg-white/90 dark:bg-white/[0.15] shadow-xs border border-slate-900/[0.06] dark:border-white/[0.12] pointer-events-none"
                  aria-hidden="true"
                />
              )}
              {option.type === 'list' ? (
                <ListViewIcon className="relative z-[1] w-3.5 h-3.5" />
              ) : (
                <GridViewIcon className="relative z-[1] w-3.5 h-3.5" />
              )}
              {!compact && <span className="relative z-[1] hidden sm:inline">{option.label}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const ViewSwitcher = memo(ViewSwitcherComponent);
export default ViewSwitcher;
