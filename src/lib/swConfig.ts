// Service Worker 配置常量
// 更新版本时只需修改这里，sw.js 和 usePWA.ts 会自动同步

export const SW_VERSION = 'v1b08abd';
export const CACHE_PREFIX = 'tomato-tab';

// 缓存名称（WALLPAPER 与 CAT 与 SW_VERSION 解耦，版本更新不丢失已缓存壁纸与桌面小猫）
export const CACHE_NAMES = {
  MAIN: `${CACHE_PREFIX}-${SW_VERSION}-offline`,
  STATIC: `static-${SW_VERSION}`,
  DYNAMIC: `dynamic-${SW_VERSION}`,
  WALLPAPER: 'tomato-tab-wallpaper-v1',
  CAT: 'tomato-tab-cat-v2',
} as const;
