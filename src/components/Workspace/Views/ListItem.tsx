import { memo, useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useWorkspace, WorkspaceItem } from '@/contexts/WorkspaceContext';
import { EASE_EXIT, EASE_FLUENT } from '@/lib/motionPresets';
import { WorkspaceFavicon, extractHostname } from '../WorkspaceFavicon';
import {
  CategoryIcon,
  getCategoryDisplayName,
  highlightMatch,
  KeyIcon,
  CopyIcon,
  CheckIcon,
  ExternalLinkIcon,
  UserIcon,
  EyeIcon,
  EyeOffIcon,
} from '../WorkspaceIcons';

interface ListItemProps {
  item: WorkspaceItem;
  index: number;
  isFocused: boolean;
  isCredExpanded: boolean;
  searchQuery?: string;
}

function getCategoryPillClass(category: string): string {
  if (category === '工作链接') {
    return 'bg-blue-500/10 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300 border-blue-500/15 dark:border-blue-400/20';
  }
  if (category === '工具链接') {
    return 'bg-amber-500/10 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300 border-amber-500/15 dark:border-amber-400/20';
  }
  return 'bg-slate-500/10 text-slate-600 dark:bg-white/[0.08] dark:text-slate-300 border-slate-900/[0.06] dark:border-white/[0.1]';
}

