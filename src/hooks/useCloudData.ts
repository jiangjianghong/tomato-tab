import { useEffect, useState, useRef, useCallback } from 'react';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import {
  getUserWebsites,
  getUserSettings,
  getUserWebsitesSyncMeta,
  getUserSettingsSyncMeta,
  getLocalSyncMeta,
  updateLocalSyncMeta,
  timestampsMatch,
  mergeWebsiteData,
  WebsiteData,
  UserSettings,
  supabase,
} from '@/lib/supabaseSync';
import { logger } from '@/lib/logger';
import type { User } from '@supabase/supabase-js';

interface CloudDataState {
  cloudWebsites: WebsiteData[] | null;
  cloudSettings: UserSettings | null;
  loading: boolean;
  cloudChecked: boolean;
  error: string | null;
}

interface UseCloudDataResult extends CloudDataState {
  loadCloudData: (forceFull?: boolean) => Promise<void>;
  mergeWithLocalData: (localWebsites: WebsiteData[]) => WebsiteData[];
  hasCloudData: boolean;
}

const SYNC_CHANNEL_NAME = 'tomato-tab-sync';
const VISIBILITY_CHECK_MIN_INTERVAL_MS = 15_000;

const hasLocalWebsitesCache = (): boolean => {
  try {
    const raw = localStorage.getItem('websites');
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0;
  } catch {
    return false;
  }
};

