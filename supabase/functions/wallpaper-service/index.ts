// Wallpaper Service - Supabase Edge Function
// 仅返回 Bing 每日壁纸元数据（JSON）或 302 重定向到 cn.bing.com CDN，不再中转或存储图片二进制数据

import { corsHeaders } from '../_shared/cors.ts';

interface WallpaperMetadataPayload {
  date: string;
  urlbase: string;
  title: string;
  copyright: string;
  urls: {
    '4k': string;
    '1080p': string;
    '720p': string;
    mobile: string;
  };
  fallbackUrls: {
    '4k': string;
    '1080p': string;
    '720p': string;
    mobile: string;
  };
}

interface BingImageItem {
  urlbase?: string;
  title?: string;
  copyright?: string;
}

const RESOLUTION_SUFFIX_MAP = {
  '4k': '_UHD.jpg',
  '1080p': '_1920x1080.jpg',
  '720p': '_1366x768.jpg',
  mobile: '_1080x1920.jpg',
} as const;

const LEGACY_RESOLUTION_MAP: Record<string, keyof WallpaperMetadataPayload['urls']> = {
  uhd: '4k',
  '4k': '4k',
  '3840x2160': '4k',
  '1920x1080': '1080p',
  '1080p': '1080p',
  '1366x768': '720p',
  '720p': '720p',
  mobile: 'mobile',
  '1080x1920': 'mobile',
};

// 按日缓存（Isolate 生命周期内复用，避免重复请求 Bing 接口）
let cachedDate: string | null = null;
let cachedPayload: WallpaperMetadataPayload | null = null;

function getChinaDateString(): string {
  const now = new Date();
  const chinaTime = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  return chinaTime.toISOString().split('T')[0];
}

async function fetchBingMetadataFrom(endpoint: string): Promise<BingImageItem | null> {
  try {
    const response = await fetch(endpoint, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; WallpaperBot/1.0)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(6000),
    });

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    const image = data?.images?.[0];
    if (image && typeof image.urlbase === 'string' && image.urlbase.length > 0) {
      return image;
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.log(`获取 Bing 元数据失败 (${endpoint}):`, message);
  }
  return null;
}

async function getBingWallpaperMetadata(): Promise<BingImageItem | null> {
  const cnMeta = await fetchBingMetadataFrom(
    'https://cn.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=zh-CN'
  );
  if (cnMeta) return cnMeta;

  return await fetchBingMetadataFrom(
    'https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=zh-CN'
  );
}

function buildPayload(today: string, meta: BingImageItem): WallpaperMetadataPayload {
  const urlbase = meta.urlbase!;
  return {
    date: today,
    urlbase,
    title: meta.title || '',
    copyright: meta.copyright || '',
    urls: {
      '4k': `https://cn.bing.com${urlbase}${RESOLUTION_SUFFIX_MAP['4k']}`,
      '1080p': `https://cn.bing.com${urlbase}${RESOLUTION_SUFFIX_MAP['1080p']}`,
      '720p': `https://cn.bing.com${urlbase}${RESOLUTION_SUFFIX_MAP['720p']}`,
      mobile: `https://cn.bing.com${urlbase}${RESOLUTION_SUFFIX_MAP.mobile}`,
    },
    fallbackUrls: {
      '4k': `https://www.bing.com${urlbase}${RESOLUTION_SUFFIX_MAP['4k']}`,
      '1080p': `https://www.bing.com${urlbase}${RESOLUTION_SUFFIX_MAP['1080p']}`,
      '720p': `https://www.bing.com${urlbase}${RESOLUTION_SUFFIX_MAP['720p']}`,
      mobile: `https://www.bing.com${urlbase}${RESOLUTION_SUFFIX_MAP.mobile}`,
    },
  };
}

// @ts-ignore: Deno global
Deno.serve(async (req: Request) => {
  const { url, method } = req;
  const requestUrl = new URL(url);

  if (method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const today = getChinaDateString();
    const forceRefresh = requestUrl.searchParams.get('refresh') === 'true';
    const formatParam = requestUrl.searchParams.get('format');
    const resolutionParam = requestUrl.searchParams.get('resolution');
    const acceptHeader = req.headers.get('accept') || '';

    let payload = !forceRefresh && cachedDate === today ? cachedPayload : null;

    if (!payload) {
      const meta = await getBingWallpaperMetadata();
      if (!meta) {
        return new Response(
          JSON.stringify({
            error: '无法获取今日 Bing 壁纸元数据',
            date: today,
            message: '服务端暂时无法连接 Bing 元数据接口，请稍后重试',
          }),
          {
            status: 503,
            headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
          }
        );
      }

      payload = buildPayload(today, meta);
      cachedDate = today;
      cachedPayload = payload;
    }

    const wantsJson =
      formatParam === 'json' ||
      (acceptHeader.includes('application/json') && !resolutionParam);

    if (wantsJson) {
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=43200, stale-while-revalidate=86400',
          'X-Wallpaper-Date': today,
        },
      });
    }

    // 兼容旧版直接以图片 URL 调用的客户端：302 重定向至 cn.bing.com CDN
    const mappedResolution =
      LEGACY_RESOLUTION_MAP[(resolutionParam || 'uhd').toLowerCase()] || '4k';
    const targetUrl = payload.urls[mappedResolution];

    return new Response(null, {
      status: 302,
      headers: {
        ...corsHeaders,
        Location: targetUrl,
        'Cache-Control': 'public, max-age=43200',
        'X-Wallpaper-Source': targetUrl,
        'X-Wallpaper-Date': today,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('壁纸服务错误:', message);

    return new Response(
      JSON.stringify({
        error: '壁纸服务内部错误',
        message,
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  }
});
