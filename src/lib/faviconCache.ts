/**
 * Favicon 文件缓存管理工具
 * 使用 IndexedDB 缓存真正的图标文件，而非 URL
 */

import { indexedDBCache } from './indexedDBCache';
import { createManagedBlobUrl, releaseManagedBlobUrl, memoryManager } from './memoryManager';
import { isAutoFaviconUrl, isPlaceholderFaviconSvgText } from './faviconUtils';

interface FaviconMetadata {
  domain: string;
  originalUrl: string;
  timestamp: number;
  expiry: number;
  size: number;
  type: string;
}

interface FaviconCacheStorage {
  [domain: string]: FaviconMetadata;
}

class FaviconCacheManager {
  private metadataKey = 'favicon-metadata';
  private defaultExpiry = 30 * 24 * 60 * 60 * 1000; // 30天缓存（图标很少变化）
  private metadata: FaviconCacheStorage = {};
  private loadingPromises: Map<string, Promise<string>> = new Map();
  private blobUrlCache = new Map<string, string>(); // domain -> blobUrl 映射

  constructor() {
    this.loadMetadata();

    // 不再首屏全量预建 Blob URL（改由 useLazyFavicon 按需创建）：
    // 旧逻辑会遍历所有未过期域名一次性 createManagedBlobUrl，
    // 造成首屏 I/O 压力与内存浪费；项目已有 IntersectionObserver 懒加载兜底。
  }

  /**
   * 从 localStorage 加载元数据
   */
  private loadMetadata(): void {
    try {
      const cached = localStorage.getItem(this.metadataKey);
      if (cached) {
        this.metadata = JSON.parse(cached);
        this.cleanExpiredMetadata();
      }
    } catch (error) {
      console.warn('加载 favicon 元数据失败:', error);
      this.metadata = {};
    }
  }

  /**
   * 保存元数据到 localStorage
   */
  private saveMetadata(): void {
    try {
      localStorage.setItem(this.metadataKey, JSON.stringify(this.metadata));
    } catch (error) {
      console.warn('保存 favicon 元数据失败:', error);
    }
  }

  /**
   * 清理过期的元数据
   */
  private cleanExpiredMetadata(): void {
    const now = Date.now();
    const toDelete: string[] = [];

    for (const [domain, item] of Object.entries(this.metadata)) {
      if (now > item.expiry) {
        toDelete.push(domain);
        // 同时清理 IndexedDB 中的文件
        this.deleteFaviconFile(domain).catch(console.warn);
      }
    }

    toDelete.forEach((domain) => {
      delete this.metadata[domain];
    });

    if (toDelete.length > 0) {
      this.saveMetadata();
    }
  }