export function useCloudData(enabled: boolean = true): UseCloudDataResult {
  const { currentUser } = useAuth();
  const [state, setState] = useState<CloudDataState>({
    cloudWebsites: null,
    cloudSettings: null,
    loading: false,
    cloudChecked: false,
    error: null,
  });

  // 使用ref跟踪加载状态，避免useEffect循环
  const loadingRef = useRef(false);
  const lastUserIdRef = useRef<string | null>(null);
  const hasInitialLoadRef = useRef(false);
  const lastMetaCheckAtRef = useRef<number>(0);

  const fetchCloudForUser = useCallback(async (user: User, forceFull: boolean = false) => {
    if (loadingRef.current) {
      logger.debug('⏸️ 已有加载任务进行中，跳过重复加载');
      return;
    }

    if (!user.email_confirmed_at) {
      setState((prev) => ({
        ...prev,
        error: '需要验证邮箱才能加载云端数据',
        loading: false,
        cloudChecked: true,
      }));
      return;
    }

    // 离线模式零等待，直接保留本地数据
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setState((prev) => ({
        ...prev,
        loading: false,
        cloudChecked: true,
        error: null,
      }));
      hasInitialLoadRef.current = true;
      return;
    }

    logger.debug('🚀 开始检查/加载云端数据...', { forceFull });
    loadingRef.current = true;
    lastMetaCheckAtRef.current = Date.now();
    setState((prev) => ({ ...prev, loading: true, error: null }));

    try {
      const localMeta = getLocalSyncMeta(user.id);
      const localHasWebsites = hasLocalWebsitesCache();
      let needWebsitesFetch = true;
      let needSettingsFetch = true;

      // 优先走极轻量 last_sync 元数据校验，未变化时跳过完整 JSON 下载
      if (!forceFull && (localMeta.websitesLastSync || localMeta.settingsLastSync)) {
        const [websitesMetaRes, settingsMetaRes] = await Promise.allSettled([
          localHasWebsites && localMeta.websitesLastSync
            ? getUserWebsitesSyncMeta(user)
            : Promise.resolve(null),
          localMeta.settingsLastSync
            ? getUserSettingsSyncMeta(user)
            : Promise.resolve(null),
        ]);

        if (websitesMetaRes.status === 'fulfilled' && websitesMetaRes.value !== null) {
          const meta = websitesMetaRes.value;
          if (!meta.found || timestampsMatch(meta.lastSync, localMeta.websitesLastSync)) {
            needWebsitesFetch = false;
          }
        }

        if (settingsMetaRes.status === 'fulfilled' && settingsMetaRes.value !== null) {
          const meta = settingsMetaRes.value;
          if (!meta.found || timestampsMatch(meta.lastSync, localMeta.settingsLastSync)) {
            needSettingsFetch = false;
          }
        }
      }

      if (!needWebsitesFetch && !needSettingsFetch) {
        logger.debug('✅ 云端 last_sync 未变化，跳过全量下载');
        setState((prev) => ({
          ...prev,
          loading: false,
          cloudChecked: true,
          error: null,
        }));
        hasInitialLoadRef.current = true;
        return;
      }

      const [websitesResult, settingsResult] = await Promise.allSettled([
        needWebsitesFetch ? getUserWebsites(user) : Promise.resolve(null),
        needSettingsFetch ? getUserSettings(user) : Promise.resolve(null),
      ]);

      const websites = websitesResult.status === 'fulfilled' ? websitesResult.value : null;
      const settings = settingsResult.status === 'fulfilled' ? settingsResult.value : null;

      if (websitesResult.status === 'rejected') {
        logger.error('网站数据获取失败:', websitesResult.reason);
      }
      if (settingsResult.status === 'rejected') {
        logger.error('设置数据获取失败:', settingsResult.reason);
      }

      setState((prev) => ({
        cloudWebsites: needWebsitesFetch ? websites : prev.cloudWebsites,
        cloudSettings: needSettingsFetch ? settings : prev.cloudSettings,
        loading: false,
        cloudChecked: true,
        error: null,
      }));

      hasInitialLoadRef.current = true;

      logger.debug('云端数据加载完成:', {
        websitesFetched: needWebsitesFetch,
        websites: websites?.length || 0,
        settingsFetched: needSettingsFetch,
        hasSettings: !!settings,
      });
    } catch (error) {
      logger.error('加载云端数据异常:', error);
      setState((prev) => ({
        ...prev,
        loading: false,
        cloudChecked: true,
        error: '加载云端数据失败: ' + (error as Error).message,
      }));
    } finally {
      loadingRef.current = false;
    }
  }, []);

  const loadCloudData = useCallback(async (forceFull: boolean = false) => {
    if (!currentUser) {
      logger.debug('无法加载云端数据 - 用户未登录');
      setState((prev) => ({
        ...prev,
        error: '需要登录才能加载云端数据',
        loading: false,
        cloudChecked: true,
      }));
      return;
    }
    await fetchCloudForUser(currentUser, forceFull);
  }, [currentUser, fetchCloudForUser]);

  const mergeWithLocalData = useCallback(
    (localWebsites: WebsiteData[]): WebsiteData[] => {
      if (!state.cloudWebsites) {
        return localWebsites;
      }
      return mergeWebsiteData(localWebsites, state.cloudWebsites);
    },
    [state.cloudWebsites]
  );

  // 当用户登录状态变化时，自动加载云端数据（仅在启用时）
  useEffect(() => {
    const currentUserId = currentUser?.id;
    const isEmailConfirmed = !!currentUser?.email_confirmed_at;

    logger.debug('🔍 useCloudData useEffect 触发:', {
      enabled,
      hasUser: !!currentUser,
      emailConfirmed: isEmailConfirmed,
      userId: currentUserId,
      lastUserId: lastUserIdRef.current,
      hasInitialLoad: hasInitialLoadRef.current,
      isLoading: loadingRef.current,
    });

    // 检查用户是否发生变化
    const userChanged = lastUserIdRef.current !== currentUserId;

    if (enabled && currentUser && isEmailConfirmed) {
      // 只有在用户真正变化或者从未加载过数据时才触发加载
      if (userChanged || (!hasInitialLoadRef.current && !loadingRef.current)) {
        logger.debug('👤 检测到用户登录状态变化，开始检查/加载云端数据...');
        setState({
          cloudWebsites: null,
          cloudSettings: null,
          loading: true,
          cloudChecked: false,
          error: null,
        });
        hasInitialLoadRef.current = false;
        void fetchCloudForUser(currentUser, false);
      } else {
        logger.debug('⏸️ 跳过重复的数据加载请求');
      }
      lastUserIdRef.current = currentUserId || null;
    } else if (!currentUser) {
      logger.debug('👤 用户已登出或未登录，清除云端数据缓存');
      setState({
        cloudWebsites: null,
        cloudSettings: null,
        loading: false,
        cloudChecked: true,
        error: null,
      });
      lastUserIdRef.current = null;
      hasInitialLoadRef.current = false;
    } else {
      logger.debug('⏸️ 云端数据加载条件不满足:', {
        enabled,
        hasUser: !!currentUser,
        emailConfirmed: isEmailConfirmed,
        emailConfirmedAt: currentUser?.email_confirmed_at,
      });
      setState((prev) => ({
        ...prev,
        loading: false,
        cloudChecked: true,
      }));
    }
  }, [currentUser, currentUser?.id, currentUser?.email_confirmed_at, enabled, fetchCloudForUser]);

  // 监听用户登录事件，立即触发数据加载（始终监听，不依赖enabled）
  useEffect(() => {
    const handleUserSignedIn = (event: CustomEvent) => {
      const user = event.detail?.user as User | undefined;
      if (user && user.email_confirmed_at) {
        logger.debug('🚀 收到用户登录事件，立即检查/加载云端数据');
        void fetchCloudForUser(user, false);
      } else {
        logger.debug('⏸️ 用户登录事件条件不满足，跳过数据加载');
      }
    };

    window.addEventListener('userSignedIn', handleUserSignedIn as EventListener);
    return () => {
      window.removeEventListener('userSignedIn', handleUserSignedIn as EventListener);
    };
  }, [fetchCloudForUser]);

  // 同源多标签页 BroadcastChannel 秒级同步（零网络请求）
  useEffect(() => {
    if (!enabled || !currentUser?.id || !currentUser.email_confirmed_at) return;
    if (typeof BroadcastChannel === 'undefined') return;

    const bc = new BroadcastChannel(SYNC_CHANNEL_NAME);
    const handleMessage = (event: MessageEvent) => {
      const msg = event.data;
      if (!msg || msg.type !== 'websites-synced' || msg.userId !== currentUser.id) return;
      if (!Array.isArray(msg.websites)) return;

      const localMeta = getLocalSyncMeta(currentUser.id);
      if (msg.lastSync && timestampsMatch(msg.lastSync, localMeta.websitesLastSync)) {
        return;
      }

      if (msg.lastSync) {
        updateLocalSyncMeta(currentUser.id, { websitesLastSync: msg.lastSync });
      }
      const nextWebsites = msg.websites as WebsiteData[];
      setState((prev) => ({ ...prev, cloudWebsites: nextWebsites }));
      window.dispatchEvent(
        new CustomEvent('cloudDataUpdated', {
          detail: { websites: nextWebsites, source: 'broadcast' },
        })
      );
    };

    bc.addEventListener('message', handleMessage);
    return () => {
      bc.removeEventListener('message', handleMessage);
      bc.close();
    };
  }, [enabled, currentUser?.id, currentUser?.email_confirmed_at]);

  // 按需管理 Supabase Realtime 订阅（仅前台可见且在线时连接，切后台断开，切回前台节流补检）
  useEffect(() => {
    if (!enabled || !currentUser || !currentUser.email_confirmed_at) {
      return;
    }

    let channel: ReturnType<typeof supabase.channel> | null = null;

    const unsubscribeRealtime = () => {
      if (channel) {
        logger.debug('🔌 断开 Realtime 订阅');
        supabase.removeChannel(channel);
        channel = null;
      }
    };

    const subscribeRealtime = () => {
      if (channel) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      logger.debug('🔌 建立 Realtime 订阅...');
      const channelCallback = (payload: any) => {
        if (payload.eventType === 'UPDATE' && payload.new && payload.new.websites) {
          if (payload.new.id === currentUser.id) {
            const remoteSync = payload.new.last_sync as string | undefined;
            const localMeta = getLocalSyncMeta(currentUser.id);
            if (remoteSync && timestampsMatch(remoteSync, localMeta.websitesLastSync)) {
              logger.sync.debug('⏭️ 忽略本地刚提交的 Realtime 回声');
              return;
            }

            const rawWebsites = payload.new.websites;
            if (!Array.isArray(rawWebsites)) {
              logger.sync.warn('Realtime 收到无效的 websites 数据格式', rawWebsites);
              return;
            }

            if (remoteSync) {
              updateLocalSyncMeta(currentUser.id, { websitesLastSync: remoteSync });
            }

            const newCloudWebsites = rawWebsites as WebsiteData[];
            setState((prev) => ({
              ...prev,
              cloudWebsites: newCloudWebsites,
            }));

            window.dispatchEvent(
              new CustomEvent('cloudDataUpdated', {
                detail: { websites: newCloudWebsites, source: 'realtime' },
              })
            );
          }
        }
      };

      channel = supabase
        .channel(`public:user_websites:${currentUser.id}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'user_websites',
            filter: `id=eq.${currentUser.id}`,
          },
          channelCallback
        )
        .subscribe((status) => {
          logger.debug('📡 Realtime 订阅状态:', status);
        });
    };

    const handleVisibilityOrOnline = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        subscribeRealtime();
        if (Date.now() - lastMetaCheckAtRef.current >= VISIBILITY_CHECK_MIN_INTERVAL_MS) {
          void fetchCloudForUser(currentUser, false);
        }
      } else {
        unsubscribeRealtime();
      }
    };

    subscribeRealtime();
    document.addEventListener('visibilitychange', handleVisibilityOrOnline);
    window.addEventListener('online', handleVisibilityOrOnline);
    window.addEventListener('offline', unsubscribeRealtime);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrOnline);
      window.removeEventListener('online', handleVisibilityOrOnline);
      window.removeEventListener('offline', unsubscribeRealtime);
      unsubscribeRealtime();
    };
  }, [currentUser, currentUser?.id, currentUser?.email_confirmed_at, enabled, fetchCloudForUser]);

  return {
    ...state,
    loadCloudData,
    mergeWithLocalData,
    hasCloudData: !!state.cloudWebsites || !!state.cloudSettings,
  };
}
