// 优化的壁纸服务 - 直连 Bing 国内 CDN + 轻量 JSON 元数据 + 按需单分辨率缓存
import { indexedDBCache } from './indexedDBCache';
import { logger } from './logger';
import { errorHandler } from './errorHandler';
import { memoryManager } from './memoryManager';
import { createWallpaperRequest } from './requestManager';
import { createTimeoutSignal } from './abortUtils';
import { customWallpaperManager } from './customWallpaperManager';
import { getLocalDateString } from './dateUtils';

// 重试相关配置 - 指数退避策略
const RETRY_DELAYS_MS = [30 * 1000, 60 * 1000, 120 * 1000, 240 * 1000]; // 30s, 60s, 120s, 240s
const MAX_RETRY_COUNT = 8;
const MIN_VALID_WALLPAPER_BYTES = 10 * 1024; // 10KB：过滤无效小图或历史 1x1 透明像素占位图
const META_CACHE_KEY = 'wallpaper-bing-meta-v1';

interface WallpaperMetaCache {
  date: string;
  urlbase?: string;
  urls: Record<string, string>;
  fallbackUrls?: Record<string, string>;
}

export interface WallpaperUpdateEvent {
  resolution: string;
  url: string;
  originalUrl?: string;
  isToday: boolean;
}

export type WallpaperUpdateListener = (event: WallpaperUpdateEvent) => void;

class OptimizedWallpaperService {
  private static instance: OptimizedWallpaperService;
  private loadingPromises = new Map<
    string,
    Promise<{
      url: string;
      isFromCache: boolean;
      isToday: boolean;
      needsUpdate: boolean;
      originalUrl?: string;
    }>
  >();
  private backgroundUpdates = new Map<string, Promise<void>>();
  private listeners = new Set<WallpaperUpdateListener>();
  private activeResolution: string | null = null;
  private fallbackImage = '/icon/favicon.png';
  private cleanupTimer: number | null = null;
  private retryTimers = new Map<string, number>();
  private retryCounts = new Map<string, number>();

  static getInstance(): OptimizedWallpaperService {
    if (!OptimizedWallpaperService.instance) {
      OptimizedWallpaperService.instance = new OptimizedWallpaperService();
      OptimizedWallpaperService.instance.startCleanupTimer();
    }
    return OptimizedWallpaperService.instance;
  }

  subscribe(listener: WallpaperUpdateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(event: WallpaperUpdateEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (error) {
        logger.wallpaper.warn('壁纸更新监听回调执行失败', error);
      }
    }
  }

