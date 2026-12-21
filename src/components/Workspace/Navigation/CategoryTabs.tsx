import { memo, useRef, useEffect, useState } from 'react';
import { LayoutGroup, motion } from 'framer-motion';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { CategoryIcon, KeyIcon, getCategoryDisplayName } from '../WorkspaceIcons';
import { useMotionPresets } from '@/lib/motionPresets';

interface CategoryTabsProps {
  className?: string;
  variant?: 'sidebar' | 'horizontal';
  onSelect?: () => void;
}

function CategoryTabsComponent({
  className = '',
  variant = 'horizontal',
  onSelect,
}: CategoryTabsProps) {
  const {
    categories,
    selectedCategory,
    setSelectedCategory,
    setFocusedItemIndex,
    onlyWithCredentials,
    setOnlyWithCredentials,
    credentialCount,
  } = useWorkspace();

  const [activeIndex, setActiveIndex] = useState(0);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const { indicatorTransition } = useMotionPresets();

  useEffect(() => {
    const index = categories.findIndex((cat) => cat.name === selectedCategory);
    if (index >= 0) {
      setActiveIndex(index);
    }
  }, [selectedCategory, categories]);

  const handleCategoryClick = (categoryName: string, index: number) => {
    setSelectedCategory(categoryName);
    setActiveIndex(index);
    setFocusedItemIndex(-1);
    onSelect?.();
  };

  const handleButtonKeyDown = (e: React.KeyboardEvent, index: number) => {
    const isSidebar = variant === 'sidebar';
    const prevKey = isSidebar ? 'ArrowUp' : 'ArrowLeft';
    const nextKey = isSidebar ? 'ArrowDown' : 'ArrowRight';

    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleCategoryClick(categories[index].name, index);
      return;
    }

    if (e.key === prevKey) {
      e.preventDefault();
      e.stopPropagation();
      if (index > 0) {
        const nextIdx = index - 1;
        setSelectedCategory(categories[nextIdx].name);
        setActiveIndex(nextIdx);
        setFocusedItemIndex(-1);
        buttonRefs.current[nextIdx]?.focus();
      }
      return;
    }

    if (e.key === nextKey) {
      e.preventDefault();
      e.stopPropagation();
      if (index < categories.length - 1) {
        const nextIdx = index + 1;
        setSelectedCategory(categories[nextIdx].name);
        setActiveIndex(nextIdx);
        setFocusedItemIndex(-1);
        buttonRefs.current[nextIdx]?.focus();
      }
      return;
    }

    if (e.key === 'ArrowRight' && isSidebar) {
      e.preventDefault();
      e.stopPropagation();
      const searchInput = document.querySelector('.search-bar input') as HTMLElement | null;
      searchInput?.focus();
    } else if (e.key === 'ArrowDown' && !isSidebar) {
      e.preventDefault();
      e.stopPropagation();
      const searchInput = document.querySelector('.search-bar input') as HTMLElement | null;
      searchInput?.focus();
    }
  };

  if (variant === 'sidebar') {
    return (
      <LayoutGroup id="workspace-sidebar-tabs">
        <nav className={`category-tabs select-none ${className}`} aria-label="分类导航">
          <div className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 tracking-wide">
            分类目录
          </div>
          <div className="space-y-0.5">
            {categories.map((category, index) => {
              const isActive = activeIndex === index;
              const displayName = getCategoryDisplayName(category.name);

              return (
                <button
                  key={category.name}
                  type="button"
                  ref={(el) => {
                    buttonRefs.current[index] = el;
                  }}
                  onClick={() => handleCategoryClick(category.name, index)}
                  onKeyDown={(e) => handleButtonKeyDown(e, index)}
                  className={`category-tab-button relative w-full h-9 pl-3.5 pr-2.5 rounded-xl flex items-center justify-between gap-2 text-[13px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                    isActive
                      ? 'text-slate-900 dark:text-white font-medium'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/50 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white'
                  }`}
                  tabIndex={0}
                >
                  {isActive && (
                    <motion.span
                      layoutId="ws-cat-pill"
                      transition={indicatorTransition}
                      className="absolute inset-0 rounded-xl bg-white/80 dark:bg-white/[0.11] border border-slate-900/[0.06] dark:border-white/[0.10] shadow-xs pointer-events-none"
                      aria-hidden="true"
                    />
                  )}
                  {isActive && (
                    <motion.span
                      layoutId="ws-cat-indicator"
                      transition={indicatorTransition}
                      className="ws-nav-indicator z-[1] pointer-events-none"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-[1] flex items-center gap-2.5 min-w-0">
                    <CategoryIcon
                      name={category.name}
                      className={`w-4 h-4 flex-shrink-0 ${
                        isActive
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-slate-400 dark:text-slate-400'
                      }`}
                    />
                    <span className="truncate">{displayName}</span>
                  </span>
                  <span
                    className={`relative z-[1] text-[11px] tabular-nums px-1.5 py-0.5 rounded-md flex-shrink-0 ${
                      isActive
                        ? 'bg-blue-500/12 text-blue-700 dark:bg-blue-400/18 dark:text-blue-300 font-medium'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {category.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 快捷筛选：仅看含登录凭据 */}
          {credentialCount > 0 && (
            <div className="mt-4 pt-3.5 border-t border-slate-900/[0.06] dark:border-white/[0.07]">
              <div className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 tracking-wide">
                快捷筛选
              </div>
              <button
                type="button"
                onClick={() => {
                  setOnlyWithCredentials(!onlyWithCredentials);
                  setFocusedItemIndex(-1);
                  onSelect?.();
                }}
                aria-pressed={onlyWithCredentials}
                className={`relative w-full h-9 pl-3.5 pr-2.5 rounded-xl flex items-center justify-between gap-2 text-[13px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                  onlyWithCredentials
                    ? 'bg-emerald-500/12 dark:bg-emerald-400/15 text-emerald-800 dark:text-emerald-200 font-medium border border-emerald-500/25 dark:border-emerald-400/25'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/50 dark:hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <KeyIcon
                    className={`w-4 h-4 flex-shrink-0 ${
                      onlyWithCredentials
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-400'
                    }`}
                  />
                  <span className="truncate">含登录凭据</span>
                </span>
                <span
                  className={`text-[11px] tabular-nums px-1.5 py-0.5 rounded-md flex-shrink-0 ${
                    onlyWithCredentials
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-medium'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {credentialCount}
                </span>
              </button>
            </div>
          )}
        </nav>
      </LayoutGroup>
    );
  }

  return (
    <LayoutGroup id="workspace-mobile-tabs">
      <nav className={`category-tabs select-none ${className}`} aria-label="分类导航">
        <motion.div
          layoutScroll
          className="flex items-center overflow-x-auto gap-1.5 px-3 py-2 scrollbar-hide"
        >
          {categories.map((category, index) => {
            const isActive = activeIndex === index;
            const displayName = getCategoryDisplayName(category.name);

            return (
              <button
                key={category.name}
                type="button"
                ref={(el) => {
                  buttonRefs.current[index] = el;
                }}
                onClick={() => handleCategoryClick(category.name, index)}
                onKeyDown={(e) => handleButtonKeyDown(e, index)}
                className={`relative category-tab-button flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium flex-shrink-0 transition-colors focus:outline-none ${
                  isActive
                    ? 'text-blue-700 dark:text-blue-300'
                    : 'acrylic-btn text-slate-600 dark:text-slate-300'
                }`}
                tabIndex={0}
              >
                {isActive && (
                  <motion.span
                    layoutId="ws-cat-pill-mobile"
                    transition={indicatorTransition}
                    className="absolute inset-0 rounded-lg bg-white/85 dark:bg-white/[0.14] border border-blue-500/30 shadow-xs pointer-events-none"
                    aria-hidden="true"
                  />
                )}
                <CategoryIcon name={category.name} className="relative z-[1] w-3.5 h-3.5 flex-shrink-0" />
                <span className="relative z-[1] whitespace-nowrap">{displayName}</span>
                <span className="relative z-[1] text-[11px] opacity-70 tabular-nums">{category.count}</span>
              </button>
            );
          })}

          {credentialCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setOnlyWithCredentials(!onlyWithCredentials);
                setFocusedItemIndex(-1);
              }}
              aria-pressed={onlyWithCredentials}
              className={`flex items-center gap-1 h-8 px-2.5 rounded-lg text-xs font-medium flex-shrink-0 transition-colors ${
                onlyWithCredentials
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                  : 'acrylic-btn text-slate-600 dark:text-slate-300'
              }`}
            >
              <KeyIcon className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="whitespace-nowrap">凭据</span>
              <span className="text-[11px] opacity-70 tabular-nums">{credentialCount}</span>
            </button>
          )}
        </motion.div>
      </nav>
    </LayoutGroup>
  );
}

const CategoryTabs = memo(CategoryTabsComponent);
export default CategoryTabs;
