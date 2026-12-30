// 离线优先的Service Worker
// ⚠️ 更新版本时，请同步更新 src/lib/swConfig.ts 中的 SW_VERSION
const SW_VERSION = 'v1b08abd';
const CACHE_NAME = `tomato-tab-${SW_VERSION}-offline`;
const STATIC_CACHE_NAME = `static-${SW_VERSION}`;
const DYNAMIC_CACHE_NAME = `dynamic-${SW_VERSION}`;
// 壁纸与桌面小猫缓存与 SW 版本解耦，避免每次版本发布误删已缓存资源
const WALLPAPER_CACHE_NAME = 'tomato-tab-wallpaper-v1';
const CAT_CACHE_NAME = 'tomato-tab-cat-v2';

// 使用自定义域名，始终返回空字符串作为 base path
const getBasePath = () => {
  return '';
};

const basePath = getBasePath();
const isLocalhost = self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1';

console.log('Service Worker 路径配置:', { basePath, hostname: self.location.hostname, pathname: self.location.pathname });

// 静态缓存URL（核心文件，仅放同源核心文档避免外网 CDN 阻塞安装）
const STATIC_CACHE_URLS = [
  `${basePath}/`,
  `${basePath}/index.html`
];

// 可选缓存URL（这些文件可能不存在或位于第三方 CDN）
const OPTIONAL_CACHE_URLS = [
  `${basePath}/404.html`,
  `${basePath}/manifest.json`,
  `${basePath}/icon/favicon.png`,
  `${basePath}/icon/icon-192.png`,
  `${basePath}/icon/baidu.svg`,
  `${basePath}/icon/DuckDuckGo.svg`,
  `${basePath}/icon/chatgpt.svg`,
  `${basePath}/icon/claude.svg`,
  `${basePath}/icon/deepseek.svg`,
  `${basePath}/icon/gemini.svg`,
  `${basePath}/icon/grok.svg`,
  `${basePath}/icon/kimi.svg`,
  `${basePath}/icon/mimo.svg`,
  `${basePath}/icon/qwen.svg`,
  `${basePath}/icon/zhipu.svg`,
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/css/all.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/webfonts/fa-solid-900.woff2',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/webfonts/fa-brands-400.woff2',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/webfonts/fa-regular-400.woff2'
];

const FONT_AWESOME_CDN_PATTERN = /^https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/font-awesome\/6\.7\.2\//;

// 高优先级缓存的资源类型
const HIGH_PRIORITY_CACHE = [
  'document',
  'script',
  'style'
];

// 不应该缓存的URL模式
const SKIP_CACHE_PATTERNS = [
  /googleapis\.com/,
  /firebase/,
  /google\.com.*s2\/favicons/,
  /identitytoolkit/,
  /supabase\.co.*auth/ // 避免缓存认证请求
];

// 壁纸资源URL模式
const WALLPAPER_PATTERNS = [
  /\/wallpaper-service/,
  /cn\.bing\.com\/th\?id=OHR/,
  /bing\.com\/th\?id=OHR/,
  /bing\.com.*\.(jpg|jpeg|png)$/,
  /unsplash\.com.*\.(jpg|jpeg|png)$/
];

// 检查是否为壁纸图片请求（跳过轻量 JSON 元数据请求）
const isWallpaperRequest = (url) => {
  if (url.includes('format=json')) {
    return false;
  }
  return WALLPAPER_PATTERNS.some(pattern => pattern.test(url));
};

// 带超时的 fetch
const fetchWithTimeout = (request, timeout = 10000) => {
  return Promise.race([
    fetch(request),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Timeout')), timeout)
    )
  ]);
};

