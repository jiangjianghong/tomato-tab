import type React from 'react';
import { useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import { WebsiteCard } from '@/components/WebsiteCard';
import { SearchBar } from '@/components/SearchBar';
import { TimeDisplay } from '@/components/TimeDisplay';
import { PoemDisplay } from '@/components/PoemDisplay';
// 拖拽逻辑已迁移到 WebsiteCard
import { motion, AnimatePresence } from 'framer-motion';
import { EASE_FLUENT } from '@/lib/motionPresets';
import { useTransparency } from '@/contexts/TransparencyContext';
import { useAutoSync } from '@/hooks/useAutoSync';
import EmailVerificationBanner from '@/components/EmailVerificationBanner';
import { LazySettings, LazyWorkspaceModal, preloadWorkspaceModal, preloadSettings } from '@/utils/lazyComponents';
import { useWorkspace } from '@/contexts/WorkspaceContext';
import { faviconCache } from '@/lib/faviconCache';
import { optimizedWallpaperService } from '@/lib/optimizedWallpaperService';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { logger } from '@/utils/logger';
import { customWallpaperManager, CUSTOM_WALLPAPER_CHANGE_EVENT } from '@/lib/customWallpaperManager';
import {
  animateWallpaperRadialReveal,
  consumePendingWallpaperOrigin,
  getDefaultOrigin,
  type TransitionOrigin,
} from '@/lib/radialTransition';
import { toast } from 'sonner';
import OfflineBanner from '@/components/OfflineBanner';
import { getSeasonAtmosphere } from '@/utils/solarTerms';
import {
  shouldApplyOverlay,
  clearAllColorCache,
  extractMonetPalette,
  extractMonetPaletteFromVideo,
} from '@/utils/imageColorAnalyzer';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';

const SnowEffect = lazy(() => import('@/components/effects/SnowEffect'));
const LeafEffect = lazy(() => import('@/components/effects/LeafEffect'));
const CherryBlossom = lazy(() => import('@/components/effects/CherryBlossom'));
const FireflyEffect = lazy(() => import('@/components/effects/Firefly'));
const CardEditModal = lazy(() => import('@/components/CardEditModal'));
const AnnouncementCenter = lazy(() => import('@/components/AnnouncementCenter'));
const ZenFocusPod = lazy(() => import('@/components/ZenFocusPod'));
const CAT_HIDDEN_STORAGE_KEY = 'tomato-cat-hidden';

const AnimatedCat = lazy(() =>
  import('@/components/AnimatedCat').then((m) => ({ default: m.AnimatedCat }))
);

// 暴露给控制台调试用
if (typeof window !== 'undefined') {
  (window as any).clearWallpaperColorCache = clearAllColorCache;
}

interface HomeProps {
  websites: any[];
  setWebsites: React.Dispatch<React.SetStateAction<any[]>>;
  dataInitialized?: boolean;
}

export default function Home({ websites, setWebsites, dataInitialized = true }: HomeProps) {
  const {
    parallaxEnabled,
    wallpaperResolution,
    isSettingsOpen,
    autoSortEnabled,
    isSearchFocused,
    atmosphereMode,
    atmosphereParticleCount,
    atmosphereWindEnabled,
    snowParallaxEnabled,
    darkOverlayMode,
    isSlowMotion,
    setIsSlowMotion,
    setMonetPalette,
    setIsSearchFocused,
  } = useTransparency();
  const { isWorkspaceOpen, setIsWorkspaceOpen } = useWorkspace();
  const { isMobile, getGridClasses, getSearchBarLayout } = useResponsiveLayout();
  const isOnline = useOnlineStatus(); // 检测网络状态

  // 启用自动同步（传递数据初始化状态）
  const { triggerSync } = useAutoSync(websites, dataInitialized);

  // 拖拽排序逻辑（使用函数式更新保持稳定引用，避免单卡变化触发全列表重渲染）
  const moveCard = useCallback((dragIndex: number, hoverIndex: number) => {
    setWebsites((prev) => {
      const newWebsites = [...prev];
      const [removed] = newWebsites.splice(dragIndex, 1);
      newWebsites.splice(hoverIndex, 0, removed);
      return newWebsites;
    });
  }, [setWebsites]);

  const [bgImage, setBgImage] = useState('');
  const [bgOriginalUrl, setBgOriginalUrl] = useState<string | undefined>(); // 原始URL用于收藏检测
  const [bgType, setBgType] = useState<'image' | 'video'>('image'); // 壁纸类型
  const [wallpaperLoaded, setWallpaperLoaded] = useState(false); // 壁纸加载状态
  const [prevBgLayer, setPrevBgLayer] = useState<{ url: string; type: 'image' | 'video' } | null>(null);
  const [customWallpaperRev, setCustomWallpaperRev] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null); // 视频壁纸引用
  const prevBgTimerRef = useRef<number | null>(null);
  const waveRevealRef = useRef<{ active: boolean; origin?: TransitionOrigin }>({ active: false });
  const bgStateRef = useRef<{ url: string; type: 'image' | 'video'; loaded: boolean }>({
    url: '',
    type: 'image',
    loaded: false,
  });
  bgStateRef.current = { url: bgImage, type: bgType, loaded: wallpaperLoaded };

  const preservePrevWallpaperForCrossfade = useCallback((nextUrl: string) => {
    if (prevBgTimerRef.current !== null) {
      window.clearTimeout(prevBgTimerRef.current);
      prevBgTimerRef.current = null;
    }
    const cur = bgStateRef.current;
    if (cur.loaded && cur.url && cur.url !== nextUrl) {
      setPrevBgLayer({ url: cur.url, type: cur.type });
      const origin = consumePendingWallpaperOrigin() ?? getDefaultOrigin();
      waveRevealRef.current = { active: true, origin };
    } else {
      waveRevealRef.current = { active: false };
    }
  }, []);

  const scheduleClearPrevWallpaper = useCallback((delayMs?: number) => {
    if (prevBgTimerRef.current !== null) {
      window.clearTimeout(prevBgTimerRef.current);
    }
    const resolvedDelay = delayMs ?? (waveRevealRef.current.active ? 860 : 560);
    prevBgTimerRef.current = window.setTimeout(() => {
      setPrevBgLayer(null);
      prevBgTimerRef.current = null;
    }, resolvedDelay);
  }, []);

  // 监听自定义壁纸切换/上传事件（无需整页刷新，实时触发径向光波转场）
  useEffect(() => {
    const handleCustomWallpaperChange = () => {
      setCustomWallpaperRev((prev) => prev + 1);
    };
    window.addEventListener(CUSTOM_WALLPAPER_CHANGE_EVENT, handleCustomWallpaperChange);
    return () => {
      window.removeEventListener(CUSTOM_WALLPAPER_CHANGE_EVENT, handleCustomWallpaperChange);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (prevBgTimerRef.current !== null) {
        window.clearTimeout(prevBgTimerRef.current);
      }
    };
  }, []);

  // 视频壁纸可见性检测：不可见时暂停，节省资源
  useEffect(() => {
    if (bgType !== 'video') return;
    const video = videoRef.current;
    if (!video) return;

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [bgType, bgImage]);
  const [showSettings, setShowSettings] = useState(false);
  const [showAddCardModal, setShowAddCardModal] = useState(false);
  const [isAnnouncementOpen, setIsAnnouncementOpen] = useState(false); // 公告弹窗状态
  // 禅意番茄专注舱状态
  const [focusOpen, setFocusOpen] = useState(false);
  const [focusMinimized, setFocusMinimized] = useState(false);
  const [focusInitialMinutes, setFocusInitialMinutes] = useState<number | null>(null);
  const [focusEverOpened, setFocusEverOpened] = useState(false);
  const isFocusExpanded = focusOpen && !focusMinimized;
  // 桌面小猫显隐（持久化）与错峰按需挂载状态
  const [catHidden, setCatHidden] = useState(() => {
    try {
      return window.localStorage.getItem(CAT_HIDDEN_STORAGE_KEY) === '1';
    } catch {
      // ignore
      return false;
    }
  });
  const [catMountReady, setCatMountReady] = useState(false);
  const [catPetSignal, setCatPetSignal] = useState(0);
  const bgDivRef = useRef<HTMLDivElement>(null); // 图片壁纸引用（视差直写 transform 用）
  const [isFavoriting, setIsFavoriting] = useState(false);
  const [isFavorited, setIsFavorited] = useState(false);
  const [isAlreadyFavorited, setIsAlreadyFavorited] = useState(false);
  const [smartOverlayNeeded, setSmartOverlayNeeded] = useState(false); // 智能模式下是否需要遮罩
  const currentCustomIdRef = useRef<string | undefined>(undefined);
  const [todayKey, setTodayKey] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });

  // 跨天检测：长时间开启标签页时自动刷新节气季节氛围
  useEffect(() => {
    const refreshTodayKey = () => {
      const now = new Date();
      const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      setTodayKey((prev) => (prev === key ? prev : key));
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshTodayKey();
      }
    };

    const timer = window.setInterval(refreshTodayKey, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // 氛围模式过渡：维护当前正在显示的效果列表（包含正在退场的）
  type AtmosphereKind = 'snow' | 'leaf' | 'cherry' | 'firefly';
  type MountedEffect = { id: string; kind: AtmosphereKind; isExiting: boolean };
  const [mountedEffects, setMountedEffects] = useState<MountedEffect[]>([]);

  // 解析 auto 模式到具体的氛围类型（四季自动：春樱 · 夏萤 · 秋叶 · 冬雪）
  const resolvedAtmosphere = useMemo<AtmosphereKind | 'off'>(() => {
    if (atmosphereMode === 'auto') {
      return getSeasonAtmosphere();
    }
    if (atmosphereMode === 'off') return 'off';
    return atmosphereMode as AtmosphereKind;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- todayKey 用于跨天触发季节重新计算
  }, [atmosphereMode, todayKey]);

  // 当解析后的氛围变化时，更新挂载列表：旧的标记退场、新的加入
  useEffect(() => {
    setMountedEffects((prev) => {
      const next = prev.map((e) =>
        e.kind === resolvedAtmosphere && !e.isExiting ? e : { ...e, isExiting: true }
      );
      const hasActive = next.some((e) => e.kind === resolvedAtmosphere && !e.isExiting);
      if (resolvedAtmosphere !== 'off' && !hasActive) {
        next.push({
          id: `${resolvedAtmosphere}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          kind: resolvedAtmosphere,
          isExiting: false,
        });
      }
      return next;
    });
  }, [resolvedAtmosphere]);

  const handleEffectExited = useCallback((id: string) => {
    setMountedEffects((prev) => prev.filter((e) => e.id !== id));
  }, []);

  // 阻止空白区域右键菜单
  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      // 检查是否点击在卡片或小猫上（内部会处理自己的右键菜单）
      const target = e.target as HTMLElement;
      const isAllowed =
        Boolean(target.closest('[data-website-card]')) ||
        Boolean(target.closest('[data-cat-interactive]'));

      // 如果不在白名单元素上，阻止默认右键菜单
      if (!isAllowed) {
        e.preventDefault();
      }
    };

    document.addEventListener('contextmenu', handleContextMenu);
    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
    };
  }, []);

  // 鼠标按住空白区域时触发粒子慢放效果
  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      // 检查是否点击在交互元素上（卡片、按钮、输入框、链接等）
      const isInteractiveElement =
        target.closest('[data-website-card]') ||
        target.closest('button') ||
        target.closest('input') ||
        target.closest('textarea') ||
        target.closest('a') ||
        target.closest('[role="button"]') ||
        target.closest('[data-interactive]');

      // 只有点击在空白区域且未处于全屏专注舱时才触发慢放
      if (!isInteractiveElement && !isFocusExpanded) {
        setIsSlowMotion(true);
      }
    };

    const handleMouseUp = () => {
      setIsSlowMotion(false);
    };

    const handleMouseLeave = () => {
      setIsSlowMotion(false);
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [setIsSlowMotion, isFocusExpanded]);

  // 在输入框/可选区域外按住鼠标拖动时，禁止框选延展进搜索框或其他输入控件
  useEffect(() => {
    let isDraggingOutside = false;

    const clearOutsideDrag = () => {
      isDraggingOutside = false;
      document.documentElement.removeAttribute('data-outside-drag');
    };

    const shouldAllowSelectionStart = (target: EventTarget | null): boolean => {
      if (!(target instanceof Node)) return false;
      const el = target instanceof HTMLElement ? target : target.parentElement;
      if (!el) return false;
      return Boolean(
        el.closest(
          'input, textarea, select, label, [contenteditable="true"], .select-text, [data-allow-select], [data-workspace-modal] a'
        )
      );
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      if (shouldAllowSelectionStart(e.target)) {
        clearOutsideDrag();
        return;
      }
      isDraggingOutside = true;
      document.documentElement.setAttribute('data-outside-drag', 'true');
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (isDraggingOutside && (e.buttons & 1) === 0) {
        clearOutsideDrag();
      }
    };

    const handleSelectStart = (e: Event) => {
      if (isDraggingOutside) {
        e.preventDefault();
      }
    };

    document.addEventListener('mousedown', handleMouseDown, true);
    document.addEventListener('selectstart', handleSelectStart, true);
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseup', clearOutsideDrag);
    window.addEventListener('blur', clearOutsideDrag);
    window.addEventListener('dragend', clearOutsideDrag);
    window.addEventListener('contextmenu', clearOutsideDrag);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown, true);
      document.removeEventListener('selectstart', handleSelectStart, true);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', clearOutsideDrag);
      window.removeEventListener('blur', clearOutsideDrag);
      window.removeEventListener('dragend', clearOutsideDrag);
      window.removeEventListener('contextmenu', clearOutsideDrag);
      document.documentElement.removeAttribute('data-outside-drag');
    };
  }, []);

  // 检查当前壁纸是否已收藏
  useEffect(() => {
    const checkIfFavorited = async () => {
      // 壁纸变化时，重置"刚刚收藏成功"的状态
      setIsFavorited(false);

      if (!bgOriginalUrl || wallpaperResolution === 'custom') {
        setIsAlreadyFavorited(false);
        return;
      }

      const favorited = await customWallpaperManager.isUrlAlreadyFavorited(bgOriginalUrl);
      setIsAlreadyFavorited(favorited);
    };

    checkIfFavorited();
  }, [bgOriginalUrl, wallpaperResolution]);

  // 收藏/取消收藏当前壁纸
  const handleFavoriteWallpaper = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // 如果正在操作中，或者没有URL，或者是自定义壁纸，直接返回
    if (isFavoriting || !bgOriginalUrl || wallpaperResolution === 'custom') {
      return;
    }

    setIsFavoriting(true);

    logger.debug('🖱️ 点击壁纸收藏按钮', {
      isAlreadyFavorited,
      bgOriginalUrl,
      wallpaperResolution
    });

    try {
      if (isAlreadyFavorited) {
        // 取消收藏逻辑
        logger.debug('🔄 尝试取消收藏...', { bgOriginalUrl });
        const id = await customWallpaperManager.getWallpaperIdByUrl(bgOriginalUrl);

        if (id) {
          logger.debug('🆔 找到壁纸ID，正在删除', { id });
          const success = await customWallpaperManager.deleteWallpaper(id);
          if (success) {
            setIsAlreadyFavorited(false);
            setIsFavorited(false);
            logger.debug('🗑️ 壁纸取消收藏成功', { id });
          } else {
            logger.warn('❌ 壁纸取消收藏失败');
          }
        } else {
          logger.warn('❌ 无法找到对应壁纸ID，无法取消收藏', { bgOriginalUrl });
          // 强制重置状态，避免UI卡死在已收藏状态
          setIsAlreadyFavorited(false);
          setIsFavorited(false);
        }
      } else {
        // 收藏逻辑
        // 使用原始 Unsplash URL 下载并保存壁纸
        const result = await customWallpaperManager.downloadAndSaveFromUrl(
          bgOriginalUrl, // 使用原始URL而不是Blob URL
          `unsplash-${wallpaperResolution}-${Date.now()}.jpg`
        );

        if (result.success) {
          setIsFavorited(true);
          setIsAlreadyFavorited(true); // 标记为已收藏
          logger.debug('✅ 壁纸收藏成功', { id: result.id });

          // 3秒后隐藏"收藏成功"提示（但保持已收藏状态）
          setTimeout(() => {
            setIsFavorited(false);
          }, 3000);
        } else {
          logger.warn('❌ 壁纸收藏失败', result.error);
          // 如果是重复收藏的错误，更新状态
          if (result.error?.includes('已经在你的收藏中')) {
            setIsAlreadyFavorited(true);
          }
        }
      }
    } catch (error) {
      logger.error('操作壁纸收藏状态时出错', error);
    } finally {
      setIsFavoriting(false);
    }
  };

  const darkOverlayModeRef = useRef(darkOverlayMode);
  darkOverlayModeRef.current = darkOverlayMode;
  const lastColorCheckedUrlRef = useRef<string>('');

  // 壁纸加载 - 统一处理挂载、分辨率变化及后台更新推送
  // 注意：所有日期检测逻辑都在 optimizedWallpaperService 中统一处理
  useEffect(() => {
    let cancelled = false;

    const applyImageWallpaper = (url: string, originalUrl?: string, isColdStart = false) => {
      if (cancelled || !url) return;

      preservePrevWallpaperForCrossfade(url);
      setWallpaperLoaded(false);

      const img = new Image();
      if (!url.startsWith('blob:') && !url.startsWith('/')) {
        img.crossOrigin = 'anonymous';
      }

      img.onload = async () => {
        if (cancelled) return;

        // 冷启动图片就绪后再后台写入 IndexedDB（优先命中浏览器 CORS 缓存，避免并发双发下载）
        if (isColdStart && wallpaperResolution !== 'custom') {
          optimizedWallpaperService.confirmColdStartRendered(wallpaperResolution);
        }

        // 智能遮罩模式：直接复用已解码的 img 元素采样颜色，避免二次创建 Image
        const wallpaperId =
          wallpaperResolution === 'custom'
            ? currentCustomIdRef.current || 'current-custom'
            : undefined;
        if (darkOverlayModeRef.current === 'smart') {
          try {
            const needsOverlay = await shouldApplyOverlay(url, wallpaperId, img);
            lastColorCheckedUrlRef.current = url;
            if (!cancelled) {
              setSmartOverlayNeeded(needsOverlay);
              logger.debug('🎨 智能遮罩检测结果:', needsOverlay ? '需要遮罩' : '不需要遮罩');
            }
          } catch (error) {
            logger.warn('壁纸颜色分析失败:', error);
            if (!cancelled) {
              setSmartOverlayNeeded(false);
            }
          }
        }

        // 莫奈动态取色：直接复用已解码的 img 元素轻量采样（命中缓存时零开销）
        try {
          const palette = await extractMonetPalette(url, wallpaperId, img);
          if (!cancelled) {
            setMonetPalette(palette);
          }
        } catch (error) {
          logger.warn('莫奈调色板提取失败:', error);
        }

        setBgImage(url);
        setBgOriginalUrl(originalUrl);

        // 延迟一帧设置加载完成，确保transition生效
        requestAnimationFrame(() => {
          if (!cancelled) {
            setWallpaperLoaded(true);
            scheduleClearPrevWallpaper();
          }
        });
      };

      img.onerror = () => {
        if (cancelled) return;
        if (isColdStart && wallpaperResolution !== 'custom') {
          optimizedWallpaperService.confirmColdStartRendered(wallpaperResolution);
        }
        setBgImage(url);
        setBgOriginalUrl(originalUrl);
        setWallpaperLoaded(true);
        scheduleClearPrevWallpaper();
      };

      img.src = url;
    };

    const loadWallpaper = async () => {
      try {
        logger.debug('🖼️ 开始加载壁纸，分辨率:', wallpaperResolution);

        // 自定义壁纸：直接读取 localStorage 元数据判断类型（避免全量读取 IndexedDB 缩略图）
        let isVideo = false;
        if (wallpaperResolution === 'custom') {
          const currentId = await customWallpaperManager.getCurrentWallpaperId();
          currentCustomIdRef.current = currentId || 'current-custom';
          const currentMeta = customWallpaperManager.getWallpaperMetadataById(currentId);
          isVideo = currentMeta?.type === 'video';
        } else {
          currentCustomIdRef.current = undefined;
        }
        if (cancelled) return;
        setBgType(isVideo ? 'video' : 'image');

        // 调用壁纸服务获取壁纸（日期检测和缓存逻辑在服务中统一处理）
        const result = await optimizedWallpaperService.getWallpaper(wallpaperResolution);
        if (cancelled) return;

        if (result.url) {
          logger.debug(result.isFromCache ? '📦 使用缓存壁纸' : '🌐 加载新壁纸', {
            isToday: result.isToday,
            needsUpdate: result.needsUpdate,
            type: isVideo ? 'video' : 'image',
          });

          if (isVideo) {
            // 视频壁纸：直接设置，由 <video> 元素处理加载
            preservePrevWallpaperForCrossfade(result.url);
            setWallpaperLoaded(false);
            setBgImage(result.url);
            setBgOriginalUrl(result.originalUrl);
            // 视频 loadeddata 事件中设置 wallpaperLoaded
          } else {
            applyImageWallpaper(result.url, result.originalUrl, !result.isFromCache);
          }

          // 如果缓存的不是今天的壁纸，记录警告
          if (!result.isToday && result.isFromCache) {
            logger.warn('⚠️ 使用的是过期壁纸缓存，后台正在更新');
          }
        } else {
          logger.warn('❌ 无法获取壁纸，等待后台重试');
          setBgImage('');
          setBgOriginalUrl(undefined);
          setMonetPalette(null);
          setWallpaperLoaded(true); // 确保不会一直透明
        }
      } catch (error) {
        logger.warn('获取壁纸失败:', error);
        if (!cancelled) {
          setBgImage('');
          setBgOriginalUrl(undefined);
          setMonetPalette(null);
          setWallpaperLoaded(true); // 确保不会一直透明
        }
      }
    };

    const unsubscribe = optimizedWallpaperService.subscribe((update) => {
      if (
        !cancelled &&
        update.resolution === wallpaperResolution &&
        wallpaperResolution !== 'custom'
      ) {
        logger.debug('✨ 收到后台壁纸更新推送，自动刷新显示');
        setBgType('image');
        applyImageWallpaper(update.url, update.originalUrl, false);
      }
    });

    loadWallpaper();

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [wallpaperResolution, customWallpaperRev, setMonetPalette, preservePrevWallpaperForCrossfade, scheduleClearPrevWallpaper]); // 分辨率或自定义壁纸变化时重新加载

  // 智能遮罩模式切换时重新检测颜色（跳过刚刚在 img.onload 中已分析过的相同壁纸）
  useEffect(() => {
    if (darkOverlayMode === 'smart' && bgImage) {
      if (lastColorCheckedUrlRef.current === bgImage) {
        return;
      }
      const checkColor = async () => {
        try {
          const wallpaperId =
            wallpaperResolution === 'custom'
              ? currentCustomIdRef.current || 'current-custom'
              : undefined;
          const needsOverlay = await shouldApplyOverlay(bgImage, wallpaperId);
          lastColorCheckedUrlRef.current = bgImage;
          setSmartOverlayNeeded(needsOverlay);
          logger.debug('🎨 模式切换触发颜色检测:', needsOverlay ? '需要遮罩' : '不需要遮罩');
        } catch (error) {
          logger.warn('壁纸颜色分析失败:', error);
          setSmartOverlayNeeded(false);
        }
      };
      checkColor();
    } else if (darkOverlayMode !== 'smart') {
      lastColorCheckedUrlRef.current = '';
      setSmartOverlayNeeded(false);
    }
  }, [darkOverlayMode, bgImage, wallpaperResolution]);

  // 根据设置决定是否自动排序卡片
  const displayWebsites = useMemo(() => {
    return autoSortEnabled
      ? [...websites].sort((a, b) => {
        // 首先按访问次数降序排序
        const visitDiff = (b.visitCount || 0) - (a.visitCount || 0);
        if (visitDiff !== 0) return visitDiff;

        // 如果访问次数相同，按最后访问时间降序排序
        const dateA = new Date(a.lastVisit || '2000-01-01').getTime();
        const dateB = new Date(b.lastVisit || '2000-01-01').getTime();
        return dateB - dateA;
      })
      : websites;
  }, [websites, autoSortEnabled]);

  // 原始索引映射：id -> 在 websites 原数组中的索引，O(1) 查询，避免渲染时 findIndex 的 O(n²)
  // 仅在自动排序启用时需要（关闭时直接用渲染下标 idx），但无条件构建以保持依赖简单
  const originalIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    websites.forEach((w, i) => {
      map.set(w.id, i);
    });
    return map;
  }, [websites]);

  const handleSaveCard = useCallback((updatedCard: {
    id: string;
    name: string;
    url: string;
    favicon: string;
    tags: string[];
    note?: string;
    visitCount?: number;
    lastVisit?: string;
  }) => {
    setWebsites((prev) =>
      prev.map((card) => (card.id === updatedCard.id ? { ...card, ...updatedCard } : card))
    );
  }, [setWebsites]);

  const handleDelete = useCallback((id: string) => {
    setWebsites((prev) => prev.filter((card) => card.id !== id));
  }, [setWebsites]);

  // 打开新增卡片弹窗 / 设置弹窗 / 专注舱 / 小猫互动（稳定引用，避免内联函数击穿子组件 memo）
  const handleAddCard = useCallback(() => setShowAddCardModal(true), []);
  const handleOpenSettings = useCallback(() => setShowSettings(true), []);
  const handleOpenFocus = useCallback((minutes?: number) => {
    setIsSearchFocused(false);
    setFocusInitialMinutes(typeof minutes === 'number' && Number.isFinite(minutes) ? minutes : null);
    setFocusEverOpened(true);
    setFocusOpen(true);
    setFocusMinimized(false);
  }, [setIsSearchFocused]);
  // 桌面小猫错峰挂载：等待壁纸就绪后再空闲加载，避开首屏带宽竞争（慢网 2.2s 兜底）
  useEffect(() => {
    if (isMobile || catHidden || catMountReady) return;
    let idleId: number | null = null;
    const delayMs = wallpaperLoaded ? 350 : 2200;
    const timer = window.setTimeout(() => {
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      };
      if (typeof win.requestIdleCallback === 'function') {
        idleId = win.requestIdleCallback(() => setCatMountReady(true), { timeout: 600 });
      } else {
        setCatMountReady(true);
      }
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
      const win = window as Window & { cancelIdleCallback?: (id: number) => void };
      if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
    };
  }, [isMobile, catHidden, catMountReady, wallpaperLoaded]);

  const handleToggleCat = useCallback(() => {
    if (catHidden) {
      setCatHidden(false);
      try {
        window.localStorage.removeItem(CAT_HIDDEN_STORAGE_KEY);
      } catch {
        // ignore
      }
      setCatMountReady(true);
      setCatPetSignal((n) => n + 1);
      toast.success('小猫出来啦~');
    } else {
      setCatMountReady(true);
      setCatPetSignal((n) => n + 1);
      toast.success('摸摸小猫 🐾');
    }
  }, [catHidden]);
  const handleHideCat = useCallback(() => {
    setCatHidden(true);
    try {
      window.localStorage.setItem(CAT_HIDDEN_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
    toast('小猫回窝休息啦，输入 /cat 可随时召唤');
  }, []);

  // 页面空闲时仅对尚未本地缓存的自动图标做一次轻量补全（避免与视口懒加载重复抢并发）
  useEffect(() => {
    if (!isOnline || websites.length === 0) return;

    let idleId: number | null = null;
    const timer = setTimeout(() => {
      const run = () => {
        faviconCache.preloadFavicons(websites).catch((err) => {
          logger.warn('增量预加载图标失败:', err);
        });
      };
      if ('requestIdleCallback' in window) {
        idleId = (window as any).requestIdleCallback(run, { timeout: 3000 });
      } else {
        run();
      }
    }, 2500);

    return () => {
      clearTimeout(timer);
      if (idleId !== null && 'cancelIdleCallback' in window) {
        (window as any).cancelIdleCallback(idleId);
      }
    };
  }, [websites, isOnline]);

  // 壁纸视差与聚焦缩放：ref 驱动 + 帧率无关指数阻尼（RAF Lerp）+ 收敛自动停机
  const isOverlayActive =
    showSettings || isSettingsOpen || isWorkspaceOpen || isAnnouncementOpen || showAddCardModal;
  const parallaxActive =
    parallaxEnabled && !isOverlayActive && !isSearchFocused && !isFocusExpanded && !isMobile;

  const initialOffsetY = !isOnline ? 60 : 0;
  const currentTransformRef = useRef({ x: 0, y: initialOffsetY, scale: 1 });
  const targetTransformRef = useRef({ x: 0, y: initialOffsetY, scale: 1 });
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const parallaxRafRef = useRef<number | null>(null);
  const parallaxLastTimeRef = useRef<number | null>(null);

  const applyWallpaperTransform = useCallback(() => {
    const el = videoRef.current ?? bgDivRef.current;
    if (!el) return;
    const { x, y, scale } = currentTransformRef.current;
    el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
  }, []);

  const startParallaxLoop = useCallback(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      if (parallaxRafRef.current !== null) {
        cancelAnimationFrame(parallaxRafRef.current);
        parallaxRafRef.current = null;
      }
      parallaxLastTimeRef.current = null;
      currentTransformRef.current = { ...targetTransformRef.current };
      applyWallpaperTransform();
      return;
    }

    if (parallaxRafRef.current !== null) return;

    const step = (now: number) => {
      const dt =
        parallaxLastTimeRef.current === null
          ? 1 / 60
          : Math.min((now - parallaxLastTimeRef.current) / 1000, 0.05);
      parallaxLastTimeRef.current = now;

      const cur = currentTransformRef.current;
      const tgt = targetTransformRef.current;
      const posAlpha = 1 - Math.exp(-9 * dt);
      const scaleAlpha = 1 - Math.exp(-7.5 * dt);

      cur.x += (tgt.x - cur.x) * posAlpha;
      cur.y += (tgt.y - cur.y) * posAlpha;
      cur.scale += (tgt.scale - cur.scale) * scaleAlpha;

      if (
        Math.abs(tgt.x - cur.x) < 0.05 &&
        Math.abs(tgt.y - cur.y) < 0.05 &&
        Math.abs(tgt.scale - cur.scale) < 0.0002
      ) {
        cur.x = tgt.x;
        cur.y = tgt.y;
        cur.scale = tgt.scale;
        applyWallpaperTransform();
        parallaxRafRef.current = null;
        parallaxLastTimeRef.current = null;
        return;
      }

      applyWallpaperTransform();
      parallaxRafRef.current = requestAnimationFrame(step);
    };

    parallaxRafRef.current = requestAnimationFrame(step);
  }, [applyWallpaperTransform]);

  // 壁纸类型或源切换挂载时，立即同步当前 transform，并在切图时触发实景径向光波扩散
  useLayoutEffect(() => {
    applyWallpaperTransform();
  }, [bgType, bgImage, applyWallpaperTransform]);

  useLayoutEffect(() => {
    if (!wallpaperLoaded || !waveRevealRef.current.active) return;
    const el = videoRef.current ?? bgDivRef.current;
    if (!el) return;
    const origin = waveRevealRef.current.origin;
    waveRevealRef.current = { active: false };
    const duration = animateWallpaperRadialReveal(el, origin);
    if (duration > 0) {
      scheduleClearPrevWallpaper(duration + 80);
    }
  }, [wallpaperLoaded, bgType, bgImage, scheduleClearPrevWallpaper]);

  // 组件卸载时取消未完成的插值帧
  useEffect(() => {
    return () => {
      if (parallaxRafRef.current !== null) {
        cancelAnimationFrame(parallaxRafRef.current);
        parallaxRafRef.current = null;
      }
    };
  }, []);

  // 监听视差状态、断网偏移与鼠标移动
  useEffect(() => {
    const offsetY = !isOnline ? 60 : 0;

    if (!parallaxActive) {
      targetTransformRef.current = {
        x: 0,
        y: offsetY,
        scale: isFocusExpanded ? 1.06 : 1,
      };
      startParallaxLoop();
      return;
    }

    if (lastPointerRef.current) {
      targetTransformRef.current = {
        x: -lastPointerRef.current.x * 0.02,
        y: -lastPointerRef.current.y * 0.02 + offsetY,
        scale: 1.05,
      };
      startParallaxLoop();
    } else {
      targetTransformRef.current = { x: 0, y: offsetY, scale: 1 };
      startParallaxLoop();
    }

    const handleMouseMove = (e: MouseEvent) => {
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      targetTransformRef.current = {
        x: -e.clientX * 0.02,
        y: -e.clientY * 0.02 + offsetY,
        scale: 1.05,
      };
      startParallaxLoop();
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, [parallaxActive, isOnline, isFocusExpanded, startParallaxLoop]);

  // 仅保留一份稳定的空闲图标预缓存逻辑（已在上方合并）

  // 响应式布局配置
  const getResponsiveClasses = () => {
    const searchBarLayout = getSearchBarLayout();
    const gridClasses = getGridClasses();

    return {
      container: `relative min-h-[100dvh] select-none ${isMobile ? 'pt-[12vh]' : 'pt-[33vh]'}`,
      searchContainer: searchBarLayout.containerClass,
      cardContainer: `${isMobile ? 'pt-2 pb-4' : 'pt-16 pb-8'} px-2 max-w-6xl mx-auto`,
      gridLayout: gridClasses,
      userInfo: isMobile ? 'fixed top-2 right-2 z-40 scale-90' : 'fixed top-4 right-4 z-40',
      workspaceButton: isMobile ? 'fixed top-2 left-2 z-40 scale-90' : 'fixed top-4 left-4 z-40',
      settingsButton: isMobile
        ? 'fixed bottom-4 right-4 z-[9999] p-3'
        : 'fixed bottom-4 right-4 z-[9999]',
    };
  };

  const classes = getResponsiveClasses();

  return (
    <>
      {/* 离线检测横幅 */}
      <OfflineBanner isOffline={!isOnline} />

      {/* 邮箱验证横幅 */}
      <EmailVerificationBanner />

      {/* 旧壁纸交叉溶解缓冲层 */}
      {prevBgLayer && prevBgLayer.url && (
        prevBgLayer.type === 'video' ? (
          <video
            className="fixed top-0 left-0 w-full h-full object-cover -z-[11] pointer-events-none"
            src={prevBgLayer.url}
            muted
            playsInline
          />
        ) : (
          <div
            className="fixed top-0 left-0 w-full h-full -z-[11] pointer-events-none"
            style={{
              backgroundImage: `url(${prevBgLayer.url})`,
              backgroundSize: 'cover',
              backgroundPosition: isMobile ? 'center center' : 'center top',
              backgroundRepeat: 'no-repeat',
            }}
          />
        )
      )}

      {/* 壁纸背景层 - 响应式优化 */}
      {bgType === 'video' && bgImage ? (
        <video
          key={bgImage}
          ref={videoRef}
          className="fixed top-0 left-0 w-full h-full object-cover -z-10"
          src={bgImage}
          autoPlay
          loop
          muted
          playsInline
          onLoadedData={() => {
            if (videoRef.current) {
              const palette = extractMonetPaletteFromVideo(
                videoRef.current,
                currentCustomIdRef.current || 'current-custom'
              );
              setMonetPalette(palette);
            }
            requestAnimationFrame(() => {
              setWallpaperLoaded(true);
              scheduleClearPrevWallpaper();
            });
          }}
          onError={() => {
            setWallpaperLoaded(true);
            setPrevBgLayer(null);
            setBgImage(''); // 清空视频 URL，避免降级后被当作图片重复请求
            setMonetPalette(null);
            setBgType('image'); // 降级为图片模式
          }}
          style={{
            opacity: wallpaperLoaded ? 1 : 0,
            transition: waveRevealRef.current.active ? 'none' : 'opacity 0.52s ease-out',
            willChange: parallaxActive || wallpaperLoaded ? 'transform' : 'auto',
          }}
        />
      ) : (
        <div
          key={bgImage || 'bg-empty'}
          ref={bgDivRef}
          className="fixed top-0 left-0 w-full h-full -z-10"
          style={{
            backgroundImage: bgImage ? `url(${bgImage})` : undefined,
            backgroundSize: 'cover',
            backgroundPosition: isMobile ? 'center center' : 'center top',
            backgroundRepeat: 'no-repeat',
            opacity: wallpaperLoaded ? 1 : 0,
            transition: waveRevealRef.current.active ? 'none' : 'opacity 0.52s ease-out',
            willChange: parallaxActive || wallpaperLoaded ? 'transform' : 'auto',
          }}
        />
      )}



      {/* 黑色遮罩层 - 暗角滤镜效果 */}
      {bgImage && (darkOverlayMode === 'always' || (darkOverlayMode === 'smart' && smartOverlayNeeded)) && (
        <div
          className="fixed top-0 left-0 w-full h-full"
          style={{
            background: 'radial-gradient(ellipse 80% 80% at center, rgba(0, 0, 0, 0.1) 0%, rgba(0, 0, 0, 0.15) 40%, rgba(0, 0, 0, 0.4) 70%, rgba(0, 0, 0, 0.7) 100%)',
            zIndex: -9,
            pointerEvents: 'none',
            transform: `translateY(${!isOnline ? 60 : 0}px)`,
            transition: 'opacity 0.5s ease-out, transform 0.5s cubic-bezier(0.4, 0, 0.2, 1)',
          }}
        />
      )}

      {/* 氛围效果：通过 mountedEffects 列表按需懒加载当前模式（弹窗激活时自动暂停重绘以保帧率） */}
      {mountedEffects.length > 0 && (
        <Suspense fallback={null}>
          {(() => {
            const atmosphereParallaxMode =
              isOverlayActive || isSearchFocused || isMobile
                ? 'off'
                : snowParallaxEnabled
                  ? 'always'
                  : 'drag';

            return mountedEffects.map((effect) => {
              const onExit = () => handleEffectExited(effect.id);
              switch (effect.kind) {
                case 'snow':
                  return (
                    <SnowEffect
                      key={effect.id}
                      particleCount={atmosphereParticleCount * 6}
                      windEnabled={atmosphereWindEnabled}
                      isSlowMotion={isSlowMotion}
                      isPaused={isOverlayActive}
                      isExiting={effect.isExiting}
                      onExitComplete={onExit}
                      parallaxMode={atmosphereParallaxMode}
                      isSearchFocused={isSearchFocused}
                      interactive={!isMobile}
                    />
                  );
                case 'leaf':
                  return (
                    <LeafEffect
                      key={effect.id}
                      particleCount={atmosphereParticleCount * 4}
                      windEnabled={atmosphereWindEnabled}
                      isSlowMotion={isSlowMotion}
                      isPaused={isOverlayActive}
                      isExiting={effect.isExiting}
                      onExitComplete={onExit}
                      parallaxMode={atmosphereParallaxMode}
                      isSearchFocused={isSearchFocused}
                      interactive={!isMobile}
                    />
                  );
                case 'cherry':
                  return (
                    <CherryBlossom
                      key={effect.id}
                      particleCount={atmosphereParticleCount * 5}
                      windEnabled={atmosphereWindEnabled}
                      isSlowMotion={isSlowMotion}
                      isPaused={isOverlayActive}
                      isExiting={effect.isExiting}
                      onExitComplete={onExit}
                      parallaxMode={atmosphereParallaxMode}
                      isSearchFocused={isSearchFocused}
                      interactive={!isMobile}
                    />
                  );
                case 'firefly':
                  return (
                    <FireflyEffect
                      key={effect.id}
                      particleCount={atmosphereParticleCount * 2}
                      isSlowMotion={isSlowMotion}
                      isPaused={isOverlayActive}
                      isExiting={effect.isExiting}
                      onExitComplete={onExit}
                      parallaxMode={atmosphereParallaxMode}
                      isSearchFocused={isSearchFocused}
                    />
                  );
                default:
                  return null;
              }
            });
          })()}
        </Suspense>
      )}



      <motion.div
        className={classes.container}
        animate={{
          opacity: isFocusExpanded ? 0 : 1,
          scale: isFocusExpanded ? 0.97 : 1,
        }}
        transition={{ duration: 0.28, ease: EASE_FLUENT }}
        style={{ pointerEvents: isFocusExpanded ? 'none' : 'auto' }}
      >
        {/* SEO 导航 - 视觉上隐藏但对搜索引擎可见 */}
        <nav className="sr-only">
          <ul>
            <li>
              <a href="#main-content">主要内容</a>
            </li>
            <li>
              <a href="#search">搜索功能</a>
            </li>
            <li>
              <a href="#bookmarks">书签收藏</a>
            </li>
          </ul>
        </nav>

        <div className={`${classes.searchContainer} relative`} id="main-content">
          {/* SEO H1 标签 - 视觉上隐藏但对搜索引擎可见 */}
          <h1 className="sr-only">
            你好呀，这里是一个AI友好的个性化便签页面，创作者：江江 和 claude coze kiro coplit
            页面美观好用，有诸多彩蛋（**新标签页**，**new tab**,**AI tab**,**notion
            tab**,**个性化**，**标签页**）
          </h1>
          {/* SEO 描述段落 - 视觉上隐藏但对搜索引擎可见 */}
          <p className="sr-only">
            这是一个由江江创作的个性化便签页面，结合了 Claude、Coze、Kiro、Copilot 等AI工具的协助。
            页面设计美观实用，包含多个有趣的彩蛋功能，为用户提供优质的书签管理体验。
          </p>
          {/* 时间组件始终渲染，通过透明度控制显示，避免影响布局 */}
          <TimeDisplay onOpenFocus={handleOpenFocus} />
          <SearchBar
            websites={websites}
            onOpenSettings={handleOpenSettings}
            onTriggerSync={triggerSync}
            onOpenFocus={handleOpenFocus}
            onToggleCat={handleToggleCat}
          />
        </div>

        <div className={classes.cardContainer}>
          <motion.div
            className={classes.gridLayout}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.34, delay: 0.06, ease: EASE_FLUENT }}
          >
            {displayWebsites.map((website, idx) => {
              // 当启用自动排序时，从预构建的 Map O(1) 取原始索引；否则直接用渲染下标
              const originalIndex = autoSortEnabled
                ? originalIndexMap.get(website.id) ?? idx
                : idx;

              return (
                <WebsiteCard
                  key={website.id}
                  {...website}
                  index={originalIndex}
                  moveCard={moveCard}
                  onSave={handleSaveCard}
                  onDelete={handleDelete}
                  onCardSave={triggerSync}
                  onAddCard={handleAddCard}
                />
              );
            })}
          </motion.div>
        </div>

        <AnimatePresence>
          {showSettings && (
            <LazySettings
              onClose={() => setShowSettings(false)}
              websites={websites}
              setWebsites={setWebsites}
              onSettingsClose={triggerSync}
            />
          )}
        </AnimatePresence>

        {/* 工作空间触发按钮 - 响应式调整 */}
        <motion.div
          className={classes.workspaceButton}
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{
            opacity: isSearchFocused ? 0 : 1,
            scale: isSearchFocused ? 0.85 : 1,
          }}
          whileTap={{ scale: 0.92 }}
          transition={{ duration: 0.24, delay: isSearchFocused ? 0 : 0.16, ease: EASE_FLUENT }}
          style={{ pointerEvents: isSearchFocused ? 'none' : 'auto' }}
          onMouseEnter={preloadWorkspaceModal} // 鼠标悬停时预加载工作空间组件
          onFocus={preloadWorkspaceModal}
        >
          <div className="relative group">
            <button
              onClick={() => setIsWorkspaceOpen(true)}
              className="flex items-center justify-center p-2 transition-transform duration-150 ease-out cursor-pointer hover:scale-110 active:scale-95"
              aria-label="工作空间"
            >
              <i
                className={`fa-solid fa-briefcase text-white/75 group-hover:text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)] transition-colors duration-150 ${isMobile ? 'text-sm' : 'text-lg'}`}
              ></i>
            </button>

            {/* 自定义悬停提示 */}
            <div className="acrylic-tooltip absolute left-1/2 -translate-x-1/2 top-full mt-2 px-2.5 py-1 text-[0.7rem] rounded-lg whitespace-nowrap opacity-0 -translate-y-1 scale-95 group-hover:opacity-100 group-hover:translate-y-0 group-hover:scale-100 transition-[opacity,transform] duration-150 ease-out pointer-events-none z-50">
              工作空间
            </div>
          </div>
        </motion.div>

        {/* 收藏壁纸按钮 - 右上角，仅在搜索框聚焦且不是自定义壁纸时显示 */}
        {wallpaperResolution !== 'custom' && bgImage && (
          <motion.div
            className={isMobile ? 'fixed top-2 right-2 z-40 scale-90' : 'fixed top-4 right-4 z-40'}
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{
              opacity: isSearchFocused ? 1 : 0,
              scale: isSearchFocused ? 1 : 0.85,
            }}
            whileTap={{ scale: 0.92 }}
            transition={{ duration: 0.22, ease: EASE_FLUENT }}
            style={{ pointerEvents: isSearchFocused ? 'auto' : 'none' }}
          >
            <div className="relative group">
              <button
                onClick={handleFavoriteWallpaper}
                onMouseDown={(e) => e.preventDefault()} // 阻止焦点转移，保持搜索框聚焦状态
                disabled={isFavoriting}
                data-acrylic-specular
                className="relative acrylic-tinted rounded-full w-10 h-10 flex items-center justify-center transition-transform duration-200 cursor-pointer hover:scale-110 active:scale-95 disabled:cursor-default"
              >
                {isFavoriting ? (
                  <i className="fa-solid fa-spinner fa-spin relative z-[3] text-white/85 text-lg drop-shadow-lg"></i>
                ) : (
                  <i
                    className={`fa-${isAlreadyFavorited || isFavorited ? 'solid' : 'regular'} fa-heart relative z-[3] transition-[color,transform] duration-200 drop-shadow-lg ${isAlreadyFavorited || isFavorited
                      ? 'text-red-500 text-xl scale-105'
                      : 'text-white/80 hover:text-white text-lg'
                      }`}
                  ></i>
                )}
              </button>

              {/* hover提示文字 - 未收藏时 */}
              {!isFavoriting && !isFavorited && !isAlreadyFavorited && (
                <div className="acrylic-tooltip absolute right-0 top-full mt-2 px-3.5 py-1.5 text-xs rounded-xl whitespace-nowrap opacity-0 -translate-y-1 scale-95 group-hover:opacity-100 group-hover:translate-y-0 group-hover:scale-100 transition-[opacity,transform] duration-150 ease-out pointer-events-none z-50">
                  喜欢此壁纸？点击拿下
                </div>
              )}

              {/* hover提示文字 - 已收藏时 */}
              {!isFavoriting && isAlreadyFavorited && !isFavorited && (
                <div
                  className="acrylic-tooltip absolute right-0 top-full mt-2 px-3.5 py-1.5 text-xs rounded-xl whitespace-nowrap opacity-0 -translate-y-1 scale-95 group-hover:opacity-100 group-hover:translate-y-0 group-hover:scale-100 transition-[opacity,transform] duration-150 ease-out pointer-events-none z-50"
                  style={{ borderColor: 'rgba(248, 113, 113, 0.45)' }}
                >
                  ❤️ 已收藏 · 点击取消
                </div>
              )}

              {/* 收藏成功提示 */}
              <AnimatePresence>
                {isFavorited && (
                  <motion.div
                    initial={{ opacity: 0, y: -4, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.95 }}
                    transition={{ duration: 0.16, ease: EASE_FLUENT }}
                    className="acrylic-tooltip absolute right-0 top-full mt-2 px-3.5 py-1.5 text-xs rounded-xl whitespace-nowrap z-50"
                    style={{ borderColor: 'rgba(52, 211, 153, 0.45)' }}
                  >
                    ✅ 已添加到壁纸库
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}

        {/* 设置触发按钮 - 右下角 */}
        <motion.div
          className={classes.settingsButton}
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{
            opacity: isSearchFocused ? 0 : 1,
            scale: isSearchFocused ? 0.85 : 1,
          }}
          whileTap={{ scale: 0.92 }}
          transition={{ duration: 0.24, delay: isSearchFocused ? 0 : 0.16, ease: EASE_FLUENT }}
          style={{ pointerEvents: isSearchFocused ? 'none' : 'auto' }}
          onMouseEnter={preloadSettings} // 鼠标悬停时预加载设置组件
          onFocus={preloadSettings}
        >
          <div className="relative group">
            <button
              onClick={() => setShowSettings(true)}
              className="p-2 text-white/75 hover:text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)] transition-[color,transform] duration-150 ease-out hover:scale-110 active:scale-95 cursor-pointer"
              aria-label="设置"
            >
              <i className={`fa-solid fa-sliders ${isMobile ? 'text-base' : 'text-lg'}`}></i>
            </button>

            {/* 自定义悬停提示 */}
            <div className="acrylic-tooltip absolute right-1/2 translate-x-1/2 bottom-full mb-2 px-2.5 py-1 text-[0.7rem] rounded-lg whitespace-nowrap opacity-0 translate-y-1 scale-95 group-hover:opacity-100 group-hover:translate-y-0 group-hover:scale-100 transition-[opacity,transform] duration-150 ease-out pointer-events-none z-50">
              设置
            </div>
          </div>
        </motion.div>

        {/* 公告中心入口 - 左下角（异步按需加载） */}
        <Suspense fallback={null}>
          <AnnouncementCenter
            isVisible={!isSearchFocused}
            onOpenChange={setIsAnnouncementOpen}
          />
        </Suspense>

        {/* 诗句显示 - 页面下方 */}
        <PoemDisplay />

        {/* 动画猫 - 仅在非移动端、未隐藏且首屏壁纸让出带宽后按需异步加载 */}
        {!isMobile && !catHidden && catMountReady && (
          <Suspense fallback={null}>
            <AnimatedCat
              isPaused={isOverlayActive}
              isDimmed={isSearchFocused || isFocusExpanded}
              atmosphereKind={resolvedAtmosphere}
              isHidden={catHidden}
              onHide={handleHideCat}
              petSignal={catPetSignal}
            />
          </Suspense>
        )}

        {/* 工作空间模态框 */}
        <LazyWorkspaceModal isOpen={isWorkspaceOpen} onClose={() => setIsWorkspaceOpen(false)} />

        {/* 新增卡片模态框 */}
        <Suspense fallback={null}>
          <AnimatePresence>
            {showAddCardModal && (
              <CardEditModal
                key="home-create-card"
                mode="create"
                id=""
                name=""
                url=""
                favicon=""
                tags={[]}
                note=""
                onClose={() => setShowAddCardModal(false)}
                onSave={(data) => {
                  // 创建新卡片
                  const newCard = {
                    ...data,
                    id: `card-${Date.now()}`,
                    visitCount: 0,
                    lastVisit: new Date().toISOString().split('T')[0],
                  };
                  setWebsites((prev) => [...prev, newCard]);
                  setShowAddCardModal(false);
                  triggerSync();
                }}
              />
            )}
          </AnimatePresence>
        </Suspense>
      </motion.div>

      {/* 禅意番茄专注舱（首次打开后按需懒加载挂载，位于前景淡出层之外） */}
      {focusEverOpened && (
        <Suspense fallback={null}>
          <ZenFocusPod
            isOpen={focusOpen}
            isMinimized={focusMinimized}
            initialFocusMinutes={focusInitialMinutes}
            resolvedAtmosphere={resolvedAtmosphere}
            onClose={() => {
              setFocusOpen(false);
              setFocusMinimized(false);
              setFocusInitialMinutes(null);
            }}
            onMinimize={() => setFocusMinimized(true)}
            onExpand={() => {
              setIsSearchFocused(false);
              setFocusMinimized(false);
            }}
          />
        </Suspense>
      )}
    </>
  );
}
