import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useAdmin } from '@/contexts/AdminContext';
import versionInfo from '@/version.json';
import AdminDashboard from '@/components/Admin/AdminDashboard';
import AdminUserList from '@/components/Admin/AdminUserList';
import AdminAnnouncements from '@/components/Admin/AdminAnnouncements';
import AdminSystem from '@/components/Admin/AdminSystem';
import AdminAnalytics from '@/components/Admin/AdminAnalytics';
import AdminRealtime from '@/components/Admin/AdminRealtime';
import AdminLogs from '@/components/Admin/AdminLogs';
import AdminCommandPalette from '@/components/Admin/AdminCommandPalette';
import { AdminAvatar } from '@/components/Admin/AdminUI';
import {
  ArrowLeftIcon,
  CloseIcon,
  MenuIcon,
  MoonIcon,
  NavTabIcon,
  SearchIcon,
  SunIcon,
  TomatoBrandMark,
} from '@/components/Admin/AdminIcons';
import {
  ADMIN_NAV_GROUPS,
  ADMIN_NAV_ITEMS,
  type AdminTabId,
  type AdminTheme,
} from '@/components/Admin/adminTypes';
import '@/components/Admin/admin.css';

const VALID_TABS = new Set<AdminTabId>(ADMIN_NAV_ITEMS.map((item) => item.id));
const THEME_STORAGE_KEY = 'tomato-admin-theme';