// 安装事件 - 缓存核心资源
self.addEventListener('install', (event) => {
  console.log('Service Worker: 安装中...');
  event.waitUntil(
    caches.open(STATIC_CACHE_NAME)
      .then(async (cache) => {
        console.log('Service Worker: 缓存核心资源');

        // 先缓存核心资源（强制绕过 HTTP 缓存，防止 GitHub Pages max-age 导致旧 index.html 混入新版本缓存）
        try {
          await Promise.all(
            STATIC_CACHE_URLS.map(async (url) => {
              const req = new Request(url, { cache: 'reload' });
              const res = await fetch(req);
              if (!res.ok) {
                throw new Error(`预缓存失败 (${res.status}): ${url}`);
              }
              await cache.put(url, res);
            })
          );
          console.log('Service Worker: 核心资源缓存成功');
        } catch (error) {
          console.error('Service Worker: 核心资源缓存失败', error);
          throw error;
        }

        // 再尝试缓存可选资源（允许失败，外网 CDN 使用 CORS 模式以匹配 crossorigin 请求）
        const optionalResults = await Promise.allSettled(
          OPTIONAL_CACHE_URLS.map(url => {
            const req = url.startsWith('http') ? new Request(url, { mode: 'cors' }) : url;
            return cache.add(req).catch(error => {
              console.warn(`可选资源缓存失败: ${url}`, error);
              return null;
            });
          })
        );

        const successCount = optionalResults.filter(r => r.status === 'fulfilled').length;
        console.log(`Service Worker: 可选资源缓存完成 (${successCount}/${OPTIONAL_CACHE_URLS.length})`);

        return cache;
      })
      .then(() => {
        console.log('Service Worker: 所有资源缓存处理完成');
        self.skipWaiting(); // 强制激活新的Service Worker
      })
      .catch((error) => {
        console.error('Service Worker: 缓存失败', error);
      })
  );
});

