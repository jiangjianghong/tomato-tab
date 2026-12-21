import { Routes, Route } from 'react-router-dom';
import Home from '@/pages/Home';
import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { MotionConfig } from 'framer-motion';

// 非首屏路由与弹窗按需懒加载，减小首屏 bundle 体积
const AuthCallback = lazy(() => import('@/pages/AuthCallback'));
const ResetPassword = lazy(() => import('@/pages/ResetPassword'));
const NotFound = lazy(() => import('@/pages/NotFound'));
const Admin = lazy(() => import('@/pages/Admin'));
const CookieConsent = lazy(() => import('@/components/CookieConsent'));
const PrivacySettings = lazy(() => import('@/components/PrivacySettings'));
import { DndProvider } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { TransparencyProvider } from '@/contexts/TransparencyContext';
import { SearchEngineProvider } from '@/contexts/SearchEngineContext';
import { AuthProvider, useAuth } from '@/contexts/SupabaseAuthContext';
import { SyncProvider } from '@/contexts/SyncContext';
import { UserProfileProvider, useUserProfile } from '@/contexts/UserProfileContext';
import { WorkspaceProvider } from '@/contexts/WorkspaceContext';
import { AdminProvider } from '@/contexts/AdminContext';
import { WebsiteData, mergeWebsiteData, updateUserActiveTime } from '@/lib/supabaseSync';
import { checkUserBanned } from '@/lib/adminUtils';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useResourcePreloader } from '@/hooks/useResourcePreloader';
import { useCloudData } from '@/hooks/useCloudData';
import { useStorage } from '@/lib/storageManager';
import { useTransparency } from '@/contexts/TransparencyContext';

import { logger } from '@/utils/logger';