  // 启动定时清理和每日检查（仅清理过期缓存，不抢占并发下载其他分辨率）
  private startCleanupTimer(): void {
    if (this.cleanupTimer !== null) {
      return;
    }

    logger.wallpaper.info('启动定时清理任务（每6小时）');

    this.performDailyCheck().catch((error) => {
      logger.wallpaper.warn('初始每日检查失败', error);
    });

    this.cleanupTimer = setInterval(
      () => {
        Promise.all([
          this.cleanupExpiredCache(),
          this.performDailyCheck(),
        ]).catch((error) => {
          logger.wallpaper.error('定期清理和检查失败', error);
        });
      },
      6 * 60 * 60 * 1000
    ) as unknown as number;

    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => {
        this.stopCleanupTimer();
      });

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          this.onPageVisible();
        }
      });
    }
  }

  // 页面变为可见时，仅检查当前激活分辨率是否需要跨天更新
  private onPageVisible(): void {
    const resolution = this.activeResolution;
    if (!resolution || resolution === 'custom') {
      return;
    }

    const successKey = `wallpaper-update-success-${resolution}`;
    const lastSuccess = localStorage.getItem(successKey);
    const today = getLocalDateString();

    if (lastSuccess !== today) {
      logger.wallpaper.info(`页面可见，检查当前 ${resolution} 壁纸是否需要更新`);
      this.updateWallpaperInBackground(resolution).catch((error) => {
        logger.wallpaper.warn(`可见性触发更新 ${resolution} 失败`, error);
      });
    }
  }

  private stopCleanupTimer(): void {
    if (this.cleanupTimer !== null) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
      logger.wallpaper.info('停止定时清理任务');
    }
  }

  private getLocalDateString(date: Date = new Date()): string {
    return getLocalDateString(date);
  }

  private getTodayCacheKey(resolution: string): string {
    const today = this.getLocalDateString();
    return `wallpaper-optimized:${resolution}-${today}`;
  }

  private getYesterdayCacheKey(resolution: string): string {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return `wallpaper-optimized:${resolution}-${this.getLocalDateString(yesterday)}`;
  }

  private markUpdateSuccess(resolution: string): void {
    const successKey = `wallpaper-update-success-${resolution}`;
    const today = getLocalDateString();
    localStorage.setItem(successKey, today);
    logger.wallpaper.info(`标记 ${resolution} 壁纸更新成功: ${today}`);

    const retryKey = `retry-${resolution}`;
    if (this.retryTimers.has(retryKey)) {
      clearTimeout(this.retryTimers.get(retryKey));
      this.retryTimers.delete(retryKey);
    }
    this.retryCounts.delete(resolution);
  }

  private scheduleRetry(resolution: string): void {
    if (resolution === 'custom') return;
    const retryKey = `retry-${resolution}`;

    if (this.retryTimers.has(retryKey)) {
      return;
    }

    const retryCount = this.retryCounts.get(resolution) || 0;
    if (retryCount >= MAX_RETRY_COUNT) {
      logger.wallpaper.warn(`${resolution} 壁纸已达到最大重试次数 (${MAX_RETRY_COUNT})，停止重试`);
      return;
    }

    const delayIndex = retryCount % RETRY_DELAYS_MS.length;
    const delayMs = RETRY_DELAYS_MS[delayIndex];
    logger.wallpaper.info(
      `安排 ${resolution} 壁纸 ${delayMs / 1000} 秒后重试 (第 ${retryCount + 1}/${MAX_RETRY_COUNT} 次)`
    );

    const timerId = setTimeout(() => {
      this.retryTimers.delete(retryKey);
      this.retryCounts.set(resolution, retryCount + 1);
      logger.wallpaper.info(
        `执行 ${resolution} 壁纸延迟重试 (第 ${retryCount + 1}/${MAX_RETRY_COUNT} 次)`
      );
      this.updateWallpaperInBackground(resolution).catch((error) => {
        logger.wallpaper.warn(`延迟重试 ${resolution} 失败`, error);
      });
    }, delayMs) as unknown as number;

    this.retryTimers.set(retryKey, timerId);
  }

  // 每日检查：只清理过期缓存，不后台批量拉取所有分辨率
  private async performDailyCheck(): Promise<void> {
    try {
      const today = this.getLocalDateString();
      const lastCheckKey = 'wallpaper-daily-check';
      const lastCheck = localStorage.getItem(lastCheckKey);

      if (lastCheck === today) {
        return;
      }

      logger.wallpaper.info('执行每日壁纸过期缓存清理');
      localStorage.setItem(lastCheckKey, today);
      await this.cleanupExpiredCache();
    } catch (error) {
      logger.wallpaper.warn('每日检查失败', error);
    }
  }

  // 获取今日壁纸 JSON 元数据（优先命中 localStorage 当日缓存，未命中才请求轻量接口）
  private async fetchTodayMetadata(): Promise<WallpaperMetaCache | null> {
    const today = this.getLocalDateString();

    try {
      const cachedRaw = localStorage.getItem(META_CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw) as WallpaperMetaCache;
        if (cached && cached.date === today && cached.urls && cached.urls['1080p']) {
          return cached;
        }
      }
    } catch {
      // 忽略损坏的本地元数据缓存
    }

    const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
    if (!supabaseUrl) {
      logger.wallpaper.warn('VITE_SUPABASE_URL 未配置，无法获取壁纸元数据');
      return null;
    }

    try {
      const metaUrl = `${supabaseUrl}/functions/v1/wallpaper-service?format=json&date=${today}`;
      const response = await fetch(metaUrl, {
        mode: 'cors',
        signal: createTimeoutSignal(8000),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const contentType = response.headers.get('Content-Type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(`非预期响应类型: ${contentType}`);
      }

      const data = (await response.json()) as WallpaperMetaCache;
      if (!data?.urls || (!data.urls['1080p'] && !data.urls['4k'])) {
        throw new Error('壁纸元数据格式无效');
      }

      const normalized: WallpaperMetaCache = {
        date: data.date || today,
        urlbase: data.urlbase,
        urls: data.urls,
        fallbackUrls: data.fallbackUrls,
      };

      try {
        localStorage.setItem(META_CACHE_KEY, JSON.stringify(normalized));
      } catch {
        // 忽略存储配额异常
      }

      return normalized;
    } catch (error) {
      logger.wallpaper.warn('获取今日壁纸元数据失败', error);
      return null;
    }
  }

  private async getValidCachedBlob(key: string): Promise<Blob | null> {
    const cached: unknown = await indexedDBCache.get(key);
    if (!cached) return null;
    if (cached instanceof Blob && cached.size >= MIN_VALID_WALLPAPER_BYTES) {
      return cached;
    }

    logger.wallpaper.warn(`清理无效或过小的壁纸缓存: ${key}`, {
      size: cached instanceof Blob ? cached.size : 0,
    });
    await indexedDBCache.delete(key).catch(() => {});
    await indexedDBCache.delete(`${key}-metadata`).catch(() => {});
    return null;
  }

  // 智能获取缓存（今天 > 昨天 > 更早），自动剔除污染的小于 10KB 的无效缓存
  private async getSmartCache(
    resolution: string
  ): Promise<{ url: string; isToday: boolean; originalUrl?: string } | null> {
    try {
      // 1. 优先尝试今天的缓存
      const todayKey = this.getTodayCacheKey(resolution);
      const todayCache = await this.getValidCachedBlob(todayKey);

      if (todayCache) {
        logger.wallpaper.info('使用今天的壁纸缓存');
        const originalUrl = await this.getOriginalUrl(todayKey);
        return {
          url: await memoryManager.createBlobUrl(todayCache, 'wallpaper'),
          isToday: true,
          originalUrl,
        };
      }

      // 2. 尝试昨天的缓存作为降级
      const yesterdayKey = this.getYesterdayCacheKey(resolution);
      const yesterdayCache = await this.getValidCachedBlob(yesterdayKey);

      if (yesterdayCache) {
        logger.wallpaper.info('使用昨天的壁纸缓存作为降级');
        const originalUrl = await this.getOriginalUrl(yesterdayKey);
        return {
          url: await memoryManager.createBlobUrl(yesterdayCache, 'wallpaper'),
          isToday: false,
          originalUrl,
        };
      }

      // 3. 尝试任何可用的壁纸缓存
      const allKeys = await indexedDBCache.getAllKeys();
      const wallpaperKeys = allKeys.filter(
        (key) =>
          key.startsWith(`wallpaper-optimized:${resolution}-`) && !key.includes('-metadata')
      );

      if (wallpaperKeys.length > 0) {
        wallpaperKeys.sort().reverse();
        for (const latestKey of wallpaperKeys) {
          const latestCache = await this.getValidCachedBlob(latestKey);
          if (latestCache) {
            logger.wallpaper.info('使用最新可用的壁纸缓存', { key: latestKey });
            const originalUrl = await this.getOriginalUrl(latestKey);
            return {
              url: await memoryManager.createBlobUrl(latestCache, 'wallpaper'),
              isToday: false,
              originalUrl,
            };
          }
        }
      }
    } catch (error) {
      logger.wallpaper.warn('获取智能缓存失败', error);
    }

    return null;
  }

  private async getOriginalUrl(cacheKey: string): Promise<string | undefined> {
    try {
      const metadataKey = `${cacheKey}-metadata`;
      const metadataBlob = (await indexedDBCache.get(metadataKey)) as Blob | null;

      if (metadataBlob) {
        const text = await metadataBlob.text();
        const metadata = JSON.parse(text);
        return metadata.originalUrl;
      }
    } catch (error) {
      logger.wallpaper.debug('读取壁纸元数据失败', error);
    }
    return undefined;
  }

  private async fetchImageBlobDirect(url: string, cacheMode: RequestCache = 'default'): Promise<Blob> {
    const response = await createWallpaperRequest(url, {
      mode: 'cors',
      cache: cacheMode,
      headers: { Accept: 'image/*' },
      signal: createTimeoutSignal(12000),
    });

    const contentType = (response.headers.get('Content-Type') || '').toLowerCase();
    if (!contentType.startsWith('image/')) {
      throw new Error(`壁纸响应类型无效: ${contentType || 'unknown'}`);
    }

    const blob = await response.blob();
    if (blob.size < MIN_VALID_WALLPAPER_BYTES) {
      throw new Error(`下载的壁纸数据过小 (${blob.size} bytes)，疑似无效响应`);
    }

    return blob;
  }

  // 直接从 Bing CDN 下载并缓存到 IndexedDB（不再经过 Supabase 或 corsproxy.io）
  private async downloadAndCache(
    url: string,
    resolution: string,
    fallbackUrl?: string,
    cacheMode: RequestCache = 'default',
    createBlobUrl: boolean = true
  ): Promise<{ blobUrl: string; originalUrl: string; isFallback?: boolean }> {
    let actualUrl = url;
    let blob: Blob;

    try {
      logger.wallpaper.info('开始从 CDN 下载壁纸', { url });
      blob = await this.fetchImageBlobDirect(url, cacheMode);
    } catch (primaryError) {
      if (fallbackUrl && fallbackUrl !== url) {
        logger.wallpaper.warn('主 CDN 下载失败，尝试备用域名', {
          fallbackUrl,
          error: primaryError instanceof Error ? primaryError.message : String(primaryError),
        });
        actualUrl = fallbackUrl;
        blob = await this.fetchImageBlobDirect(fallbackUrl, cacheMode);
      } else {
        throw primaryError;
      }
    }

    const blobUrl = createBlobUrl ? await memoryManager.createBlobUrl(blob, 'wallpaper') : '';

    const cacheKey = this.getTodayCacheKey(resolution);
    indexedDBCache
      .set(cacheKey, blob, 48 * 60 * 60 * 1000)
      .then(() => logger.wallpaper.info('壁纸已缓存到 IndexedDB'))
      .catch((error) => logger.wallpaper.warn('缓存壁纸失败', error));

    const metadataKey = `${cacheKey}-metadata`;
    indexedDBCache
      .set(
        metadataKey,
        new Blob([JSON.stringify({ originalUrl: actualUrl })], { type: 'application/json' }),
        48 * 60 * 60 * 1000
      )
      .then(() => logger.wallpaper.info('壁纸元数据已缓存', { originalUrl: actualUrl }))
      .catch((error) => logger.wallpaper.warn('缓存元数据失败', error));

    logger.wallpaper.info('壁纸下载并缓存完成', {
      size: `${(blob.size / 1024 / 1024).toFixed(2)}MB`,
      originalUrl: actualUrl,
    });

    return { blobUrl, originalUrl: actualUrl, isFallback: false };
  }

  private pendingColdStartCache = new Map<
    string,
    { directUrl: string; fallbackUrl?: string; timerId: number }
  >();

  // 冷启动首帧壁纸渲染完成后再写入 IndexedDB（优先命中 HTTP 缓存，避免与 <img> 并发双发下载）
  confirmColdStartRendered(resolution: string): void {
    const pending = this.pendingColdStartCache.get(resolution);
    if (!pending) return;
    clearTimeout(pending.timerId);
    this.pendingColdStartCache.delete(resolution);

    this.downloadAndCache(pending.directUrl, resolution, pending.fallbackUrl, 'force-cache', false)
      .then(() => {
        this.markUpdateSuccess(resolution);
      })
      .catch((error) => {
        logger.wallpaper.warn('冷启动后台缓存壁纸失败', error);
      });
  }

  // 主要方法：获取壁纸（并发去重）
  async getWallpaper(resolution: string): Promise<{
    url: string;
    isFromCache: boolean;
    isToday: boolean;
    needsUpdate: boolean;
    originalUrl?: string;
  }> {
    if (resolution !== 'custom') {
      this.activeResolution = resolution;
    }

    const cacheKey = `loading-${resolution}`;

    if (this.loadingPromises.has(cacheKey)) {
      const result = await this.loadingPromises.get(cacheKey)!;
      logger.wallpaper.debug('返回正在加载的壁纸结果', {
        resolution,
        isFromCache: result.isFromCache,
      });
      return result;
    }

    const loadingPromise = this._getWallpaperInternal(resolution);
    this.loadingPromises.set(cacheKey, loadingPromise);

    try {
      return await loadingPromise;
    } finally {
      this.loadingPromises.delete(cacheKey);
    }
  }

  private async _getWallpaperInternal(resolution: string): Promise<{
    url: string;
    isFromCache: boolean;
    isToday: boolean;
    needsUpdate: boolean;
    originalUrl?: string;
  }> {
    try {
      // 0. 自定义壁纸：直接从 IndexedDB 读取
      if (resolution === 'custom') {
        const customUrl = await customWallpaperManager.getCurrentWallpaper();
        if (customUrl) {
          logger.wallpaper.info('使用自定义壁纸（从 IndexedDB 重新生成 Blob URL）');
          return {
            url: customUrl,
            isFromCache: true,
            isToday: true,
            needsUpdate: false,
          };
        }

        logger.wallpaper.warn('未找到自定义壁纸，使用备用图片');
        return {
          url: this.fallbackImage,
          isFromCache: false,
          isToday: true,
          needsUpdate: false,
        };
      }

      // 1. 先检查 IndexedDB 缓存
      const cachedResult = await this.getSmartCache(resolution);

      if (cachedResult) {
        if (cachedResult.isToday && cachedResult.originalUrl) {
          return {
            url: cachedResult.url,
            isFromCache: true,
            isToday: true,
            needsUpdate: false,
            originalUrl: cachedResult.originalUrl,
          };
        }

        // 有旧缓存或缺少 originalUrl：立即先显示旧缓存，同时后台拉取今日壁纸并推送刷新
        logger.wallpaper.info('先返回旧缓存壁纸，后台异步更新今日壁纸');
        this.updateWallpaperInBackground(resolution).catch((error) => {
          logger.wallpaper.warn('后台更新壁纸失败', error);
        });

        return {
          url: cachedResult.url,
          isFromCache: true,
          isToday: cachedResult.isToday,
          needsUpdate: true,
          originalUrl: cachedResult.originalUrl,
        };
      }

      // 2. 冷启动（无任何缓存）：拿今日元数据后立即直连 cn.bing.com CDN 渲染，等渲染就绪再写缓存
      const meta = await this.fetchTodayMetadata();
      const directUrl = meta?.urls?.[resolution] || meta?.urls?.['1080p'];

      if (directUrl) {
        const fallbackUrl = meta?.fallbackUrls?.[resolution] || meta?.fallbackUrls?.['1080p'];
        logger.wallpaper.info('冷启动直连 Bing 国内 CDN 渲染壁纸', { resolution, directUrl });

        // 注册冷启动后台缓存任务：优先等视图 confirmColdStartRendered()（直接复用 HTTP 缓存），
        // 若超过 4s 仍未收到确认（如非视图调用）再兜底执行
        const existingPending = this.pendingColdStartCache.get(resolution);
        if (existingPending) {
          clearTimeout(existingPending.timerId);
        }
        const timerId = window.setTimeout(() => {
          this.confirmColdStartRendered(resolution);
        }, 4000);
        this.pendingColdStartCache.set(resolution, { directUrl, fallbackUrl, timerId });

        return {
          url: directUrl,
          isFromCache: false,
          isToday: true,
          needsUpdate: false,
          originalUrl: directUrl,
        };
      }

      // 3. 元数据暂时获取失败：安排后台重试（重试成功后会通过 subscribe 主动刷新页面，不再把 favicon 当壁纸）
      this.scheduleRetry(resolution);
      return {
        url: '',
        isFromCache: false,
        isToday: false,
        needsUpdate: true,
      };
    } catch (error) {
      const errorInfo = errorHandler.handleError(error as Error, 'wallpaper-load');
      logger.wallpaper.error('获取壁纸失败，已安排后台重试', errorInfo);
      this.scheduleRetry(resolution);

      return {
        url: '',
        isFromCache: false,
        isToday: false,
        needsUpdate: true,
      };
    }
  }

  // 后台更新壁纸（完成后通知订阅者自动刷新 UI）
  private async updateWallpaperInBackground(resolution: string): Promise<void> {
    if (resolution === 'custom') return;

    const existing = this.backgroundUpdates.get(resolution);
    if (existing) {
      return existing;
    }

    const task = (async () => {
      try {
        const meta = await this.fetchTodayMetadata();
        const directUrl = meta?.urls?.[resolution] || meta?.urls?.['1080p'];
        if (!directUrl) {
          throw new Error('无法获取今日壁纸元数据');
        }

        const fallbackUrl = meta?.fallbackUrls?.[resolution] || meta?.fallbackUrls?.['1080p'];
        const result = await this.downloadAndCache(directUrl, resolution, fallbackUrl);

        this.markUpdateSuccess(resolution);

        // 清理昨天缓存
        const yesterdayKey = this.getYesterdayCacheKey(resolution);
        await indexedDBCache.delete(yesterdayKey).catch(() => {});
        await indexedDBCache.delete(`${yesterdayKey}-metadata`).catch(() => {});

        this.notifyListeners({
          resolution,
          url: result.blobUrl,
          originalUrl: result.originalUrl,
          isToday: true,
        });

        logger.wallpaper.info('后台壁纸更新完成并已通知视图刷新');
      } catch (error) {
        logger.wallpaper.warn('后台壁纸更新失败，安排重试', error);
        this.scheduleRetry(resolution);
      } finally {
        this.backgroundUpdates.delete(resolution);
      }
    })();

    this.backgroundUpdates.set(resolution, task);
    return task;
  }

  // 保留方法签名以兼容外部调用：不再预加载全部 4 个分辨率，仅在有激活分辨率时按需检查
  async preloadWallpapers(): Promise<void> {
    if (!this.activeResolution || this.activeResolution === 'custom') {
      return;
    }
    const cached = await this.getSmartCache(this.activeResolution);
    if (!cached || !cached.isToday) {
      await this.updateWallpaperInBackground(this.activeResolution);
    }
  }

  // 清理过期缓存
  async cleanupExpiredCache(): Promise<void> {
    try {
      const allKeys = await indexedDBCache.getAllKeys();
      const wallpaperKeys = allKeys.filter((key) => key.startsWith('wallpaper-optimized:'));

      const threeDaysAgo = new Date();
      threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
      const cutoffDate = this.getLocalDateString(threeDaysAgo);

      let deletedCount = 0;

      for (const key of wallpaperKeys) {
        const dateMatch = key.match(/(\d{4}-\d{2}-\d{2})/);
        if (dateMatch && dateMatch[1] < cutoffDate) {
          await indexedDBCache.delete(key);
          deletedCount++;
        }
      }

      if (deletedCount > 0) {
        logger.wallpaper.info(`清理了 ${deletedCount} 个过期壁纸缓存`);
      }
    } catch (error) {
      logger.wallpaper.warn('清理过期缓存失败', error);
    }
  }

  async clearCacheForDate(resolution: string, date?: string): Promise<void> {
    try {
      const dateStr = date || this.getLocalDateString();
      const cacheKey = `wallpaper-optimized:${resolution}-${dateStr}`;

      await indexedDBCache.delete(cacheKey);
      await indexedDBCache.delete(`${cacheKey}-metadata`);
      logger.wallpaper.info('已清理指定日期的壁纸缓存', { key: cacheKey });
    } catch (error) {
      logger.wallpaper.warn('清理指定日期缓存失败', error);
    }
  }

  async clearTodayCache(resolution: string): Promise<void> {
    await this.clearCacheForDate(resolution);
  }

  async getCacheStats(): Promise<{
    totalCount: number;
    todayCount: number;
    totalSize: number;
    cacheKeys: string[];
  }> {
    try {
      const allKeys = await indexedDBCache.getAllKeys();
      const wallpaperKeys = allKeys.filter((key) => key.startsWith('wallpaper-optimized:'));

      const today = this.getLocalDateString();
      const todayKeys = wallpaperKeys.filter((key) => key.includes(today));

      let totalSize = 0;
      for (const key of wallpaperKeys) {
        try {
          const blob = (await indexedDBCache.get(key)) as Blob;
          if (blob) {
            totalSize += blob.size;
          }
        } catch {
          // 忽略单个文件的错误
        }
      }

      return {
        totalCount: wallpaperKeys.length,
        todayCount: todayKeys.length,
        totalSize,
        cacheKeys: wallpaperKeys,
      };
    } catch (error) {
      logger.wallpaper.warn('获取缓存统计失败', error);
      return { totalCount: 0, todayCount: 0, totalSize: 0, cacheKeys: [] };
    }
  }
}

export const optimizedWallpaperService = OptimizedWallpaperService.getInstance();
