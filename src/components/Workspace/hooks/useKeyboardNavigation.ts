import { useEffect, useCallback } from 'react';
import { useWorkspace } from '@/contexts/WorkspaceContext';

interface UseKeyboardNavigationOptions {
  isEnabled?: boolean;
  onEscape?: () => void;
}

export function useKeyboardNavigation({
  isEnabled = true,
  onEscape,
}: UseKeyboardNavigationOptions = {}) {
  const {
    filteredItems,
    focusedItemIndex,
    setFocusedItemIndex,
    openItem,
    copyItemUrl,
    expandedCredentialId,
    toggleCredentialExpanded,
    selectedCategory,
    setSelectedCategory,
    categories,
    searchQuery,
    setSearchQuery,
  } = useWorkspace();

  const FOCUS_STATES = {
    CATEGORIES: 'categories',
    SEARCH: 'search',
    VIEW_SWITCHER: 'view-switcher',
    ITEMS: 'items',
  };

  const getCurrentFocusState = () => {
    const activeElement = document.activeElement;

    if (activeElement?.closest('.category-tabs')) {
      return FOCUS_STATES.CATEGORIES;
    }
    if (activeElement?.closest('.view-switcher')) {
      return FOCUS_STATES.VIEW_SWITCHER;
    }
    if (activeElement?.closest('.search-bar') || activeElement?.tagName === 'INPUT') {
      return FOCUS_STATES.SEARCH;
    }
    if (focusedItemIndex >= 0) {
      return FOCUS_STATES.ITEMS;
    }

    return null;
  };

  const focusToCategory = (categoryIndex: number) => {
    const categoryButtons = document.querySelectorAll('.category-tab-button');
    (categoryButtons[categoryIndex] as HTMLElement | undefined)?.focus();
  };

  const focusToSearch = () => {
    const searchInput = document.querySelector('.search-bar input') as HTMLInputElement | null;
    searchInput?.focus();
  };

  // 动态读取 .ws-card-grid 真实渲染列数，适配分栏侧边栏与任意窗口宽度
  const getGridCols = () => {
    const gridEl = document.querySelector('.ws-card-grid');
    if (gridEl) {
      const colsStr = window.getComputedStyle(gridEl).gridTemplateColumns;
      if (colsStr && colsStr !== 'none') {
        const count = colsStr.trim().split(/\s+/).length;
        if (count > 0) return count;
      }
    }
    const width = window.innerWidth;
    if (width >= 1024) return 3;
    if (width >= 640) return 2;
    return 1;
  };

  const getCurrentView = () => {
    return document.querySelector('.list-view') ? 'list' : 'card';
  };

  const getListNavigationIndex = (currentIndex: number, direction: 'up' | 'down') => {
    if (direction === 'up') return Math.max(0, currentIndex - 1);
    return Math.min(filteredItems.length - 1, currentIndex + 1);
  };

  const getGridNavigationIndex = (
    currentIndex: number,
    direction: 'up' | 'down' | 'left' | 'right'
  ) => {
    const cols = getGridCols();
    const row = Math.floor(currentIndex / cols);
    const col = currentIndex % cols;

    switch (direction) {
      case 'up':
        return row > 0 ? (row - 1) * cols + col : -1;
      case 'down': {
        const nextRowIndex = (row + 1) * cols + col;
        return nextRowIndex < filteredItems.length ? nextRowIndex : currentIndex;
      }
      case 'left':
        return col > 0 ? currentIndex - 1 : currentIndex;
      case 'right':
        return col < cols - 1 && currentIndex + 1 < filteredItems.length
          ? currentIndex + 1
          : currentIndex;
      default:
        return currentIndex;
    }
  };

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!isEnabled) return;

      const currentFocusState = getCurrentFocusState();
      const activeElement = document.activeElement;
      const isTextInput = Boolean(
        activeElement &&
          (activeElement.tagName === 'INPUT' ||
            activeElement.tagName === 'TEXTAREA' ||
            (activeElement as HTMLElement).isContentEditable)
      );

      // 左右键导航
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (
          currentFocusState === FOCUS_STATES.SEARCH ||
          currentFocusState === FOCUS_STATES.CATEGORIES ||
          currentFocusState === FOCUS_STATES.VIEW_SWITCHER
        ) {
          return;
        }

        if (currentFocusState === FOCUS_STATES.ITEMS && getCurrentView() === 'card') {
          e.preventDefault();
          const dir = e.key === 'ArrowLeft' ? 'left' : 'right';
          setFocusedItemIndex(getGridNavigationIndex(focusedItemIndex, dir));
        }
        return;
      }

      switch (e.key) {
        case 'ArrowDown':
          if (currentFocusState === FOCUS_STATES.CATEGORIES) {
            e.preventDefault();
            focusToSearch();
          } else if (
            currentFocusState === FOCUS_STATES.SEARCH ||
            currentFocusState === FOCUS_STATES.VIEW_SWITCHER
          ) {
            e.preventDefault();
            if (currentFocusState === FOCUS_STATES.SEARCH) {
              const searchInput = document.querySelector('.search-bar input') as HTMLInputElement | null;
              searchInput?.blur();
            }
            if (filteredItems.length > 0) {
              setFocusedItemIndex(0);
            }
          } else if (currentFocusState === FOCUS_STATES.ITEMS) {
            e.preventDefault();
            if (getCurrentView() === 'list') {
              setFocusedItemIndex(getListNavigationIndex(focusedItemIndex, 'down'));
            } else {
              setFocusedItemIndex(getGridNavigationIndex(focusedItemIndex, 'down'));
            }
          }
          break;

        case 'ArrowUp':
          if (currentFocusState === FOCUS_STATES.SEARCH) {
            e.preventDefault();
            const currentCategoryIndex = categories.findIndex(
              (cat) => cat.name === selectedCategory
            );
            focusToCategory(currentCategoryIndex >= 0 ? currentCategoryIndex : 0);
          } else if (currentFocusState === FOCUS_STATES.ITEMS) {
            e.preventDefault();
            if (getCurrentView() === 'list') {
              if (focusedItemIndex === 0) {
                focusToSearch();
                setFocusedItemIndex(-1);
              } else {
                setFocusedItemIndex(getListNavigationIndex(focusedItemIndex, 'up'));
              }
            } else {
              const newIndex = getGridNavigationIndex(focusedItemIndex, 'up');
              if (newIndex === -1) {
                focusToSearch();
                setFocusedItemIndex(-1);
              } else {
                setFocusedItemIndex(newIndex);
              }
            }
          }
          break;

        case 'Enter':
          if (currentFocusState === FOCUS_STATES.ITEMS && focusedItemIndex >= 0) {
            const target = filteredItems[focusedItemIndex];
            if (target) {
              e.preventDefault();
              openItem(target);
            }
          }
          break;

        case 'c':
        case 'C':
          if (
            !isTextInput &&
            !e.ctrlKey &&
            !e.metaKey &&
            !e.altKey &&
            currentFocusState === FOCUS_STATES.ITEMS &&
            focusedItemIndex >= 0
          ) {
            const target = filteredItems[focusedItemIndex];
            if (target) {
              e.preventDefault();
              copyItemUrl(target);
            }
          }
          break;

        case 'd':
        case 'D':
          if (!isTextInput && !e.ctrlKey && !e.metaKey && currentFocusState === FOCUS_STATES.ITEMS && focusedItemIndex >= 0) {
            const target = filteredItems[focusedItemIndex];
            if (target && (target.username || target.password)) {
              e.preventDefault();
              toggleCredentialExpanded(target.id);
            }
          }
          break;

        case ' ':
          if (
            currentFocusState !== FOCUS_STATES.SEARCH &&
            !activeElement?.tagName.match(/INPUT|TEXTAREA|BUTTON/)
          ) {
            e.preventDefault();
            focusToSearch();
          }
          break;

        case 'Escape':
          e.preventDefault();
          if (expandedCredentialId) {
            toggleCredentialExpanded(null);
          } else if (searchQuery) {
            setSearchQuery('');
          } else if (focusedItemIndex >= 0) {
            setFocusedItemIndex(-1);
          } else if (onEscape) {
            onEscape();
          }
          break;

        default:
          if (/^[0-9]$/.test(e.key) && !isTextInput) {
            e.preventDefault();
            const num = parseInt(e.key, 10);
            const targetIndex = num === 0 ? 0 : num;

            if (targetIndex < categories.length) {
              setSelectedCategory(categories[targetIndex].name);
              const categoryButton = document.querySelectorAll('.category-tab-button')[targetIndex];
              (categoryButton as HTMLElement | undefined)?.focus();
            }
          }
          break;
      }
    },
    [
      isEnabled,
      filteredItems,
      focusedItemIndex,
      setFocusedItemIndex,
      openItem,
      copyItemUrl,
      expandedCredentialId,
      toggleCredentialExpanded,
      selectedCategory,
      setSelectedCategory,
      categories,
      searchQuery,
      setSearchQuery,
      onEscape,
    ]
  );

  useEffect(() => {
    if (!isEnabled) return;
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isEnabled, handleKeyDown]);

  return {
    focusToSearch,
    focusToCategory,
    getCurrentFocusState,
  };
}
