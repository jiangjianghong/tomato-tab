import { memo, useEffect, useRef, useState } from 'react';
import { faviconCache } from '@/lib/faviconCache';
import { isDefaultIcon } from '@/lib/iconPath';

/** 低饱和建筑风微标调色板（避免荧光饱和色块） */
const SUBTLE_TONES = [
  'bg-sky-500/12 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300 border-sky-500/20 dark:border-sky-400/20',
  'bg-indigo-500/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300 border-indigo-500/20 dark:border-indigo-400/20',
  'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300 border-emerald-500/20 dark:border-emerald-400/20',
  'bg-amber-500/12 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300 border-amber-500/20 dark:border-amber-400/20',
  'bg-violet-500/12 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300 border-violet-500/20 dark:border-violet-400/20',
  'bg-rose-500/12 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300 border-rose-500/20 dark:border-rose-400/20',
  'bg-teal-500/12 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300 border-teal-500/20 dark:border-teal-400/20',
  'bg-slate-500/12 text-slate-700 dark:bg-slate-400/15 dark:text-slate-300 border-slate-500/20 dark:border-slate-400/20',
];

/** 模块级已成功解析图标映射（host -> 可直接渲染的 blob: 或图片 URL） */
const resolvedFaviconMap = new Map<string, string>();

/** 模块级失败域名缓存，避免滚动重复请求破图 */
const failedFaviconHosts = new Set<string>();

/**
 * 提取干净域名
 */
export function extractHostname(url: string): string {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url.replace(/^(https?:\/\/)?(www\.)?/, '').split('/')[0].split('?')[0];
  }
}

/**
 * 格式化干净可读的 URL 摘要（移除协议头及冗余 CF/跟踪 query）
 */
export function formatCleanUrl(url: string): string {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    const path = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/$/, '');
    return path ? `${host}${path}` : host;
  } catch {
    return url.replace(/^https?:\/\/(www\.)?/, '').split('?')[0];
  }
}

/**
 * 判断是否内网/私有地址或无点域名（如 localhost、IP 地址、内网简称）
 */
export function isPrivateHost(hostname: string): boolean {
  if (!hostname || !hostname.includes('.')) return true;
  if (hostname === 'localhost') return true;
  // IPv4 任意地址或内网地址均直接展示首字微标，不向外网请求 favicon
  if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?$/.test(hostname)) return true;
  if (hostname.endsWith('.local') || hostname.endsWith('.internal')) return true;
  return false;
}

function getToneClass(title: string): string {
  const code = title ? title.charCodeAt(0) : 0;
  return SUBTLE_TONES[code % SUBTLE_TONES.length];
}

function getGlyph(title: string): string {
  const trimmed = (title || '').trim();
  if (!trimmed) return '?';
  return trimmed.charAt(0).toUpperCase();
}

/**
 * Tier 0：同步命中内存或已创建的 Blob 缓存（切换视图/重开弹窗零闪烁秒开）
 */
function getInitialCachedSrc(url: string, host: string): string | null {
  if (!host || isPrivateHost(host) || failedFaviconHosts.has(host)) return null;

  const resolved = resolvedFaviconMap.get(host);
  if (resolved) return resolved;

  const cached = faviconCache.getCachedFavicon(url, false);
  if (cached && cached.startsWith('blob:')) {
    resolvedFaviconMap.set(host, cached);
    return cached;
  }

  return null;
}

interface WorkspaceFaviconProps {
  url: string;
  title: string;
  size?: 'sm' | 'md';
  className?: string;
}