function ListItemComponent({
  item,
  index,
  isFocused,
  isCredExpanded,
  searchQuery = '',
}: ListItemProps) {
  const {
    openItem,
    copyItemUrl,
    copyItemCredentials,
    setFocusedItemIndex,
    toggleCredentialExpanded,
  } = useWorkspace();

  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedField, setCopiedField] = useState<'username' | 'password' | null>(null);
  const [showPlainPassword, setShowPlainPassword] = useState(false);
  const itemRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isFocused && itemRef.current) {
      itemRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [isFocused]);

  useEffect(() => {
    if (!isCredExpanded) {
      setShowPlainPassword(false);
    }
  }, [isCredExpanded]);

  const hasCredentials = Boolean(item.username || item.password);
  const hostname = extractHostname(item.url);

  const handleCopyUrl = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await copyItemUrl(item);
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 1400);
  };

  const handleCopyCred = async (e: React.MouseEvent, type: 'username' | 'password') => {
    e.stopPropagation();
    await copyItemCredentials(item, type);
    setCopiedField(type);
    window.setTimeout(() => setCopiedField(null), 1400);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case 'Enter':
        e.preventDefault();
        openItem(item);
        break;
      case 'c':
      case 'C':
        if (!e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          copyItemUrl(item);
          setCopiedUrl(true);
          window.setTimeout(() => setCopiedUrl(false), 1400);
        }
        break;
      case 'd':
      case 'D':
      case ' ':
        if (hasCredentials) {
          e.preventDefault();
          toggleCredentialExpanded(item.id);
        }
        break;
    }
  };

  return (
    <div
      ref={itemRef}
      data-acrylic-specular=""
      onClick={() => {
        setFocusedItemIndex(index);
        openItem(item);
      }}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      className={`ws-row-perf group relative overflow-hidden rounded-xl px-3.5 py-2.5 cursor-pointer transition-colors duration-150 focus:outline-none border ${
        isFocused
          ? 'bg-white/90 dark:bg-white/[0.12] border-blue-500/60 dark:border-blue-400/60 ring-2 ring-blue-500/25'
          : 'ws-item-surface'
      }`}
    >
      {/* 主内容行 */}
      <div className="flex items-center gap-3 min-w-0">
        {/* 1. 站点图标 */}
        <WorkspaceFavicon url={item.url} title={item.title} size="md" />

        {/* 2. 主信息列 */}
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2 min-w-0">
            <h3 className="text-[13.5px] font-medium text-slate-900 dark:text-slate-100 truncate">
              {highlightMatch(item.title, searchQuery)}
            </h3>
            {hostname && (
              <span className="hidden sm:inline text-[11.5px] font-mono text-slate-400 dark:text-slate-500 truncate flex-shrink-0 max-w-[240px]">
                {highlightMatch(hostname, searchQuery)}
              </span>
            )}
          </div>

          {item.description ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 leading-snug">
              {highlightMatch(item.description, searchQuery)}
            </p>
          ) : (
            hostname && (
              <p className="sm:hidden text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate mt-0.5">
                {highlightMatch(hostname, searchQuery)}
              </p>
            )
          )}
        </div>

        {/* 3. 元信息列：分类标签 + 凭据胶囊 */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {hasCredentials && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleCredentialExpanded(item.id);
              }}
              className={`h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                isCredExpanded
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/15 hover:bg-emerald-500/18'
              }`}
              title="展开/收起登录凭据 (D)"
            >
              <KeyIcon className="w-3 h-3" />
              <span className="hidden md:inline">凭据</span>
            </button>
          )}

          <span
            className={`h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 ${getCategoryPillClass(
              item.category
            )}`}
          >
            <CategoryIcon name={item.category} className="w-3 h-3 flex-shrink-0" />
            <span className="hidden sm:inline">{getCategoryDisplayName(item.category)}</span>
          </span>
        </div>

        {/* 4. 快捷操作列 */}
        <div className="flex items-center gap-1 flex-shrink-0 opacity-65 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={handleCopyUrl}
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
              copiedUrl
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.09]'
            }`}
            title="复制链接 (C)"
            aria-label="复制链接"
          >
            {copiedUrl ? <CheckIcon className="w-3.5 h-3.5" /> : <CopyIcon className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openItem(item);
            }}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-500/10 transition-colors"
            title="在新标签页打开 (Enter)"
            aria-label="打开链接"
          >
            <ExternalLinkIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 行内凭据抽屉 */}
      <AnimatePresence initial={false}>
        {isCredExpanded && hasCredentials && (
          <motion.div
            key="cred-drawer"
            initial={{ opacity: 0, height: 0 }}
            animate={{
              opacity: 1,
              height: 'auto',
              transition: { duration: 0.18, ease: EASE_FLUENT },
            }}
            exit={{
              opacity: 0,
              height: 0,
              transition: { duration: 0.14, ease: EASE_EXIT },
            }}
            onClick={(e) => e.stopPropagation()}
            className="overflow-hidden"
          >
            <div className="mt-2.5 pt-2.5 border-t border-slate-900/[0.06] dark:border-white/[0.08] flex flex-wrap items-center gap-2.5 pl-12">
          {item.username && (
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.06] border border-slate-900/[0.06] dark:border-white/[0.08] max-w-full">
              <UserIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 flex-shrink-0" />
              <span className="text-[11px] text-slate-500 dark:text-slate-400 flex-shrink-0">账号</span>
              <code className="text-xs font-mono text-slate-800 dark:text-slate-100 select-text truncate max-w-[200px]">
                {item.username}
              </code>
              <button
                type="button"
                onClick={(e) => handleCopyCred(e, 'username')}
                className={`p-1 rounded transition-colors ${
                  copiedField === 'username'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-400 hover:text-slate-800 dark:hover:text-white'
                }`}
                title="复制账号"
              >
                {copiedField === 'username' ? (
                  <CheckIcon className="w-3.5 h-3.5" />
                ) : (
                  <CopyIcon className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          )}

          {item.password && (
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.06] border border-slate-900/[0.06] dark:border-white/[0.08] max-w-full">
              <KeyIcon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
              <span className="text-[11px] text-slate-500 dark:text-slate-400 flex-shrink-0">密码</span>
              <code className="text-xs font-mono text-slate-800 dark:text-slate-100 select-text truncate max-w-[180px]">
                {showPlainPassword
                  ? item.password
                  : '•'.repeat(Math.min(item.password.length, 10))}
              </code>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowPlainPassword((prev) => !prev);
                }}
                className="p-1 rounded text-slate-400 hover:text-slate-800 dark:hover:text-white transition-colors"
                title={showPlainPassword ? '隐藏密码' : '显示密码'}
              >
                {showPlainPassword ? (
                  <EyeOffIcon className="w-3.5 h-3.5" />
                ) : (
                  <EyeIcon className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={(e) => handleCopyCred(e, 'password')}
                className={`p-1 rounded transition-colors ${
                  copiedField === 'password'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-400 hover:text-slate-800 dark:hover:text-white'
                }`}
                title="复制密码"
              >
                {copiedField === 'password' ? (
                  <CheckIcon className="w-3.5 h-3.5" />
                ) : (
                  <CopyIcon className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const ListItem = memo(ListItemComponent);
export default ListItem;