  /**
   * 从 URL 提取域名
   */
  private extractDomain(url: string): string {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return url.replace(/^(https?:\/\/)?(www\.)?/, '').split('/')[0];
    }
  }

  /**
   * 生成 favicon 缓存键
   */
  private getFaviconCacheKey(domain: string): string {
    return `favicon-file:${domain}`;
  }

  /**
   * 获取 favicon 的备用 URL 列表
   * 优先级：
   *  1. Supabase Storage 公开 URL（CDN 直出，无 Function 调用，最快）
   *  2. Supabase Edge Function（多源并发 + 占位图校验 + 写 Storage）
   *  3. 目标站点直连 /favicon.ico（支持允许 CORS 的站点）
   */
  private getFaviconUrls(originalUrl: string, domain: string): string[] {
    const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '');
    const safeDomain = encodeURIComponent(domain);

    const supabaseUrls = supabaseUrl
      ? [
          `${supabaseUrl}/storage/v1/object/public/favicons/favicons/${domain}-64.ico`,
          `${supabaseUrl}/storage/v1/object/public/favicons/favicons/${domain}-32.ico`,
          `${supabaseUrl}/functions/v1/favicon-service?domain=${safeDomain}&size=64`,
          `${supabaseUrl}/functions/v1/favicon-service?domain=${safeDomain}&size=32`,
        ]
      : [];

    return [
      ...supabaseUrls,
      `https://${domain}/favicon.ico`,
      ...(originalUrl && !isAutoFaviconUrl(originalUrl) ? [originalUrl] : []),
    ];
  }

  /**
   * 下载并缓存 favicon 文件
   */
  private async downloadAndCacheFavicon(urls: string[], domain: string): Promise<string> {
    for (const url of urls) {
      try {
        console.log(`🔄 尝试下载 favicon: ${domain} -> ${url}`);

        // 添加超时控制
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000); // 5秒超时

        const response = await fetch(url, {
          mode: 'cors',
          credentials: 'omit',
          headers: {
            Accept: 'image/*,*/*;q=0.8',
            'User-Agent': 'Mozilla/5.0 (compatible; FaviconBot/1.0)',
          },
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const blob = await response.blob();

        // 验证是否为有效图片（并剔除 favicon.im 灰色 "f" SVG 占位图）
        if (!blob.type.startsWith('image/') || blob.size < 64) {
          throw new Error('无效的图片文件');
        }
        if (blob.type.includes('svg') && blob.size < 600) {
          const svgText = await blob.text();
          if (isPlaceholderFaviconSvgText(svgText)) {
            throw new Error('命中占位符图标，跳过缓存');
          }
        }

        // 保存到 IndexedDB
        const cacheKey = this.getFaviconCacheKey(domain);
        await indexedDBCache.set(cacheKey, blob, this.defaultExpiry);

        // 保存元数据
        this.metadata[domain] = {
          domain,
          originalUrl: url,
          timestamp: Date.now(),
          expiry: Date.now() + this.defaultExpiry,
          size: blob.size,
          type: blob.type,
        };
        this.saveMetadata();

        // 释放旧的 Blob URL（如果存在）- 增强安全检查
        const oldBlobUrl = this.blobUrlCache.get(domain);
        if (oldBlobUrl && oldBlobUrl.startsWith('blob:')) {
          try {
            releaseManagedBlobUrl(oldBlobUrl);
            this.blobUrlCache.delete(domain);
            console.log(`🗑️ 安全释放旧的 Blob URL: ${domain}`);
          } catch (error) {
            console.warn(`释放旧 Blob URL 失败: ${domain}`, error);
            // 即使释放失败，也要从缓存中删除引用
            this.blobUrlCache.delete(domain);
          }
        }

        // 创建新的 Blob URL 并使用内存管理器
        const blobUrl = await createManagedBlobUrl(blob, 'favicon');
        this.blobUrlCache.set(domain, blobUrl);
        console.log(`✅ Favicon 文件缓存成功: ${domain} (${(blob.size / 1024).toFixed(1)}KB)`);

        return blobUrl;
      } catch (error) {
        console.log(`❌ Favicon 下载失败: ${domain} -> ${url} (${error})`);

        // 如果是代理URL失败，记录并继续尝试直接URL
        if (url.includes('api.allorigins.win')) {
          console.log(`🔄 代理服务失败，将尝试直接访问`);
        }
        continue;
      }
    }

    // 所有尝试失败，返回默认图标
    console.log(`🔄 所有 favicon 尝试失败，使用默认图标: ${domain}`);
    return '/icon/favicon.png';
  }

  /**
   * 从缓存中获取 favicon 文件 - 增强错误处理
   */
  private async getCachedFaviconFile(domain: string, acquire = false): Promise<string | null> {
    try {
      // 检查元数据
      const meta = this.metadata[domain];
      if (!meta || Date.now() > meta.expiry) {
        return null;
      }

      // 从 IndexedDB 获取文件
      const cacheKey = this.getFaviconCacheKey(domain);
      const blob = await indexedDBCache.get(cacheKey);

      if (blob) {
        // 剔除历史可能缓存进来的 favicon.im 灰色 "f" 占位 SVG
        if (blob.type.includes('svg') && blob.size < 600) {
          const svgText = await blob.text();
          if (isPlaceholderFaviconSvgText(svgText)) {
            await this.deleteFaviconFile(domain);
            delete this.metadata[domain];
            this.saveMetadata();
            return null;
          }
        }

        console.log(`📁 使用缓存 favicon 文件: ${domain} (${(blob.size / 1024).toFixed(1)}KB)`);

        // 检查是否已有 Blob URL 缓存
        const existingBlobUrl = this.blobUrlCache.get(domain);
        if (existingBlobUrl && existingBlobUrl.startsWith('blob:')) {
          // 命中已有 Blob URL：仅当调用方会持有并 release（acquire=true，
          // 即经 getFavicon 返给 hook）时才 addRef 配对；
          // 批量预热等仅写缓存、不持有结果的调用方走 acquire=false，避免泄漏。
          if (acquire) {
            // addRef 失败说明该 url 已被 revoke（悬空），剔除后落到下方用手头
            // 的 blob 重新创建，避免返回失效 url。
            const alive = memoryManager.addRef(existingBlobUrl);
            if (alive) {
              return existingBlobUrl;
            }
            this.blobUrlCache.delete(domain);
          } else {
            return existingBlobUrl;
          }
        }

        // 创建新的 Blob URL 并使用内存管理器
        // （createManagedBlobUrl 自带 +1：该引用既作为 blobUrlCache 的常驻持有，
        //  也充当首个调用方的引用——hook 持有后卸载 release 即配平；
        //  批量预热不持有时，该 +1 留作缓存常驻，符合“缓存住”的预期。）
        try {
          const blobUrl = await createManagedBlobUrl(blob, 'favicon');
          this.blobUrlCache.set(domain, blobUrl);
          return blobUrl;
        } catch (blobError) {
          console.warn(`创建 Blob URL 失败: ${domain}`, blobError);
          return null;
        }
      }
    } catch (error) {
      console.warn(`读取 favicon 缓存失败: ${domain}`, error);

      // 如果是 IndexedDB 错误，尝试清理损坏的元数据
      if (
        error &&
        typeof error === 'object' &&
        'name' in error &&
        (error as Error).name === 'InvalidStateError'
      ) {
        try {
          delete this.metadata[domain];
          this.saveMetadata();
          console.log(`清理损坏的元数据: ${domain}`);
        } catch (cleanupError) {
          console.warn(`清理元数据失败: ${domain}`, cleanupError);
        }
      }
    }

    return null;
  }

  /**
   * 安全地释放 Blob URL
   */
  private safeBlobUrlCleanup(domain: string): void {
    const blobUrl = this.blobUrlCache.get(domain);
    if (blobUrl && blobUrl.startsWith('blob:')) {
      try {
        releaseManagedBlobUrl(blobUrl);
        this.blobUrlCache.delete(domain);
        console.log(`🗑️ 安全清理 Blob URL: ${domain}`);
      } catch (error) {
        console.warn(`清理 Blob URL 失败: ${domain}`, error);
        // 强制从缓存中删除，避免内存泄漏
        this.blobUrlCache.delete(domain);
      }
    }
  }

  /**
   * 删除 favicon 文件缓存
   */
  private async deleteFaviconFile(domain: string): Promise<void> {
    try {
      // 安全地释放 Blob URL
      this.safeBlobUrlCleanup(domain);

      const cacheKey = this.getFaviconCacheKey(domain);
      await indexedDBCache.delete(cacheKey);
      console.log(`🗑️ 删除过期 favicon 缓存: ${domain}`);
    } catch (error) {
      console.warn(`删除 favicon 缓存失败: ${domain}`, error);
    }
  }

  /**
   * 获取缓存的 favicon URL（同步检查，优先返回 Blob URL）
   *
   * @param acquire 是否“获取所有权”：
   *   - false（默认，纯探测）：仅用于判断是否已缓存，不改动引用计数。
   *     processFaviconUrl / preloadFavicons 等仅做布尔判断的调用方走这条，
   *     否则会凭空 +1 且无人 release → 泄漏。
   *   - true（获取所有权）：调用方（hook）会持有返回的 url 并在卸载时
   *     releaseManagedBlobUrl 一次，故命中 Blob 缓存时此处 addRef(+1) 与之配对。
   *     不在此处 +1 会导致失配——多个组件共享同一图标时，任一组件卸载即可能
   *     把 refs 减到 0 → revoke → 其它组件图裂。
   */
  getCachedFavicon(url: string, acquire = false): string | null {
    const domain = this.extractDomain(url);

    // 优先检查 Blob URL 缓存
    const blobUrl = this.blobUrlCache.get(domain);
    if (blobUrl) {
      if (acquire) {
        // acquire 时尝试 +1；addRef 返回 false 说明该 url 已被 memoryManager
        // revoke/驱逐（例如 StrictMode 下唯一持有者卸载后引用归零被释放），
        // 此时 blobUrlCache 中是“悬空”url，应剔除并回退到元数据让其重建，
        // 避免把已失效的 Blob url 交给调用方（图裂）。
        const alive = memoryManager.addRef(blobUrl);
        if (!alive) {
          this.blobUrlCache.delete(domain);
        } else {
          console.log(`🚀 使用 Blob URL 缓存: ${domain}`);
          return blobUrl;
        }
      } else {
        console.log(`🚀 使用 Blob URL 缓存: ${domain}`);
        return blobUrl;
      }
    }

    // 检查元数据缓存
    const meta = this.metadata[domain];
    if (meta && Date.now() < meta.expiry) {
      // 有有效的缓存元数据，返回原始URL表示已缓存
      return meta.originalUrl;
    }

    return null;
  }

  /**
   * 异步获取 favicon（文件缓存优先版）
   *
   * @param acquire 是否“获取所有权”：
   *   - false（默认）：调用方不会对返回的 url 调用 release（如 SearchEngineIcon、
   *     批量预热）。命中已存在的 Blob 缓存时不 addRef，保持引用计数中性，避免泄漏。
   *   - true：调用方（useFavicon/useLazyFavicon）会持有返回 url 并在卸载时 release
   *     一次，故命中 Blob 缓存时 addRef(+1) 与之配对。
   *   默认取 false 是保守选择：只有明确会 release 的 hook 才显式传 true。
   */
  async getFavicon(originalUrl: string, faviconUrl: string, acquire = false): Promise<string> {
    const domain = this.extractDomain(originalUrl);

    // 优先检查文件缓存
    const cached = await this.getCachedFaviconFile(domain, acquire);
    if (cached) {
      return cached;
    }

    // 如果网络不可用，直接返回默认图标
    if (!navigator.onLine) {
      console.log(`🔌 网络不可用，使用默认图标: ${domain}`);
      return '/icon/favicon.png';
    }

    // 检查是否正在加载
    if (this.loadingPromises.has(domain)) {
      return this.loadingPromises.get(domain)!;
    }

    // 开始下载和缓存
    const loadingPromise = this.loadAndCacheFavicon(faviconUrl, domain);
    this.loadingPromises.set(domain, loadingPromise);

    try {
      const result = await loadingPromise;
      return result;
    } finally {
      this.loadingPromises.delete(domain);
    }
  }

  /**
   * 下载并缓存 favicon（简化版）
   */
  private async loadAndCacheFavicon(faviconUrl: string, domain: string): Promise<string> {
    const urls = this.getFaviconUrls(faviconUrl, domain);

    try {
      const result = await this.downloadAndCacheFavicon(urls, domain);
      return result;
    } catch (error) {
      console.warn(`获取 favicon 失败: ${domain}`, error);
      return '/icon/favicon.png';
    }
  }

  /**
   * 仅从本地 IndexedDB 缓存读取 favicon（0 网络请求）
   */
  async getLocalCachedFavicon(originalUrl: string, acquire = false): Promise<string | null> {
    const domain = this.extractDomain(originalUrl);
    if (!domain) return null;
    return this.getCachedFaviconFile(domain, acquire);
  }

  /**
   * 从本地 IndexedDB 批量预热已有缓存为内存 Blob URL（0 网络请求）
   */
  async warmCachedFavicons(urls: string[]): Promise<void> {
    const domains = new Set<string>();
    const now = Date.now();

    for (const url of urls) {
      if (!url) continue;
      const domain = this.extractDomain(url);
      if (!domain) continue;
      const meta = this.metadata[domain];
      if (!meta || now > meta.expiry) continue;
      if (this.blobUrlCache.has(domain)) continue;
      domains.add(domain);
    }

    if (domains.size === 0) return;

    await Promise.allSettled(
      Array.from(domains).map((domain) => this.getCachedFaviconFile(domain, false))
    );
  }

  /**
   * 增强的获取 favicon 方法（使用文件缓存）
   */
  async getFaviconWithIndexedDB(originalUrl: string, faviconUrl: string): Promise<string> {
    return this.getFavicon(originalUrl, faviconUrl);
  }

  /**
   * 文件缓存策略
   */
  async getFaviconWithHybridCache(originalUrl: string, faviconUrl: string): Promise<string> {
    return this.getFavicon(originalUrl, faviconUrl);
  }

  /**
   * 轻量级预加载方法 - 只预加载没有缓存的图标
   */
  async preloadFavicons(websites: Array<{ url: string; favicon: string }>): Promise<void> {
    const uncachedWebsites = websites.filter((website) => {
      if (!isAutoFaviconUrl(website.favicon)) {
        return false;
      }
      const cached = this.getCachedFavicon(website.url);
      return !cached;
    });

    if (uncachedWebsites.length === 0) {
      console.log('📦 所有图标都已缓存，跳过预加载');
      return;
    }

    console.log(`🚀 开始预加载 ${uncachedWebsites.length} 个未缓存的图标`);

    // 分批预加载，避免同时发起太多请求
    const batchSize = 3;
    for (let i = 0; i < uncachedWebsites.length; i += batchSize) {
      const batch = uncachedWebsites.slice(i, i + batchSize);

      // 并行处理当前批次
      await Promise.allSettled(
        batch.map(async (website) => {
          try {
            // 预热仅写缓存、不持有返回 url，acquire=false 避免多 addRef 泄漏
            await this.getFavicon(website.url, website.favicon, false);
          } catch (error) {
            console.warn(`预加载图标失败: ${website.url}`, error);
          }
        })
      );

      // 批次间延迟，避免过度占用网络资源
      if (i + batchSize < uncachedWebsites.length) {
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
    }

    console.log('✅ 图标预加载完成');
  }

  /**
   * 批量缓存 favicon（文件缓存版）
   */
  async batchCacheFaviconsToIndexedDB(
    websites: Array<{ url: string; favicon: string }>
  ): Promise<void> {
    console.log(`🚀 开始批量文件缓存 ${websites.length} 个 favicon`);

    let successCount = 0;
    let skipCount = 0;
    let errorCount = 0;

    const BATCH_SIZE = 3; // 减少并发数，避免过多网络请求

    for (let i = 0; i < websites.length; i += BATCH_SIZE) {
      const batch = websites.slice(i, i + BATCH_SIZE);

      const promises = batch.map(async (site, index) => {
        const domain = this.extractDomain(site.url);

        if (!isAutoFaviconUrl(site.favicon)) {
          skipCount++;
          return;
        }

        try {
          // 检查是否已有文件缓存
          const cached = await this.getCachedFaviconFile(domain);
          if (cached) {
            skipCount++;
            return;
          }

          // 添加延迟避免请求过于频繁，减少429错误
          const delay = (index + 1) * 1200; // 增加延迟到1.2秒
          await new Promise((resolve) => setTimeout(resolve, delay));

          console.log(`🔄 [${i + index + 1}/${websites.length}] 处理: ${domain}`);

          // 仅写缓存、不持有返回 url，acquire=false 避免多 addRef 泄漏
          const result = await this.getFavicon(site.url, site.favicon, false);
          if (result && result !== '/icon/favicon.png') {
            successCount++;
            console.log(`✅ 文件缓存成功: ${domain}`);
          } else {
            errorCount++;
          }
        } catch (error) {
          errorCount++;
          console.warn(`❌ 批量文件缓存失败: ${domain}`, error);
        }
      });

      await Promise.allSettled(promises);

      // 批次间停顿
      if (i + BATCH_SIZE < websites.length) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
    }

    console.log(`✅ 批量 favicon 文件缓存完成:`);
    console.log(`   成功: ${successCount}, 跳过: ${skipCount}, 失败: ${errorCount}`);
  }

  /**
   * 清理过期的 Blob URL - 增强安全性
   */
  cleanupExpiredBlobUrls(): void {
    const now = Date.now();
    const expiredDomains: string[] = [];

    for (const [domain, meta] of Object.entries(this.metadata)) {
      if (now > meta.expiry) {
        expiredDomains.push(domain);
      }
    }

    let cleanedCount = 0;
    for (const domain of expiredDomains) {
      try {
        this.safeBlobUrlCleanup(domain);
        cleanedCount++;
      } catch (error) {
        console.warn(`清理过期域名失败: ${domain}`, error);
      }
    }

    if (cleanedCount > 0) {
      console.log(`🧹 清理完成，删除 ${cleanedCount} 个过期 Blob URL`);
    }
  }

  /**
   * 清理所有缓存 - 增强安全性
   */
  async clearCache(): Promise<void> {
    console.log('🧹 开始清理所有 favicon 缓存...');

    // 清理所有文件缓存
    const domains = Object.keys(this.metadata);
    let cleanedFiles = 0;
    let cleanedBlobs = 0;

    for (const domain of domains) {
      try {
        await this.deleteFaviconFile(domain);
        cleanedFiles++;
      } catch (error) {
        console.warn(`清理域名缓存失败: ${domain}`, error);
      }
    }

    // 清理所有 Blob URL 缓存
    for (const [domain] of this.blobUrlCache) {
      try {
        this.safeBlobUrlCleanup(domain);
        cleanedBlobs++;
      } catch (error) {
        console.warn(`清理 Blob URL 失败: ${domain}`, error);
      }
    }

    // 清理内存数据结构
    this.metadata = {};
    this.loadingPromises.clear();
    this.blobUrlCache.clear();

    // 清理 localStorage
    try {
      localStorage.removeItem(this.metadataKey);
    } catch (error) {
      console.warn('清理 localStorage 失败:', error);
    }

    console.log(`✅ favicon 缓存清理完成: 文件=${cleanedFiles}, Blob=${cleanedBlobs}`);
  }

  /**
   * 清理指定域名或 URL 的 favicon 缓存（含内存、IndexedDB 及旧版 localStorage 缓存）
   */
  async clearDomainCache(urlOrDomain: string): Promise<void> {
    const domain = this.extractDomain(urlOrDomain);
    if (!domain) return;

    this.safeBlobUrlCleanup(domain);
    this.loadingPromises.delete(domain);

    if (this.metadata[domain]) {
      delete this.metadata[domain];
      this.saveMetadata();
    }

    await this.deleteFaviconFile(domain);

    try {
      const legacyKey = 'favicon-cache-simple';
      const raw = localStorage.getItem(legacyKey);
      if (raw) {
        const legacyData = JSON.parse(raw);
        if (legacyData && typeof legacyData === 'object' && domain in legacyData) {
          delete legacyData[domain];
          localStorage.setItem(legacyKey, JSON.stringify(legacyData));
        }
      }
    } catch (error) {
      console.warn('清理旧版 favicon 缓存失败:', error);
    }
  }

  /**
   * 获取缓存统计信息
   */
  getCacheStats(): { total: number; expired: number; totalSize: string } {
    const now = Date.now();
    const total = Object.keys(this.metadata).length;
    const expired = Object.values(this.metadata).filter((item) => now > item.expiry).length;

    const totalSize = Object.values(this.metadata).reduce((sum, item) => sum + (item.size || 0), 0);

    const sizeStr =
      totalSize > 1024 * 1024
        ? `${(totalSize / 1024 / 1024).toFixed(1)} MB`
        : `${(totalSize / 1024).toFixed(1)} KB`;

    return { total, expired, totalSize: sizeStr };
  }
}

// 导出单例实例
export const faviconCache = new FaviconCacheManager();
