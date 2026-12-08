import { useEffect, useMemo, useRef, useState } from 'react';
import { ADMIN_NAV_ITEMS, type AdminTabId, type AdminTheme } from './adminTypes';
import { ArrowLeftIcon, MoonIcon, NavTabIcon, SearchIcon, SunIcon } from './AdminIcons';

interface CommandItem {
  id: string;
  group: '导航模块' | '快捷操作';
  label: string;
  description: string;
  tab?: AdminTabId;
  shortcut?: string;
  onExecute: () => void;
}

interface AdminCommandPaletteProps {
  open: boolean;
  theme: AdminTheme;
  onClose: () => void;
  onNavigateTab: (tab: AdminTabId) => void;
  onToggleTheme: () => void;
  onGoHome: () => void;
}

export default function AdminCommandPalette({
  open,
  theme,
  onClose,
  onNavigateTab,
  onToggleTheme,
  onGoHome,
}: AdminCommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const items = useMemo<CommandItem[]>(() => {
    const navCommands: CommandItem[] = ADMIN_NAV_ITEMS.map((item) => ({
      id: `nav-${item.id}`,
      group: '导航模块',
      label: item.label,
      description: item.description,
      tab: item.id,
      shortcut: item.shortcut,
      onExecute: () => {
        onNavigateTab(item.id);
        onClose();
      },
    }));

    const quickCommands: CommandItem[] = [
      {
        id: 'action-theme',
        group: '快捷操作',
        label: theme === 'light' ? '切换至深色外观' : '切换至浅色外观',
        description: '仅改变管理后台界面配色，不影响起始页',
        onExecute: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        id: 'action-home',
        group: '快捷操作',
        label: '返回西红柿起始页',
        description: '退出管理控制台并回到浏览器起始页',
        onExecute: () => {
          onGoHome();
          onClose();
        },
      },
    ];

    return [...navCommands, ...quickCommands];
  }, [theme, onNavigateTab, onToggleTheme, onGoHome, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.label.toLowerCase().includes(q) ||
        it.description.toLowerCase().includes(q) ||
        (it.tab && it.tab.includes(q))
    );
  }, [items, query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((idx) => (filtered.length ? (idx + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((idx) =>
          filtered.length ? (idx - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].onExecute();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="admin-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="快捷导航与命令面板"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="admin-cmd-modal">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '12px 16px',
            borderBottom: '1px solid var(--a-border)',
          }}
        >
          <SearchIcon size={16} style={{ color: 'var(--a-faint)', flexShrink: 0 }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="跳转模块或执行快捷操作..."
            style={{
              flex: 1,
              border: 0,
              outline: 'none',
              background: 'transparent',
              color: 'var(--a-text)',
              fontSize: 14,
            }}
          />
          <span className="admin-kbd">Esc</span>
        </div>

        <div style={{ maxHeight: 360, overflowY: 'auto', padding: '8px' }}>
          {filtered.length === 0 ? (
            <div
              style={{
                padding: '28px 16px',
                textAlign: 'center',
                fontSize: 13,
                color: 'var(--a-muted)',
              }}
            >
              没有匹配的模块或命令
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isActive = idx === activeIndex;
              const prevGroup = idx > 0 ? filtered[idx - 1].group : null;
              return (
                <div key={item.id}>
                  {item.group !== prevGroup && (
                    <div
                      style={{
                        padding: '8px 10px 4px',
                        fontSize: 12,
                        fontWeight: 500,
                        color: 'var(--a-faint)',
                      }}
                    >
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={item.onExecute}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '9px 10px',
                      border: 0,
                      borderRadius: 6,
                      background: isActive ? 'var(--a-active)' : 'transparent',
                      color: 'var(--a-text)',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <span style={{ color: isActive ? 'var(--a-text)' : 'var(--a-faint)', flexShrink: 0 }}>
                        {item.tab ? (
                          <NavTabIcon tab={item.tab} size={16} />
                        ) : item.id === 'action-theme' ? (
                          theme === 'light' ? (
                            <MoonIcon size={16} />
                          ) : (
                            <SunIcon size={16} />
                          )
                        ) : (
                          <ArrowLeftIcon size={16} />
                        )}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 14, fontWeight: 500 }}>{item.label}</div>
                        <div
                          style={{
                            fontSize: 12,
                            color: 'var(--a-muted)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {item.description}
                        </div>
                      </div>
                    </div>
                    {item.shortcut && <span className="admin-kbd">{item.shortcut}</span>}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 14px',
            borderTop: '1px solid var(--a-border)',
            background: 'var(--a-well)',
            fontSize: 12,
            color: 'var(--a-faint)',
          }}
        >
          <span>方向键选择，回车跳转</span>
          <span>Ctrl / ⌘ + K 随时呼出</span>
        </div>
      </div>
    </div>
  );
}
