import { memo, useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useWorkspace, WorkspaceItem } from '@/contexts/WorkspaceContext';
import { EASE_EXIT, EASE_FLUENT } from '@/lib/motionPresets';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { WorkspaceFavicon, extractHostname, formatCleanUrl } from '../WorkspaceFavicon';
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
  ArrowLeftIcon,
} from '../WorkspaceIcons';

interface WorkspaceCardProps {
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

function WorkspaceCardComponent({
  item,
  index,
  isFocused,
  isCredExpanded,
  searchQuery = '',
}: WorkspaceCardProps) {
  const {
    openItem,
    copyItemUrl,
    copyItemCredentials,
    setFocusedItemIndex,
    toggleCredentialExpanded,
  } = useWorkspace();

  const { isMobile } = useResponsiveLayout();
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedField, setCopiedField] = useState<'username' | 'password' | null>(null);
  const [showPlainPassword, setShowPlainPassword] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isFocused && cardRef.current) {
      cardRef.current.scrollIntoView({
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
  const cleanUrl = formatCleanUrl(item.url);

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
      ref={cardRef}
      data-acrylic-specular=""
      onClick={() => {
        if (isCredExpanded) return;
        setFocusedItemIndex(index);
        openItem(item);
      }}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      className={`ws-card-perf group relative flex flex-col rounded-2xl p-3.5 cursor-pointer transition-colors duration-150 focus:outline-none border overflow-hidden ${
        isMobile ? 'h-[126px]' : 'h-[138px]'
      } ${
        isFocused
          ? 'bg-white/90 dark:bg-white/[0.12] border-blue-500/60 dark:border-blue-400/60 ring-2 ring-blue-500/25'
          : 'ws-item-surface'
      }`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {isCredExpanded && hasCredentials ? (
          /* ==================== 卡片内凭据速查层 ==================== */
          <motion.div
            key="cred-view"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{
              opacity: 1,
              scale: 1,
              transition: { duration: 0.15, ease: EASE_FLUENT },
            }}
            exit={{
              opacity: 0,
              scale: 0.97,
              transition: { duration: 0.1, ease: EASE_EXIT },
            }}
            onClick={(e) => e.stopPropagation()}
            className="h-full flex flex-col justify-between min-w-0 cursor-default"
          >
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-900/[0.06] dark:border-white/[0.07]">
            <div className="flex items-center gap-1.5 min-w-0">
              <KeyIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {item.title}
              </span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleCredentialExpanded(item.id);
              }}
              className="h-6 px-2 rounded-md text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.09] inline-flex items-center gap-1 flex-shrink-0 transition-colors"
            >
              <ArrowLeftIcon className="w-3 h-3" />
              <span>返回</span>
            </button>
          </div>

          <div className="space-y-1.5 my-auto">
            {item.username && (
              <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.06]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <UserIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 flex-shrink-0" />
                  <code className="text-xs font-mono text-slate-800 dark:text-slate-100 truncate select-text">
                    {item.username}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleCopyCred(e, 'username')}
                  className={`p-1 rounded flex-shrink-0 transition-colors ${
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
              <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-slate-900/[0.04] dark:bg-white/[0.06]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <KeyIcon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                  <code className="text-xs font-mono text-slate-800 dark:text-slate-100 truncate select-text">
                    {showPlainPassword
                      ? item.password
                      : '•'.repeat(Math.min(item.password.length, 10))}
                  </code>
                </div>
                <div className="flex items-center gap-0.5 flex-shrink-0">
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
              </div>
            )}
            </div>
          </motion.div>
        ) : (
          /* ==================== 默认正面卡片视图 ==================== */
          <motion.div
            key="front-view"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{
              opacity: 1,
              scale: 1,
              transition: { duration: 0.15, ease: EASE_FLUENT },
            }}
            exit={{
              opacity: 0,
              scale: 0.97,
              transition: { duration: 0.1, ease: EASE_EXIT },
            }}
            className="h-full flex flex-col min-w-0"
          >
          {/* 顶行：图标 + 标题/域名 + 右上快捷操作 */}
          <div className="flex items-start gap-2.5 min-w-0">
            <WorkspaceFavicon url={item.url} title={item.title} size="md" />

            <div className="flex-1 min-w-0">
              <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-slate-100 truncate leading-snug">
                {highlightMatch(item.title, searchQuery)}
              </h3>
              <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate mt-0.5">
                {highlightMatch(hostname || cleanUrl, searchQuery)}
              </p>
            </div>

            <div className="flex items-center gap-0.5 flex-shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={handleCopyUrl}
                className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors ${
                  copiedUrl
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 opacity-100'
                    : 'text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.1]'
                }`}
                title="复制链接 (C)"
              >
                {copiedUrl ? (
                  <CheckIcon className="w-3 h-3" />
                ) : (
                  <CopyIcon className="w-3 h-3" />
                )}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openItem(item);
                }}
                className="w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-500/10 transition-colors"
                title="打开链接 (Enter)"
              >
                <ExternalLinkIcon className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* 中部：描述（无描述时显示干净路径摘要，保证每张卡信息充实无空洞） */}
          <div className="flex-1 min-h-0 flex items-center py-1.5">
            {item.description ? (
              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                {highlightMatch(item.description, searchQuery)}
              </p>
            ) : (
              <p className="text-[11.5px] font-mono text-slate-400 dark:text-slate-500 truncate">
                {highlightMatch(cleanUrl, searchQuery)}
              </p>
            )}
          </div>

          {/* 底部状态条 */}
          <div className="pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.07] flex items-center justify-between gap-2 flex-shrink-0">
            <span
              className={`h-5 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 min-w-0 ${getCategoryPillClass(
                item.category
              )}`}
            >
              <CategoryIcon name={item.category} className="w-3 h-3 flex-shrink-0" />
              <span className="truncate">{getCategoryDisplayName(item.category)}</span>
            </span>

            {hasCredentials ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleCredentialExpanded(item.id);
                }}
                className="h-5 px-2 rounded-md bg-emerald-500/10 hover:bg-emerald-500/18 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium inline-flex items-center gap-1 flex-shrink-0 transition-colors"
                title="查看登录凭据 (D)"
              >
                <KeyIcon className="w-3 h-3" />
                <span>凭据</span>
              </button>
            ) : (
              <span className="text-[11px] text-slate-400 dark:text-slate-500 group-hover:text-blue-600 dark:group-hover:text-blue-400 inline-flex items-center gap-1 transition-colors flex-shrink-0">
                <span className="opacity-0 group-hover:opacity-100 transition-opacity">打开</span>
                <ExternalLinkIcon className="w-3 h-3" />
              </span>
            )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const WorkspaceCard = memo(WorkspaceCardComponent);
export default WorkspaceCard;
