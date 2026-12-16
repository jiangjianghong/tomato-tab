import { resourcePreloader } from '@/lib/resourcePreloader';

/**
 * 资源预加载 Hook
 * 已移除过时第三方域名 preconnect 及使用 Image() 错误预加载 woff2 字体的逻辑，保留手动预加载接口
 */
export function useResourcePreloader(_enabled: boolean = true) {

  /**
   * 预加载网站 favicon
   */
  const preloadFavicons = (websites: Array<{ url: string; favicon: string }>) => {
    const faviconUrls = websites.map((site) => site.favicon);
    resourcePreloader.preloadImages(faviconUrls);
  };

  /**
   * 预加载单个图片
   */
  const preloadImage = (url: string) => {
    resourcePreloader.queuePreload(url);
  };

  /**
   * 获取预加载统计
   */
  const getPreloadStats = () => {
    return resourcePreloader.getStats();
  };

  return {
    preloadFavicons,
    preloadImage,
    getPreloadStats,
  };
}