function readInitialTab(): AdminTabId {
  const hash = window.location.hash.replace(/^#/, '') as AdminTabId;
  return VALID_TABS.has(hash) ? hash : 'dashboard';
}

function readInitialTheme(): AdminTheme {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

export default function Admin() {
  const navigate = useNavigate();
  const { currentUser, loading: authLoading } = useAuth();
  const { isAdmin, isSuperAdmin, adminLoading } = useAdmin();

  const [activeTab, setActiveTab] = useState<AdminTabId>(readInitialTab);
  const [theme, setTheme] = useState<AdminTheme>(readInitialTheme);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const gPrefixRef = useRef<number>(0);

  // 严格权限守卫：非管理员立即重定向首页
  useEffect(() => {
    if (!authLoading && !adminLoading) {
      if (!currentUser || !isAdmin) {
        navigate('/');
      }
    }
  }, [currentUser, isAdmin, authLoading, adminLoading, navigate]);

  // 同步 hash 与浏览器前进后退
  useEffect(() => {
    const handleHashChange = () => {
      const next = window.location.hash.replace(/^#/, '') as AdminTabId;
      if (VALID_TABS.has(next)) {
        setActiveTab(next);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const handleSelectTab = useCallback((tab: AdminTabId) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
    if (window.location.hash !== `#${tab}`) {
      window.history.replaceState(null, '', `#${tab}`);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: AdminTheme = prev === 'light' ? 'dark' : 'light';
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  // 全局快捷键：Ctrl/⌘+K 呼出命令面板，G + 字母快速切页
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditing || commandOpen || e.metaKey || e.ctrlKey || e.altKey) return;

      const now = Date.now();
      const key = e.key.toLowerCase();
      if (key === 'g') {
        gPrefixRef.current = now;
        return;
      }

      if (now - gPrefixRef.current < 800) {
        const map: Record<string, AdminTabId> = {
          d: 'dashboard',
          a: 'analytics',
          r: 'realtime',
          u: 'users',
          c: 'content',
          l: 'logs',
          s: 'system',
        };
        if (map[key]) {
          e.preventDefault();
          gPrefixRef.current = 0;
          handleSelectTab(map[key]);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandOpen, handleSelectTab]);

  // 权限验证加载态
  if (authLoading || adminLoading) {
    return (
      <div className="admin-root" data-admin-theme={theme}>
        <div
          style={{
            minHeight: '100svh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            color: 'var(--a-muted)',
            fontSize: 14,
          }}
        >
          <TomatoBrandMark size={20} />
          <span>正在验证管理员权限...</span>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return null;
  }

  const renderTabContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return <AdminDashboard onNavigateTab={handleSelectTab} />;
      case 'users':
        return <AdminUserList />;
      case 'analytics':
        return <AdminAnalytics />;
      case 'realtime':
        return <AdminRealtime />;
      case 'content':
        return <AdminAnnouncements />;
      case 'logs':
        return <AdminLogs />;
      case 'system':
        return <AdminSystem />;
    }
  };

  const roleLabel = isSuperAdmin ? '超级管理员' : '管理员';
  const currentTabMeta = ADMIN_NAV_ITEMS.find((item) => item.id === activeTab);

  return (
    <div className="admin-root" data-admin-theme={theme}>
      <div className="admin-shell">
        {/* Top Bar (48px, shares L-frame ground with sidebar, no divider rule) */}
        <header className="admin-topbar">
          <div className="admin-topbar-brand">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="打开导航菜单"
              className="admin-btn admin-btn-ghost admin-btn-icon admin-menu-btn"
            >
              <MenuIcon size={18} />
            </button>
            <TomatoBrandMark size={20} />
            <span className="admin-brand-name">西红柿标签页</span>
            <span className="admin-brand-ver">v{versionInfo.version}</span>
          </div>

          <div className="admin-topbar-center">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="admin-cmd-trigger"
              aria-label="打开快捷导航与命令面板"
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <SearchIcon size={14} style={{ flexShrink: 0 }} />
                <span className="admin-cmd-placeholder" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  跳转模块或执行快捷命令...（当前：{currentTabMeta?.label}）
                </span>
              </span>
              <span className="admin-kbd">Ctrl K</span>
            </button>
          </div>

          <div className="admin-topbar-right">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={theme === 'light' ? '切换深色外观' : '切换浅色外观'}
              title={theme === 'light' ? '切换深色外观' : '切换浅色外观'}
              className="admin-btn admin-btn-ghost admin-btn-icon"
            >
              {theme === 'light' ? <MoonIcon size={15} /> : <SunIcon size={15} />}
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="admin-btn admin-btn-sm"
            >
              <ArrowLeftIcon size={14} />
              <span>返回起始页</span>
            </button>
          </div>
        </header>

        {/* Mobile sidebar backdrop */}
        {mobileNavOpen && (
          <div
            className="admin-backdrop"
            style={{ zIndex: 65 }}
            onClick={() => setMobileNavOpen(false)}
          />
        )}

        {/* Sidebar (228px on desktop, slide-over sheet on tablet/mobile) */}
        <aside
          className={`admin-sidebar ${mobileNavOpen ? 'is-open' : ''}`}
          aria-label="管理控制台导航"
        >
          {mobileNavOpen && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingBottom: 12,
                marginBottom: 8,
                borderBottom: '1px solid var(--a-border)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <TomatoBrandMark size={18} />
                <span className="admin-brand-name">管理控制台</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="关闭导航菜单"
                className="admin-btn admin-btn-ghost admin-btn-icon"
              >
                <CloseIcon size={16} />
              </button>
            </div>
          )}

          <nav aria-label="主导航">
            {ADMIN_NAV_GROUPS.map((group) => {
              const groupItems = ADMIN_NAV_ITEMS.filter((item) => item.group === group.id);
              return (
                <div key={group.id}>
                  <div className="admin-nav-group">{group.label}</div>
                  <div className="admin-nav-list">
                    {groupItems.map((item) => {
                      const active = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-current={active ? 'page' : undefined}
                          onClick={() => handleSelectTab(item.id)}
                          className="admin-nav-item"
                        >
                          <span className="admin-nav-item-main">
                            <NavTabIcon tab={item.id} size={16} className="admin-nav-icon" />
                            <span>{item.label}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>

          <div className="admin-sidebar-footer">
            <div className="admin-account-card">
              <AdminAvatar
                email={currentUser?.email}
                seed={currentUser?.id || 'admin'}
                size={28}
              />
              <div className="admin-account-info">
                <div className="admin-account-email" title={currentUser?.email || ''}>
                  {currentUser?.email || '未登录'}
                </div>
                <div className="admin-account-role">{roleLabel} · 控制台</div>
              </div>
            </div>
          </div>
        </aside>

        {/* Inset White Work Sheet */}
        <div className="admin-sheet-wrap">
          <main className="admin-sheet">{renderTabContent()}</main>
        </div>
      </div>

      {/* Global Command Palette */}
      <AdminCommandPalette
        open={commandOpen}
        theme={theme}
        onClose={() => setCommandOpen(false)}
        onNavigateTab={handleSelectTab}
        onToggleTheme={handleToggleTheme}
        onGoHome={() => navigate('/')}
      />
    </div>
  );
}
