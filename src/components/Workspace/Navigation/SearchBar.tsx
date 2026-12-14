import { memo, useRef, useEffect } from 'react';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { SearchIcon, CloseIcon } from '../WorkspaceIcons';

interface SearchBarProps {
  className?: string;
  placeholder?: string;
}

function SearchBarComponent({
  className = '',
  placeholder = '搜索工作空间...',
}: SearchBarProps) {
  const {
    searchQuery,
    setSearchQuery,
    setFocusedItemIndex,
    filteredItems,
    openItem,
  } = useWorkspace();

  const inputRef = useRef<HTMLInputElement>(null);

  // 打开工作空间后快速自动聚焦
  useEffect(() => {
    const timer = setTimeout(() => {
      const workspaceModal = document.querySelector('[data-workspace-modal]');
      if (workspaceModal && inputRef.current) {
        inputRef.current.focus({ preventScroll: true });
      }
    }, 140);

    return () => clearTimeout(timer);
  }, []);

  // 全局 Space 键快速聚焦搜索框
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && e.target !== inputRef.current) {
        const activeElement = document.activeElement;
        const isInInput =
          activeElement &&
          (activeElement.tagName === 'INPUT' ||
            activeElement.tagName === 'TEXTAREA' ||
            activeElement.tagName === 'BUTTON' ||
            (activeElement as HTMLElement).isContentEditable);

        if (!isInInput) {
          e.preventDefault();
          inputRef.current?.focus();
        }
      }
    };

    document.addEventListener('keydown', handleGlobalKeyDown);
    return () => document.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const handleInputChange = (value: string) => {
    setSearchQuery(value);
    setFocusedItemIndex(-1);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    switch (e.key) {
      case 'Escape':
        if (searchQuery) {
          e.preventDefault();
          e.stopPropagation();
          setSearchQuery('');
        } else {
          inputRef.current?.blur();
        }
        break;
      case 'ArrowDown':
        if (filteredItems.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          inputRef.current?.blur();
          setFocusedItemIndex(0);
        }
        break;
      case 'Enter':
        if (searchQuery.trim() && filteredItems.length > 0) {
          e.preventDefault();
          openItem(filteredItems[0]);
        }
        break;
      case 'ArrowRight': {
        const input = inputRef.current;
        if (input && input.selectionStart === input.value.length) {
          const viewSwitcherButton = document.querySelector('.view-switcher-button') as HTMLElement | null;
          if (viewSwitcherButton) {
            e.preventDefault();
            viewSwitcherButton.focus();
          }
        }
        break;
      }
    }
  };

  const clearSearch = () => {
    setSearchQuery('');
    setFocusedItemIndex(-1);
    inputRef.current?.focus();
  };

  return (
    <div className={`search-bar relative ${className}`}>
      <div className="relative flex items-center">
        <SearchIcon className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 pointer-events-none" />

        <input
          ref={inputRef}
          type="text"
          value={searchQuery}
          onChange={(e) => handleInputChange(e.target.value)}
          onKeyDown={handleInputKeyDown}
          placeholder={placeholder}
          aria-label="搜索工作空间链接"
          className="w-full h-9 pl-9 pr-9 md:pr-14 rounded-xl text-sm acrylic-input focus:outline-none text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500"
        />

        {searchQuery ? (
          <button
            type="button"
            onClick={clearSearch}
            className="absolute right-2 w-6 h-6 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 rounded-lg transition-colors"
            title="清除搜索 (Esc)"
            aria-label="清除搜索"
          >
            <CloseIcon className="w-3.5 h-3.5" />
          </button>
        ) : (
          <kbd className="ws-kbd hidden md:inline-flex absolute right-2.5 pointer-events-none">
            Space
          </kbd>
        )}
      </div>
    </div>
  );
}

const SearchBar = memo(SearchBarComponent);
export default SearchBar;