// 内部应用组件，可以使用认证上下文
function AppContent() {
  logger.debug('🎯 AppContent 开始渲染');

  // 获取用户资料
  const { displayName } = useUserProfile();

  // 使用页面标题hook（传入用户名）
  usePageTitle({ displayName });

  // 启用资源预加载
  useResourcePreloader();

  // 存储管理
  const storage = useStorage();
  const { currentUser, logout } = useAuth();
  const {
    setCardOpacity,
    setSearchBarOpacity,
    setParallaxEnabled,
    setWallpaperResolution,
    setCardColor,
    setSearchBarColor,
    setAutoSyncEnabled,
    setAutoSyncInterval,
    setAutoSortEnabled,
    setMonetColorEnabled,
  } = useTransparency();

  // 云端数据管理
  const {
    cloudWebsites,
    cloudSettings,
    loading: cloudLoading,
    cloudChecked,
  } = useCloudData(true);

  // 本地数据状态
  const [websites, setWebsites] = useState<WebsiteData[]>(() => {
    const saved = storage.getItem<WebsiteData[]>('websites');
    return saved || [];
  });

  const [dataInitialized, setDataInitialized] = useState(false);
  const [settingsApplied, setSettingsApplied] = useState(false);
  const [showPrivacySettings, setShowPrivacySettings] = useState(false);
  const [privacyEverOpened, setPrivacyEverOpened] = useState(false);
  const [needsCookieBanner] = useState(() => {
    try {
      return !localStorage.getItem('cookie-consent');
    } catch {
      return true;
    }
  });
  const lastMergedCloudSigRef = useRef<string>('');

  // 用于防止重复检查禁用状态
  const banCheckRef = useRef(false);

  // 当用户变化时重置状态
  useEffect(() => {
    setDataInitialized(false);
    setSettingsApplied(false);
    lastMergedCloudSigRef.current = '';
    banCheckRef.current = false;
  }, [currentUser?.id]);

  // 检查用户是否被禁用，如果是则强制登出
  useEffect(() => {
    if (!currentUser || banCheckRef.current) return;

    const checkBan = async () => {
      banCheckRef.current = true;
      const isBanned = await checkUserBanned(currentUser.id);
      if (isBanned) {
        // 显示提示并登出
        alert('您的账户已被禁用，如有疑问请联系管理员。');
        await logout();
      }
    };

    checkBan();
  }, [currentUser, logout]);

  // 后台静默更新用户活跃时间（用于后台显示在线状态）
  useEffect(() => {
    if (!currentUser || !currentUser.email_confirmed_at) return;

    // 使用 requestIdleCallback 在浏览器空闲时执行，不影响页面加载
    const doUpdate = () => {
      updateUserActiveTime(currentUser).catch(() => {
        // 静默失败，不影响用户体验
      });
    };

    if ('requestIdleCallback' in window) {
      const id = requestIdleCallback(doUpdate, { timeout: 5000 });
      return () => cancelIdleCallback(id);
    } else {
      // 回退方案：使用 setTimeout
      const timer = setTimeout(doUpdate, 1000);
      return () => clearTimeout(timer);
    }
  }, [currentUser]);

  // 数据合并逻辑：等待云端首轮校验完成后再合并本地与云端数据（修复首轮云端数据被跳过的竞态）
  useEffect(() => {
    if (!currentUser || !currentUser.email_confirmed_at) {
      setDataInitialized(true);
      setSettingsApplied(true);
      return;
    }

    if (cloudLoading || !cloudChecked) {
      return;
    }

    // 1. 若云端下发了新的网站集合，采用函数式更新与当前最新本地状态合并（避免覆盖本地新增/修改）
    if (cloudWebsites && cloudWebsites.length > 0) {
      const incomingSig = `${currentUser.id}:${cloudWebsites
        .map((w) => `${w.id}:${w.updatedAt || ''}:${w.name}:${w.url}:${w.visitCount || 0}`)
        .sort()
        .join('|')}`;

      if (incomingSig !== lastMergedCloudSigRef.current) {
        logger.debug('🔄 合并本地和云端网站数据', { cloud: cloudWebsites.length });
        lastMergedCloudSigRef.current = incomingSig;
        setWebsites((prev) => {
          const merged = mergeWebsiteData(prev, cloudWebsites);
          storage.setItem('websites', merged);
          return merged;
        });
      }
    }

    // 2. 处理设置数据合并（只在首次加载时应用）
    if (cloudSettings && !settingsApplied) {
      logger.debug('🔄 应用云端设置数据', cloudSettings);

      setCardOpacity(cloudSettings.cardOpacity);
      setSearchBarOpacity(cloudSettings.searchBarOpacity);
      setParallaxEnabled(cloudSettings.parallaxEnabled);
      setWallpaperResolution(cloudSettings.wallpaperResolution);
      setCardColor(cloudSettings.cardColor);
      setSearchBarColor(cloudSettings.searchBarColor);
      setAutoSyncEnabled(cloudSettings.autoSyncEnabled);
      setAutoSyncInterval(cloudSettings.autoSyncInterval);
      setAutoSortEnabled(cloudSettings.autoSortEnabled ?? false);
      if (typeof cloudSettings.monetColorEnabled === 'boolean') {
        setMonetColorEnabled(cloudSettings.monetColorEnabled);
      }

      if (cloudSettings.theme) {
        localStorage.setItem('theme', cloudSettings.theme);
        document.documentElement.setAttribute('data-theme', cloudSettings.theme);
      }

      setSettingsApplied(true);
    } else if (!cloudSettings && !settingsApplied) {
      setSettingsApplied(true);
    }

    setDataInitialized(true);
  }, [
    currentUser,
    cloudWebsites,
    cloudSettings,
    cloudLoading,
    cloudChecked,
    storage,
    settingsApplied,
    setCardOpacity,
    setSearchBarOpacity,
    setParallaxEnabled,
    setWallpaperResolution,
    setCardColor,
    setSearchBarColor,
    setAutoSyncEnabled,
    setAutoSyncInterval,
    setAutoSortEnabled,
    setMonetColorEnabled,
  ]);

  // 持久化到存储管理器（仅在数据初始化完成后）
  useEffect(() => {
    if (dataInitialized) {
      storage.setItem('websites', websites);
    }
  }, [websites, storage, dataInitialized]);

  logger.debug('✅ AppContent 渲染完成');

  // 注释掉加载状态，直接显示应用内容
  // if (!dataInitialized) {
  //   return (
  //     <div className="fixed inset-0 bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center">
  //       <div className="text-center">
  //         <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white mx-auto mb-4"></div>
  //         <p className="text-white/80 text-lg">
  //           {cloudLoading ? '正在加载云端数据...' : '正在初始化数据...'}
  //         </p>
  //       </div>
  //     </div>
  //   );
  // }

  return (
    <>
      <Routes>
        <Route
          path="/"
          element={
            <Home websites={websites} setWebsites={setWebsites} dataInitialized={dataInitialized} />
          }
        />
        <Route
          path="/auth/callback"
          element={
            <Suspense fallback={null}>
              <AuthCallback />
            </Suspense>
          }
        />
        <Route
          path="/reset-password"
          element={
            <Suspense fallback={null}>
              <ResetPassword />
            </Suspense>
          }
        />
        <Route path="/admin" element={
          <Suspense fallback={
            <div className="min-h-[100svh] acrylic-mica-bg text-slate-900 dark:text-slate-100 flex items-center justify-center">
              <div className="relative acrylic-surface rounded-2xl px-6 py-4 flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200">
                <span className="inline-block w-4 h-4 rounded-full border-2 border-slate-300 dark:border-slate-600 border-t-blue-500 animate-spin" />
                <span>正在载入管理控制台...</span>
              </div>
            </div>
          }>
            <Admin />
          </Suspense>
        } />
        <Route
          path="*"
          element={
            <Suspense fallback={null}>
              <NotFound />
            </Suspense>
          }
        />
      </Routes>

      {needsCookieBanner && (
        <Suspense fallback={null}>
          <CookieConsent
            onCustomize={() => {
              setPrivacyEverOpened(true);
              setShowPrivacySettings(true);
            }}
          />
        </Suspense>
      )}

      {privacyEverOpened && (
        <Suspense fallback={null}>
          <PrivacySettings
            isOpen={showPrivacySettings}
            onClose={() => setShowPrivacySettings(false)}
          />
        </Suspense>
      )}
    </>
  );
}

// 主应用组件，包含所有Provider
export default function MainApp() {
  logger.debug('🎯 MainApp 开始渲染');

  return (
    <MotionConfig reducedMotion="user">
      <DndProvider backend={HTML5Backend}>
        <TransparencyProvider>
          <SearchEngineProvider>
            <AuthProvider>
              <SyncProvider>
                <UserProfileProvider>
                  <AdminProvider>
                    <WorkspaceProvider>
                      <AppContent />
                    </WorkspaceProvider>
                  </AdminProvider>
                </UserProfileProvider>
              </SyncProvider>
            </AuthProvider>
          </SearchEngineProvider>
        </TransparencyProvider>
      </DndProvider>
    </MotionConfig>
  );
}
