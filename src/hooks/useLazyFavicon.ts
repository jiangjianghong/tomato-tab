import { useState, useEffect, useRef, useCallback, RefObject } from 'react';
import { faviconCache } from '@/lib/faviconCache';
import { isDefaultIcon } from '@/lib/iconPath';
import { releaseManagedBlobUrl } from '@/lib/memoryManager';
import {
  getAutoFaviconCandidates,
  isAutoFaviconUrl,
  processFaviconUrl,
} from '@/lib/faviconUtils';

interface UseLazyFaviconOptions {
  /** IntersectionObserver root margin (default: '50px') */
  rootMargin?: string;
  /** IntersectionObserver threshold (default: 0.1) */
  threshold?: number;
}

/**
 * 使用 favicon 缓存的 Hook，支持自动获取、自定义图标独立展示以及多源错误兜底
 */
export function useLazyFavicon(
  originalUrl: string,
  faviconUrl: string,
  elementRef: RefObject<HTMLElement>,
  options: UseLazyFaviconOptions = {}
) {
  const { rootMargin = '120px', threshold = 0.01 } = options;
  const isCustom = !isAutoFaviconUrl(faviconUrl);

  const [currentFaviconUrl, setCurrentFaviconUrl] = useState<string>(() => {
    if (isCustom) {
      return processFaviconUrl(faviconUrl, originalUrl, faviconUrl);
    }
    const cached = faviconCache.getCachedFavicon(originalUrl);
    if (cached && cached.startsWith('blob:') && !isDefaultIcon(cached)) {
      return cached;
    }
    return '';
  });

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(false);
  const [isVisible, setIsVisible] = useState(
    () => typeof IntersectionObserver === 'undefined'
  );
  const currentBlobUrlRef = useRef<string | null>(null);
  const hasStartedLoading = useRef(false);
  const prevPropsRef = useRef({ originalUrl, faviconUrl });
  const fallbackCandidatesRef = useRef<string[]>([]);
  const fallbackIndexRef = useRef(0);

  const cleanupCurrentBlobUrl = useCallback(() => {
    if (currentBlobUrlRef.current && currentBlobUrlRef.current.startsWith('blob:')) {
      releaseManagedBlobUrl(currentBlobUrlRef.current);
      currentBlobUrlRef.current = null;
    }
  }, []);

  // 构建 <img> 加载失败时的多源兜底候选（自动模式走完整候选链，自定义模式兜底默认图标）
  const resetFallbackCandidates = useCallback(() => {
    if (isCustom) {
      fallbackCandidatesRef.current = ['/icon/favicon.png'];
    } else {
      fallbackCandidatesRef.current = getAutoFaviconCandidates(originalUrl);
    }
    fallbackIndexRef.current = 0;
  }, [isCustom, originalUrl]);

  // 当卡片链接或图标地址在运行期被编辑修改时，立即重置并切换展示新图标
  useEffect(() => {
    if (
      prevPropsRef.current.originalUrl === originalUrl &&
      prevPropsRef.current.faviconUrl === faviconUrl
    ) {
      return;
    }
    prevPropsRef.current = { originalUrl, faviconUrl };
    cleanupCurrentBlobUrl();
    resetFallbackCandidates();
    setError(false);
    setIsLoading(false);

    if (!isAutoFaviconUrl(faviconUrl)) {
      setCurrentFaviconUrl(processFaviconUrl(faviconUrl, originalUrl, faviconUrl));
    } else {
      const cached = faviconCache.getCachedFavicon(originalUrl);
      setCurrentFaviconUrl(
        cached && cached.startsWith('blob:') && !isDefaultIcon(cached) ? cached : ''
      );
    }
  }, [originalUrl, faviconUrl, cleanupCurrentBlobUrl, resetFallbackCandidates]);

  // 自动模式水合 & 获取：进入可视区域后再按本地 IndexedDB -> 远端多源顺序加载
  useEffect(() => {
    if (isCustom) return;
    if (currentFaviconUrl) return;
    if (!isVisible) return;

    let cancelled = false;
    resetFallbackCandidates();

    const resolveAutoIcon = async () => {
      // 1. 零延迟本地 IndexedDB 读取
      const localBlob = await faviconCache.getLocalCachedFavicon(originalUrl, true);
      if (cancelled) {
        if (localBlob && localBlob.startsWith('blob:')) {
          releaseManagedBlobUrl(localBlob);
        }
        return;
      }

      if (localBlob && localBlob.startsWith('blob:')) {
        cleanupCurrentBlobUrl();
        currentBlobUrlRef.current = localBlob;
        setCurrentFaviconUrl(localBlob);
        setError(false);
        setIsLoading(false);
        return;
      }

      // 离线模式下本地未命中直接走默认占位图标，避免阻塞并发起无效网络请求
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setCurrentFaviconUrl('/icon/favicon.png');
        setIsLoading(false);
        return;
      }

      // 2. 远端多源获取并写入 IndexedDB 缓存
      setIsLoading(true);
      try {
        const fetched = await faviconCache.getFavicon(originalUrl, faviconUrl, true);
        if (cancelled) {
          if (fetched && fetched.startsWith('blob:')) {
            releaseManagedBlobUrl(fetched);
          }
          return;
        }

        if (fetched && !isDefaultIcon(fetched)) {
          const processed = processFaviconUrl(fetched, originalUrl, faviconUrl);
          cleanupCurrentBlobUrl();
          currentBlobUrlRef.current = processed.startsWith('blob:') ? processed : null;
          setCurrentFaviconUrl(processed);
          setError(false);
          setIsLoading(false);
          return;
        }

        if (fetched && fetched.startsWith('blob:')) {
          releaseManagedBlobUrl(fetched);
        }
      } catch {
        // 交由下方直连 <img> 候选链兜底
      }

      // 3. 若 fetch() 全部失败（例如内网/CORS 限制），降级到直连 <img> 候选（如 origin/favicon.ico）
      if (!cancelled) {
        const candidates = getAutoFaviconCandidates(originalUrl);
        fallbackCandidatesRef.current = candidates;
        const firstDirect =
          candidates.find((c) => !c.startsWith('blob:')) || '/icon/favicon.png';
        fallbackIndexRef.current = Math.max(0, candidates.indexOf(firstDirect));
        setCurrentFaviconUrl(firstDirect);
        setIsLoading(false);
      }
    };

    resolveAutoIcon();

    return () => {
      cancelled = true;
    };
  }, [isCustom, currentFaviconUrl, isVisible, originalUrl, faviconUrl, cleanupCurrentBlobUrl, resetFallbackCandidates]);

  // 认领初始内存 Blob URL 的引用所有权，与卸载 release 严格 +1 / -1 配对
  useEffect(() => {
    if (isCustom) return;
    if (!currentBlobUrlRef.current && currentFaviconUrl.startsWith('blob:')) {
      const owned = faviconCache.getCachedFavicon(originalUrl, true);
      if (owned && owned.startsWith('blob:')) {
        currentBlobUrlRef.current = owned;
        if (owned !== currentFaviconUrl) {
          setCurrentFaviconUrl(owned);
        }
      }
    }
  }, [isCustom, originalUrl, currentFaviconUrl]);

  // IntersectionObserver 监听可见性：首次可见即触发并断开监听
  useEffect(() => {
    if (!elementRef.current || hasStartedLoading.current) return;

    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      hasStartedLoading.current = true;
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (entry.isIntersecting && !hasStartedLoading.current) {
          setIsVisible(true);
          hasStartedLoading.current = true;
          observer.disconnect();
        }
      },
      { rootMargin, threshold }
    );

    observer.observe(elementRef.current);
    return () => observer.disconnect();
  }, [elementRef, rootMargin, threshold]);

  // <img> onError 顺延尝试下一候选源，最终才回退 /icon/favicon.png
  const handleImgError = useCallback(() => {
    cleanupCurrentBlobUrl();

    if (fallbackCandidatesRef.current.length === 0) {
      resetFallbackCandidates();
    }

    const candidates = fallbackCandidatesRef.current;
    let nextIndex = fallbackIndexRef.current;

    // 跳过当前已经失败的 URL
    while (
      nextIndex < candidates.length &&
      candidates[nextIndex] === currentFaviconUrl
    ) {
      nextIndex++;
    }

    if (nextIndex < candidates.length) {
      fallbackIndexRef.current = nextIndex + 1;
      setCurrentFaviconUrl(candidates[nextIndex]);
      return;
    }

    if (currentFaviconUrl !== '/icon/favicon.png') {
      setCurrentFaviconUrl('/icon/favicon.png');
    }
    setError(true);
  }, [cleanupCurrentBlobUrl, resetFallbackCandidates, currentFaviconUrl]);

  useEffect(() => {
    return () => {
      cleanupCurrentBlobUrl();
    };
  }, [cleanupCurrentBlobUrl]);

  return {
    faviconUrl: currentFaviconUrl,
    isLoading,
    error,
    isVisible,
    handleImgError,
  };
}
