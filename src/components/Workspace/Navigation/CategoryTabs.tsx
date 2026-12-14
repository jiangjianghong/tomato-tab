import { motion } from 'framer-motion';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { useRef, useEffect, useState } from 'react';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

interface CategoryTabsProps {
  className?: string;
}

export default function CategoryTabs({ className = '' }: CategoryTabsProps) {
  const {
    categories,
    selectedCategory,
    setSelectedCategory,
    setFocusedItemIndex
  } = useWorkspace();

  const { isMobile } = useResponsiveLayout();
  const [activeIndex, setActiveIndex] = useState(0);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // 更新激活索引
  useEffect(() => {
    const index = categories.findIndex(cat => cat.name === selectedCategory);
    if (index >= 0) {
      setActiveIndex(index);
    }
  }, [selectedCategory, categories]);

  const handleCategoryClick = (categoryName: string, index: number) => {
    setSelectedCategory(categoryName);
    setActiveIndex(index);
    setFocusedItemIndex(-1); // 重置焦点
  };

  const handleButtonKeyDown = (e: React.KeyboardEvent, index: number) => {
    switch (e.key) {
      case 'Enter':
      case ' ':
        e.preventDefault();
        handleCategoryClick(categories[index].name, index);
        break;
      case 'ArrowLeft':
        e.preventDefault();
        e.stopPropagation();
        // 移动到前一个分类，第一个不循环
        if (activeIndex > 0) {
          const newIndex = activeIndex - 1;
          setSelectedCategory(categories[newIndex].name);
          setActiveIndex(newIndex);
          setFocusedItemIndex(-1);
          // Focus the previous button
          setTimeout(() => {
            buttonRefs.current[newIndex]?.focus();
          }, 0);
        }
        break;
      case 'ArrowRight':
        e.preventDefault();
        e.stopPropagation();
        // 移动到下一个分类，最后一个不循环
        if (activeIndex < categories.length - 1) {
          const newIndex = activeIndex + 1;
          setSelectedCategory(categories[newIndex].name);
          setActiveIndex(newIndex);
          setFocusedItemIndex(-1);
          // Focus the next button
          setTimeout(() => {
            buttonRefs.current[newIndex]?.focus();
          }, 0);
        }
        break;
      case 'ArrowDown':
        e.preventDefault();
        e.stopPropagation();
        // 下移到搜索框
        const searchInput = document.querySelector('.search-bar input');
        if (searchInput) {
          (searchInput as HTMLElement).focus();
        }
        break;
    }
  };

  return (
    <div className={`category-tabs ${className}`}>
      <div
        className={`
          ${isMobile
            ? 'flex overflow-x-auto gap-1.5 px-3 py-2 scrollbar-hide'
            : 'flex flex-wrap gap-2 p-4'
          }
          bg-transparent border-b border-white/30 dark:border-white/10 select-none
        `}
        style={{ userSelect: 'none' }}
      >
        {categories.map((category, index) => {
          const isActive = activeIndex === index;
          const displayName = category.name === 'all' ? '全部' : category.name;

          return (
            <motion.button
              key={category.name}
              ref={el => buttonRefs.current[index] = el}
              onClick={() => handleCategoryClick(category.name, index)}
              onKeyDown={(e) => handleButtonKeyDown(e, index)}
              className={`category-tab-button relative flex items-center gap-1.5 ${isMobile ? 'px-2.5 py-1.5 flex-shrink-0' : 'px-3 py-2'} rounded-xl font-medium transition-all duration-200 focus:outline-none overflow-hidden
                ${isActive ? 'ring-2 ring-blue-300 ring-offset-1' : ''}
              `}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              tabIndex={0}
            >
              {/* 滑动背景 - 仅在选中时显示 */}
              {isActive && (
                <motion.div
                  className="absolute inset-0 bg-gradient-to-r from-blue-500 to-blue-600 rounded-xl"
                  layoutId="activeTab"
                  initial={false}
                  transition={{
                    type: "spring",
                    stiffness: 150,
                    damping: 25,
                    mass: 1
                  }}
                />
              )}

              {/* 内容层 - 始终在最上层 */}
              <div className={`relative z-10 flex items-center gap-1.5 ${isActive ? 'text-white' : 'text-slate-700 dark:text-slate-200'}`}>
                <span className={isMobile ? 'text-sm' : 'text-base'}>{category.icon}</span>
                <span className={`${isMobile ? 'text-xs' : 'text-sm'} font-medium whitespace-nowrap`}>{displayName}</span>
                <span
                  className={`
                    inline-flex items-center justify-center ${isMobile ? 'min-w-[16px] h-4 px-1 text-[10px]' : 'min-w-[20px] h-5 px-1.5 text-xs'} font-bold rounded-full
                    ${isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-900/5 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                    }
                  `}
                >
                  {category.count}
                </span>
              </div>

              {/* 非激活状态的背景 */}
              {!isActive && (
                <div className="absolute inset-0 acrylic-btn rounded-xl" />
              )}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}