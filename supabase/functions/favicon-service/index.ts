// @ts-ignore: Deno runtime
// Favicon Service - 基于 Supabase 的多源并发校验与缓存服务
// 自动识别并剔除 favicon.im 灰色 "f" SVG 占位图，确保直出真实站点图标

// @ts-ignore: Deno import
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
// @ts-ignore: Deno import
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
// @ts-ignore: Deno import
import { corsHeaders } from '../_shared/cors.ts';

console.log('Favicon Service function started');

// @ts-ignore: Deno global
const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
// @ts-ignore: Deno global
const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const supabase = createClient(supabaseUrl, supabaseKey);

interface ValidFaviconResult {
  bytes: Uint8Array;
  contentType: string;
  sourceUrl: string;
}

function isPlaceholderSvg(bytes: Uint8Array, contentType: string): boolean {
  if (bytes.length >= 600) return false;
  const text = new TextDecoder().decode(bytes);
  const isSvg = contentType.toLowerCase().includes('svg') || text.includes('<svg');
  if (!isSvg) return false;
  const hasGrayCircle = text.includes('fill="#808080"') || text.includes("fill='#808080'");
  const hasFakeLetter = text.includes('>f</text>');
  return hasGrayCircle && hasFakeLetter;
}

function detectImageContentType(bytes: Uint8Array, headerType: string): string | null {
  if (!bytes || bytes.length < 64) {
    return null;
  }

  // PNG: 89 50 4E 47
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }

  // GIF: GIF8
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return 'image/gif';
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  // ICO / CUR: 00 00 01 00 or 00 00 02 00
  if (
    bytes[0] === 0x00 &&
    bytes[1] === 0x00 &&
    (bytes[2] === 0x01 || bytes[2] === 0x02) &&
    bytes[3] === 0x00
  ) {
    return 'image/x-icon';
  }

  // 检查文本特征（识别 SVG，排除 HTML / JSON 错误页）
  const headText = new TextDecoder().decode(bytes.slice(0, 512)).trimStart();
  const lowerHead = headText.toLowerCase();

  if (
    lowerHead.startsWith('<!doctype') ||
    lowerHead.startsWith('<html') ||
    lowerHead.startsWith('{') ||
    lowerHead.startsWith('[')
  ) {
    return null;
  }

  if (lowerHead.includes('<svg')) {
    if (isPlaceholderSvg(bytes, 'image/svg+xml')) {
      return null;
    }
    return 'image/svg+xml';
  }

  const normalizedHeader = (headerType || '').split(';')[0].trim().toLowerCase();
  if (normalizedHeader.startsWith('image/')) {
    if (normalizedHeader.includes('svg') && isPlaceholderSvg(bytes, normalizedHeader)) {
      return null;
    }
    return normalizedHeader;
  }

  return null;
}

async function fetchCandidate(
  candidateUrl: string,
  timeoutMs = 3500
): Promise<ValidFaviconResult | null> {
  try {
    const response = await fetch(candidateUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        Accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) return null;

    const buffer = await response.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const headerType = response.headers.get('content-type') || '';
    const detectedType = detectImageContentType(bytes, headerType);

    if (!detectedType) {
      return null;
    }

    return {
      bytes,
      contentType: detectedType,
      sourceUrl: candidateUrl,
    };
  } catch {
    return null;
  }
}

async function discoverIconFromHtml(domain: string): Promise<ValidFaviconResult | null> {
  const hostCandidates = domain.startsWith('www.') ? [domain] : [domain, `www.${domain}`];

  for (const host of hostCandidates) {
    try {
      const pageUrl = `https://${host}`;
      const response = await fetch(pageUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(3000),
      });

      if (!response.ok) continue;

      const htmlSlice = (await response.text()).slice(0, 32768);
      const relFirstMatch = htmlSlice.match(
        /<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]*href=["']([^"']+)["']/i
      );
      const hrefFirstMatch = htmlSlice.match(
        /<link[^>]+href=["']([^"']+)["'][^>]*rel=["'][^"']*icon[^"']*["']/i
      );
      const rawHref = relFirstMatch?.[1] || hrefFirstMatch?.[1];
      if (!rawHref) continue;

      const resolvedUrl = new URL(rawHref.trim(), response.url || pageUrl).href;
      const iconResult = await fetchCandidate(resolvedUrl, 3000);
      if (iconResult) {
        return iconResult;
      }
    } catch {
      continue;
    }
  }

  return null;
}

