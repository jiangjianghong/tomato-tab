import { createContext, useContext, useState, useEffect, ReactNode, useMemo, useCallback } from 'react';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { getUserProfile, saveUserProfile, updateUserProfile, UserProfile } from '@/lib/supabaseSync';
import { useStorage } from '@/lib/storageManager';

interface UserProfileContextType {
  userProfile: UserProfile | null;
  displayName: string;
  avatarUrl?: string;
  updateDisplayName: (name: string) => Promise<boolean>;
  updateAvatar: (url: string) => Promise<boolean>;
  loading: boolean;
}

const UserProfileContext = createContext<UserProfileContextType | undefined>(undefined);

// 缓存键名与 TTL（5 分钟内复用本地档案，到期后空闲静默刷新）
const USER_PROFILE_CACHE_KEY = 'user_profile_cache';
const USER_PROFILE_CACHE_META_KEY = 'user_profile_cache_meta';
const USER_PROFILE_CACHE_TTL_MS = 5 * 60 * 1000;

interface ProfileCacheMeta {
  userId: string;
  cachedAt: number;
}

const readProfileCacheMeta = (): ProfileCacheMeta | null => {
  try {
    const raw = localStorage.getItem(USER_PROFILE_CACHE_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.userId === 'string' && typeof parsed.cachedAt === 'number') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
};

const writeProfileCacheMeta = (userId: string | null) => {
  try {
    if (!userId) {
      localStorage.removeItem(USER_PROFILE_CACHE_META_KEY);
    } else {
      localStorage.setItem(
        USER_PROFILE_CACHE_META_KEY,
        JSON.stringify({ userId, cachedAt: Date.now() })
      );
    }
  } catch {
    // 忽略 localStorage 异常
  }
};

export function useUserProfile() {
  const context = useContext(UserProfileContext);
  if (context === undefined) {
    throw new Error('useUserProfile must be used within a UserProfileProvider');
  }
  return context;
}

interface UserProfileProviderProps {
  children: ReactNode;
}

export function UserProfileProvider({ children }: UserProfileProviderProps) {
  const { currentUser, loading: authLoading } = useAuth();
  const { getItem, setItem, removeItem } = useStorage();

  // 初始化状态时尝试从缓存读取
  const [userProfile, setUserProfile] = useState<UserProfile | null>(() => {
    const cached = getItem<UserProfile>(USER_PROFILE_CACHE_KEY);
    return cached || null;
  });

  const [loading, setLoading] = useState(false);

  // 获取显示名称（优先使用 profile 中的名称，否则显示“用户”）
  const displayName = userProfile?.displayName || '用户';
  const avatarUrl = userProfile?.avatarUrl;

  // 更新本地状态和缓存
  const updateUserProfileState = useCallback((profile: UserProfile | null) => {
    setUserProfile(profile);
    if (profile) {
      setItem(USER_PROFILE_CACHE_KEY, profile);
      writeProfileCacheMeta(profile.id);
    } else {
      removeItem(USER_PROFILE_CACHE_KEY);
      writeProfileCacheMeta(null);
    }
  }, [setItem, removeItem]);

  // 更新显示名称
  const updateDisplayName = useCallback(async (name: string): Promise<boolean> => {
    if (!currentUser || !currentUser.email_confirmed_at) return false;

    setLoading(true);
    try {
      const success = await saveUserProfile(currentUser, name);
      if (success) {
        // 立即更新本地状态和缓存
        const updatedProfile = userProfile
          ? {
            ...userProfile,
            displayName: name,
            updatedAt: new Date().toISOString(),
          }
          : null;

        if (updatedProfile) {
          updateUserProfileState(updatedProfile);
        }

        return true;
      }
      return false;
    } catch (error) {
      console.error('更新用户名失败:', error);
      return false;
    } finally {
      setLoading(false);
    }
  }, [currentUser, userProfile, updateUserProfileState]);

  // 更新头像
  const updateAvatar = useCallback(async (url: string): Promise<boolean> => {
    if (!currentUser || !currentUser.email_confirmed_at) return false;

    setLoading(true);
    try {
      const success = await updateUserProfile(currentUser, { avatarUrl: url });
      if (success) {
        // 立即更新本地状态和缓存
        const updatedProfile = userProfile
          ? {
            ...userProfile,
            avatarUrl: url,
            updatedAt: new Date().toISOString(),
          }
          : null;

        if (updatedProfile) {
          updateUserProfileState(updatedProfile);
        }

        return true;
      }
      return false;
    } catch (error) {
      console.error('更新头像失败:', error);
      return false;
    } finally {
      setLoading(false);
    }
  }, [currentUser, userProfile, updateUserProfileState]);

  // 当用户登录状态变化时，加载用户资料（5 分钟缓存免请求，过期后空闲静默刷新）
  useEffect(() => {
    let cancelled = false;
    let idleTaskId: number | null = null;
    let isIdleCallback = false;

    const cancelScheduledRefresh = () => {
      if (idleTaskId === null) return;
      if (isIdleCallback && typeof window !== 'undefined' && 'cancelIdleCallback' in window) {
        (window as Window & { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(idleTaskId);
      } else {
        clearTimeout(idleTaskId);
      }
      idleTaskId = null;
    };

    const fetchAndSyncProfile = async (hasMatchingCache: boolean) => {
      if (!currentUser || !currentUser.email_confirmed_at) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      if (!hasMatchingCache) {
        setLoading(true);
      }

      try {
        const profile = await getUserProfile(currentUser);
        if (cancelled) return;

        if (profile) {
          updateUserProfileState(profile);
        } else if (!hasMatchingCache) {
          // 云端没有数据且本地也没有匹配的缓存，为新注册用户创建默认资料
          const defaultName = currentUser.email?.split('@')[0] || '用户';
          await saveUserProfile(currentUser, defaultName);
          if (cancelled) return;
          const newProfile = await getUserProfile(currentUser);
          if (!cancelled && newProfile) {
            updateUserProfileState(newProfile);
          }
        }
      } catch (error) {
        if (!cancelled) {
          console.error('加载用户资料失败:', error);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    if (currentUser && currentUser.email_confirmed_at) {
      const cachedProfile = userProfile || getItem<UserProfile>(USER_PROFILE_CACHE_KEY);
      const hasMatchingCache = !!cachedProfile && cachedProfile.id === currentUser.id;

      if (hasMatchingCache && !userProfile) {
        setUserProfile(cachedProfile);
      } else if (!hasMatchingCache && userProfile) {
        setUserProfile(null);
      }

      if (hasMatchingCache) {
        const meta = readProfileCacheMeta();
        const isFresh =
          meta !== null &&
          meta.userId === currentUser.id &&
          Date.now() - meta.cachedAt < USER_PROFILE_CACHE_TTL_MS;

        if (isFresh || (typeof navigator !== 'undefined' && !navigator.onLine)) {
          setLoading(false);
        } else {
          const idleWindow = window as Window & {
            requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
          };
          if (typeof idleWindow.requestIdleCallback === 'function') {
            isIdleCallback = true;
            idleTaskId = idleWindow.requestIdleCallback(
              () => {
                if (!cancelled) void fetchAndSyncProfile(true);
              },
              { timeout: 3000 }
            );
          } else {
            idleTaskId = idleWindow.setTimeout(() => {
              if (!cancelled) void fetchAndSyncProfile(true);
            }, 1500);
          }
        }
      } else {
        void fetchAndSyncProfile(false);
      }
    } else if (!authLoading && !currentUser) {
      // 仅当确定用户已登出（authLoading 为 false 且 currentUser 为 null）时才清除缓存
      // 这样可以防止在 initial session loading 期间清除缓存
      updateUserProfileState(null);
    }

    return () => {
      cancelled = true;
      cancelScheduledRefresh();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, currentUser?.email_confirmed_at, authLoading]);

  const value: UserProfileContextType = useMemo(() => ({
    userProfile,
    displayName,
    avatarUrl,
    updateDisplayName,
    updateAvatar,
    loading,
  }), [userProfile, displayName, avatarUrl, updateDisplayName, updateAvatar, loading]);

  return <UserProfileContext.Provider value={value}>{children}</UserProfileContext.Provider>;
}