export const WorkspaceFavicon = memo(function WorkspaceFavicon({
  url,
  title,
  size = 'md',
  className = '',
}: WorkspaceFaviconProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const host = extractHostname(url);
  const skipRemote = !host || isPrivateHost(host) || failedFaviconHosts.has(host);

  const initialSrc = getInitialCachedSrc(url, host);
  const [imgSrc, setImgSrc] = useState<string | null>(initialSrc);
  const [imgLoaded, setImgLoaded] = useState<boolean>(Boolean(initialSrc));
  const [fallbackTier, setFallbackTier] = useState<0 | 1 | 2>(0);
  const [shouldLoad, setShouldLoad] = useState<boolean>(false);

  // 未命中 Tier 0 时，仅在进入可视区域（带 140px 缓冲）后触发远端与 IndexedDB 缓存读取
  useEffect(() => {
    if (skipRemote || imgSrc) return;
    const el = containerRef.current;
    if (!el) return;

    if (typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: '140px', threshold: 0.01 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [skipRemote, imgSrc]);

  // Tier 1：接入 IndexedDB 30 天持久化 faviconCache（acquire=false 避免视图切换误释放 Blob）
  useEffect(() => {
    if (!shouldLoad || skipRemote || imgSrc) return;
    let cancelled = false;

    const candidateUrl = `https://${host}/favicon.ico`;
    faviconCache
      .getFavicon(url, candidateUrl, false)
      .then((res) => {
        if (cancelled) return;
        if (res && !isDefaultIcon(res)) {
          resolvedFaviconMap.set(host, res);
          setImgSrc(res);
        } else {
          // 持久化代理/CDN 未获取到有效图标，平滑降级到 Tier 2 <img> 直连
          setFallbackTier(1);
          setImgSrc(`https://favicon.im/${encodeURIComponent(host)}?larger=true`);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setFallbackTier(1);
        setImgSrc(`https://favicon.im/${encodeURIComponent(host)}?larger=true`);
      });

    return () => {
      cancelled = true;
    };
  }, [shouldLoad, skipRemote, imgSrc, url, host]);

  const handleImgLoad = () => {
    if (imgSrc && !isDefaultIcon(imgSrc)) {
      resolvedFaviconMap.set(host, imgSrc);
    }
    setImgLoaded(true);
  };

  const handleImgError = () => {
    setImgLoaded(false);
    // 若是缓存的 blob: 意外失效（例如被 memoryManager 驱逐），清除旧缓存并降级到 Tier 2
    if (imgSrc?.startsWith('blob:')) {
      resolvedFaviconMap.delete(host);
      setFallbackTier(1);
      setImgSrc(`https://favicon.im/${encodeURIComponent(host)}?larger=true`);
      return;
    }

    if (fallbackTier <= 1) {
      setFallbackTier(2);
      setImgSrc(`https://icons.duckduckgo.com/ip3/${encodeURIComponent(host)}.ico`);
    } else {
      failedFaviconHosts.add(host);
      resolvedFaviconMap.delete(host);
      setImgSrc(null);
    }
  };

  const sizeClasses = size === 'sm' ? 'w-8 h-8 rounded-lg text-xs' : 'w-9 h-9 rounded-xl text-sm';
  const imgSizeClasses = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  const toneClass = getToneClass(title);

  return (
    <div
      ref={containerRef}
      className={`relative flex-shrink-0 flex items-center justify-center overflow-hidden border select-none ${sizeClasses} ${
        imgLoaded
          ? 'bg-white/85 dark:bg-white/[0.08] border-slate-900/[0.08] dark:border-white/[0.12]'
          : toneClass
      } ${className}`}
    >
      {/* 低饱和微标底层，图标就绪前无白屏闪烁 */}
      {!imgLoaded && (
        <span className="font-semibold leading-none tracking-tight">{getGlyph(title)}</span>
      )}

      {imgSrc && (
        <img
          src={imgSrc}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={handleImgLoad}
          onError={handleImgError}
          className={`${imgSizeClasses} object-contain rounded-[4px] transition-opacity duration-150 ${
            imgLoaded ? 'opacity-100' : 'opacity-0 absolute inset-0 m-auto pointer-events-none'
          }`}
        />
      )}
    </div>
  );
});