serve(async (req: Request) => {
  const { url, method } = req;
  const requestUrl = new URL(url);

  if (method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const domain = requestUrl.searchParams.get('domain');
    const size = parseInt(requestUrl.searchParams.get('size') || '64', 10) || 64;
    const forceRefresh = requestUrl.searchParams.get('refresh') === 'true';

    if (!domain) {
      return new Response(JSON.stringify({ error: '缺少domain参数' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const cleanDomain = domain.replace(/^(https?:\/\/)?(www\.)?/i, '').split('/')[0].toLowerCase();
    if (!cleanDomain) {
      return new Response(JSON.stringify({ error: '无效的domain参数' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const cacheKey = `favicons/${cleanDomain}-${size}.ico`;
    console.log(`Favicon请求: ${cleanDomain} (size: ${size})`);

    // 1. Storage 缓存检查（同样进行有效性与占位图校验，命中坏缓存则自动失效重抓）
    if (!forceRefresh) {
      try {
        const { data: existingFile } = await supabase.storage.from('favicons').download(cacheKey);
        if (existingFile) {
          const arrayBuffer = await existingFile.arrayBuffer();
          const bytes = new Uint8Array(arrayBuffer);
          const detectedContentType = detectImageContentType(bytes, existingFile.type || '');

          if (detectedContentType) {
            console.log(`使用有效缓存 favicon: ${cacheKey} (${detectedContentType})`);
            return new Response(arrayBuffer, {
              headers: {
                ...corsHeaders,
                'Content-Type': detectedContentType,
                'Cache-Control': 'public, max-age=2592000',
              },
            });
          } else {
            console.log(`缓存 favicon 无效或为占位图，重新抓取: ${cacheKey}`);
          }
        }
      } catch {
        console.log(`缓存未命中: ${cacheKey}`);
      }
    }

    // 2. Tier 1: 多源并发请求（按优先级选用第一个有效结果）
    const tier1Urls = [
      `https://favicon.im/${cleanDomain}?larger=true`,
      `https://${cleanDomain}/favicon.ico`,
      ...(!cleanDomain.startsWith('www.') ? [`https://www.${cleanDomain}/favicon.ico`] : []),
      `https://www.google.com/s2/favicons?domain=${cleanDomain}&sz=64`,
    ];

    const tier1Settled = await Promise.allSettled(
      tier1Urls.map((candidateUrl) => fetchCandidate(candidateUrl, 3500))
    );

    let winner: ValidFaviconResult | null = null;
    for (const item of tier1Settled) {
      if (item.status === 'fulfilled' && item.value) {
        winner = item.value;
        break;
      }
    }

    // 3. Tier 2: DuckDuckGo 与 HTML <link rel="icon"> 兜底
    if (!winner) {
      const ddgResult = await fetchCandidate(
        `https://icons.duckduckgo.com/ip3/${cleanDomain}.ico`,
        3500
      );
      if (ddgResult) {
        winner = ddgResult;
      } else {
        winner = await discoverIconFromHtml(cleanDomain);
      }
    }

    if (!winner) {
      return new Response(
        JSON.stringify({
          error: '无法获取有效 favicon',
          domain: cleanDomain,
          fallback: '/icon/favicon.png',
        }),
        {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // 4. 异步写入 Supabase Storage（不阻塞图标响应）
    const uploadPromise = supabase.storage
      .from('favicons')
      .upload(cacheKey, winner.bytes, {
        contentType: winner.contentType,
        cacheControl: '2592000',
        upsert: true,
      })
      .then(({ error: uploadError }: { error: { message: string } | null }) => {
        if (uploadError) {
          console.error('保存 favicon 到 Storage 失败:', uploadError.message);
        } else {
          console.log(`成功缓存 favicon: ${cacheKey}`);
        }
      })
      .catch((err: unknown) => {
        console.error('Storage 操作异常:', err);
      });

    const edgeRuntime = (
      globalThis as unknown as {
        EdgeRuntime?: { waitUntil?: (promise: Promise<unknown>) => void };
      }
    ).EdgeRuntime;

    if (edgeRuntime?.waitUntil) {
      edgeRuntime.waitUntil(uploadPromise);
    }

    return new Response(winner.bytes, {
      headers: {
        ...corsHeaders,
        'Content-Type': winner.contentType,
        'Cache-Control': 'public, max-age=2592000',
        'X-Favicon-Source': winner.sourceUrl,
        'X-Favicon-Size': winner.bytes.byteLength.toString(),
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Favicon 服务错误:', message);

    return new Response(
      JSON.stringify({
        error: 'Favicon 服务内部错误',
        message,
      }),
      {
        status: 500,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json',
        },
      }
    );
  }
});