// 激活事件 - 清理旧缓存
self.addEventListener('activate', (event) => {
  console.log('Service Worker: 激活中...');
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          // 保留当前版本的缓存
          const currentCaches = [
            STATIC_CACHE_NAME,
            DYNAMIC_CACHE_NAME,
            WALLPAPER_CACHE_NAME,
            CAT_CACHE_NAME,
            CACHE_NAME
          ];
          // 清理旧版本缓存（包括旧的 jiang-ai-web 和新的 tomato-tab）
          if (!currentCaches.includes(cacheName) &&
            (cacheName.startsWith('jiang-ai-web') || cacheName.startsWith('tomato-tab') ||
              cacheName.startsWith('static-') || cacheName.startsWith('dynamic-') || cacheName.startsWith('wallpaper-'))) {
            console.log('Service Worker: 删除旧缓存', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// 拦截网络请求 - 实现缓存优先策略
self.addEventListener('fetch', (event) => {
  const url = event.request.url;

  // 跳过不应该缓存的URL
  if (SKIP_CACHE_PATTERNS.some(pattern => pattern.test(url))) {
    return;
  }

  // 壁纸请求使用特殊策略（每日更新）
  if (isWallpaperRequest(url)) {
    event.respondWith(wallpaperStrategy(event.request));
    return;
  }

  // Font Awesome 固定版本 CDN 资源优先走本地缓存，保证离线图表与图标正常显示
  if (FONT_AWESOME_CDN_PATTERN.test(url)) {
    event.respondWith(
      caches.match(event.request).then((cachedResponse) => {
        if (cachedResponse && (cachedResponse.status === 200 || cachedResponse.type === 'opaque')) {
          return cachedResponse;
        }
        return fetch(event.request).then((response) => {
          if (response && (response.status === 200 || response.type === 'opaque')) {
            const clone = response.clone();
            caches.open(STATIC_CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        });
      }).catch(() => new Response('', { status: 503, statusText: 'Service Unavailable' }))
    );
    return;
  }

  // 只处理同源请求（非壁纸）
  if (!url.startsWith(self.location.origin)) {
    return;
  }

  // 桌面小猫资源使用独立长缓存桶（纯 Cache-First、运行时按需写入，避免 install 抢占带宽及发版重复拉取）
  if (url.startsWith(`${self.location.origin}${basePath}/cat/`)) {
    event.respondWith((async () => {
      const catCache = await caches.open(CAT_CACHE_NAME);
      const cached = await catCache.match(event.request);
      if (cached && cached.status === 200 && (cached.headers.get('content-type') || '').startsWith('image/')) {
        return cached;
      }
      try {
        const response = await fetch(event.request);
        if (response && response.status === 200 && (response.headers.get('content-type') || '').startsWith('image/')) {
          const responseToCache = response.clone();
          const parsedUrl = new URL(event.request.url);
          const pathnameUrl = `${parsedUrl.origin}${parsedUrl.pathname}`;
          const cacheTask = (async () => {
            await catCache.put(event.request, responseToCache);
            const oldKeys = await catCache.keys(pathnameUrl, { ignoreSearch: true });
            await Promise.all(
              oldKeys
                .filter((req) => req.url !== event.request.url)
                .map((req) => catCache.delete(req))
            );
          })().catch(() => {
            // 忽略缓存清理异常
          });
          event.waitUntil(cacheTask);
        }
        return response;
      } catch {
        return cached || new Response('', { status: 503, statusText: 'Service Unavailable' });
      }
    })());
    return;
  }

  // 对于HTML文件，采用 Network-First（带 3s 超时）：优先获取最新入口防止旧 HTML 引用已失效的哈希资源，离线再回退缓存
  if (event.request.destination === 'document') {
    event.respondWith((async () => {
      const staticCache = await caches.open(STATIC_CACHE_NAME);

      try {
        const freshRequest = new Request(event.request.url, {
          cache: 'no-cache',
          credentials: 'same-origin'
        });
        const networkResponse = await fetchWithTimeout(freshRequest, 3000);
        if (networkResponse && networkResponse.status === 200) {
          const cloneForRequest = networkResponse.clone();
          const pathname = new URL(event.request.url).pathname;
          const isRootEntry = pathname === `${basePath}/` || pathname === `${basePath}/index.html`;
          event.waitUntil(
            (async () => {
              await staticCache.put(event.request, cloneForRequest);
              if (isRootEntry) {
                await staticCache.put(`${basePath}/`, networkResponse.clone());
                await staticCache.put(`${basePath}/index.html`, networkResponse.clone());
              }
            })()
          );
          return networkResponse;
        }
      } catch {
        // 网络超时或离线时回退到本地缓存
      }

      let cachedResponse = await staticCache.match(event.request);
      if (!cachedResponse) {
        cachedResponse = await caches.match(event.request);
      }
      if (!cachedResponse && event.request.mode === 'navigate') {
        cachedResponse = await staticCache.match(`${basePath}/index.html`) ||
          await caches.match(`${basePath}/index.html`);
      }
      if (cachedResponse) {
        return cachedResponse;
      }

      const notFoundCache = await caches.match(`${basePath}/404.html`);
      return notFoundCache || new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
    })());
    return;
  }

  // 对于静态资源（JS/CSS/图片/字体/manifest），使用缓存优先策略
  // 带哈希的文件（如 xxx-[hash].js）本身就是版本控制，缓存找不到时自动走网络
  if (event.request.destination === 'script' ||
    event.request.destination === 'style' ||
    event.request.destination === 'image' ||
    event.request.destination === 'font' ||
    url.endsWith('/manifest.json')) {
    event.respondWith(
      caches.match(event.request)
        .then((cachedResponse) => {
          if (cachedResponse) {
            // 验证缓存响应是否有效
            if (cachedResponse.status === 200 && cachedResponse.headers.get('content-type')) {
              // 带 content hash 的构建产物内容永不变化，直接返回缓存，
              // 跳过后台重新下载（否则每次打开标签页都会重复拉取全部 JS/CSS）
              const isImmutableAsset = /\/assets\/.+-[A-Za-z0-9_-]{8,}\.[a-z0-9]+$/i.test(url);
              if (!isImmutableAsset) {
                // 非 hash 资源保留后台更新
                fetch(event.request).then((response) => {
                  if (response.status === 200) {
                    caches.open(CACHE_NAME).then((cache) => {
                      cache.put(event.request, response.clone());
                    });
                  }
                }).catch(() => {
                  // 忽略后台更新的网络错误
                });
              }
              return cachedResponse;
            }
            // 缓存无效，删除并走网络
            caches.open(CACHE_NAME).then(cache => cache.delete(event.request));
          }

          // 无缓存或缓存无效，网络请求并缓存
          return fetch(event.request).then((response) => {
            if (response.status === 200) {
              const contentType = response.headers.get('content-type') || '';
              const isScriptOrStyle =
                event.request.destination === 'script' || event.request.destination === 'style';
              // 防止 404 回退返回的 HTML 被误缓存为 JS/CSS
              if (!isScriptOrStyle || !contentType.includes('text/html')) {
                const responseClone = response.clone();
                caches.open(CACHE_NAME).then((cache) => {
                  cache.put(event.request, responseClone);
                });
              }
            }
            return response;
          });
        })
        .catch((error) => {
          console.error('[SW] 静态资源加载失败:', event.request.url, error);
          return new Response('Resource unavailable', { status: 503, statusText: 'Service Unavailable' });
        })
    );
    return;
  }

  // 其他请求直接走网络
  event.respondWith(fetch(event.request));
});

// 获取本地日期字符串 (YYYY-MM-DD)
// 获取中国时间的日期字符串 (YYYY-MM-DD)
// 获取中国时间的日期字符串 (YYYY-MM-DD)
const getChinaDateString = () => {
  const now = new Date();
  // 直接使用 UTC 时间戳 + 8小时
  const chinaTime = new Date(now.getTime() + (8 * 60 * 60 * 1000));

  const year = chinaTime.getUTCFullYear();
  const month = String(chinaTime.getUTCMonth() + 1).padStart(2, '0');
  const day = String(chinaTime.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// 壁纸缓存策略 - 支持每日更新
async function wallpaperStrategy(request) {
  const cache = await caches.open(WALLPAPER_CACHE_NAME);
  const cachedResponse = await cache.match(request);

  // 获取今天的日期字符串（北京时间）
  const today = getChinaDateString();

  // 检查缓存时间是否为今天
  if (cachedResponse) {
    // 优先使用自定义头，其次使用 HTTP date 头
    let cacheDay = cachedResponse.headers.get('x-cache-date');

    if (!cacheDay) {
      const httpDate = cachedResponse.headers.get('date');
      if (httpDate) {
        cacheDay = new Date(httpDate).toISOString().split('T')[0];
      }
    }

    // 如果缓存是今天的，直接返回
    if (cacheDay === today) {
      console.log('[SW] 使用今日壁纸缓存');
      return cachedResponse;
    }

    // 如果缓存过期或无法判断日期，先返回缓存，后台更新
    console.log('[SW] 壁纸缓存过期或日期未知，后台更新中...');

    // 后台更新（不阻塞返回）
    fetchWithTimeout(request, 15000)
      .then(async networkResponse => {
        if (networkResponse && networkResponse.ok) {
          // 添加自定义缓存日期头
          const headers = new Headers(networkResponse.headers);
          headers.set('x-cache-date', today);

          const responseWithDate = new Response(await networkResponse.blob(), {
            status: networkResponse.status,
            statusText: networkResponse.statusText,
            headers: headers
          });

          cache.put(request, responseWithDate);
          console.log('[SW] 壁纸后台更新成功');
        }
      })
      .catch(error => {
        console.warn('[SW] 壁纸后台更新失败:', error);
      });

    return cachedResponse;
  }

  // 没有缓存，尝试网络请求
  try {
    console.log('[SW] 下载新壁纸...');
    const networkResponse = await fetchWithTimeout(request, 20000); // 壁纸需要更长超时

    if (networkResponse && networkResponse.ok) {
      // 添加自定义缓存日期头
      const headers = new Headers(networkResponse.headers);
      headers.set('x-cache-date', today);

      const responseWithDate = new Response(await networkResponse.clone().blob(), {
        status: networkResponse.status,
        statusText: networkResponse.statusText,
        headers: headers
      });

      cache.put(request, responseWithDate);
      console.log('[SW] 壁纸下载并缓存成功');
      return networkResponse;
    }
  } catch (error) {
    console.warn('[SW] 壁纸网络请求失败:', error);
  }

  // 网络失败，返回过期缓存（如果有）
  if (cachedResponse) {
    console.log('[SW] 网络失败，使用过期壁纸缓存');
    return cachedResponse;
  }

  // 没有缓存也没有网络：明确返回 503，绝不返回 1x1 透明图伪装 200 成功
  console.log('[SW] 壁纸不可用，返回 503');
  return new Response('Wallpaper unavailable', {
    status: 503,
    statusText: 'Service Unavailable',
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

// 监听消息事件（用于手动更新缓存）
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }

  if (event.data && event.data.type === 'CACHE_URLS') {
    event.waitUntil(
      caches.open(STATIC_CACHE_NAME)
        .then(cache => cache.addAll(event.data.urls))
    );
  }

  if (event.data && event.data.type === 'CLEAR_WALLPAPER_CACHE') {
    event.waitUntil(
      caches.delete(WALLPAPER_CACHE_NAME)
        .then(() => console.log('[SW] 壁纸缓存已清除'))
    );
  }

  if (event.data && event.data.type === 'CLEAR_CAT_CACHE') {
    event.waitUntil(
      caches.delete(CAT_CACHE_NAME)
        .then(() => console.log('[SW] 桌面小猫缓存已清除'))
    );
  }
});