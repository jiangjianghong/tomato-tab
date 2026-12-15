/**
 * Favicon 处理工具函数
 * 统一管理图标自动/自定义判定、候选源列表与 URL 规范化（无循环依赖纯工具模块）
 */

/**
 * 提取干净域名（去除协议与 www. 前缀）
 */
export const extractDomain = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return (url || '').replace(/^(https?:\/\/)?(www\.)?/i, '').split('/')[0];
  }
};

/**
 * 提取网址的 origin（保留端口与协议，供直接加载 /favicon.ico）
 */
const extractOrigin = (urlOrDomain: string, fallbackDomain: string): string => {
  try {
    const withProtocol = /^https?:\/\//i.test(urlOrDomain)
      ? urlOrDomain
      : `https://${urlOrDomain}`;
    return new URL(withProtocol).origin;
  } catch {
    return `https://${fallbackDomain}`;
  }
};

/**
 * 判断图标 URL 是否属于「自动获取 / 默认占位」而非用户手动自定义图标
 */
export const isAutoFaviconUrl = (fav?: string): boolean => {
  const v = (fav || '').trim();
  if (!v || v === '/icon/favicon.png' || v === '/icon/chatgpt.svg') {
    return true;
  }
  const lower = v.toLowerCase();
  return (
    lower.includes('favicon-service') ||
    lower.includes('favicon.im') ||
    lower.includes('google.com/s2/favicons') ||
    lower.includes('icons.duckduckgo.com') ||
    lower.includes('api.allorigins.win') ||
    lower.includes('corsproxy.io') ||
    lower.includes('favicon.yandex.net')
  );
};

/**
 * 识别 favicon.im 返回的通用灰色 "f" 占位 SVG（~257 字节）
 */
export const isPlaceholderFaviconSvgText = (text: string): boolean => {
  return (
    (text.includes('fill="#808080"') || text.includes("fill='#808080'")) &&
    text.includes('>f</text>')
  );
};

/**
 * 获取主自动图标请求地址（优先走已校验占位图的 Supabase Edge Function）
 */
export const getPrimaryAutoFaviconUrl = (urlOrDomain: string): string => {
  const domain = extractDomain(urlOrDomain);
  if (!domain) return '/icon/favicon.png';

  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '');
  if (supabaseUrl) {
    return `${supabaseUrl}/functions/v1/favicon-service?domain=${encodeURIComponent(domain)}&size=64`;
  }
  return `https://favicon.im/${domain}?larger=true`;
};

/**
 * 构建去重且按优先级排列的自动获取图标候选列表
 */
export const getAutoFaviconCandidates = (
  urlOrDomain: string,
  cachedBlobUrl?: string | null
): string[] => {
  const domain = extractDomain(urlOrDomain);
  if (!domain) return ['/icon/favicon.png'];

  const candidates: string[] = [];
  const pushUnique = (u?: string | null) => {
    if (u && !candidates.includes(u)) {
      candidates.push(u);
    }
  };

  // 1. 可选的内存 Blob URL 缓存（0ms 瞬时命中）
  if (cachedBlobUrl && cachedBlobUrl.startsWith('blob:')) {
    pushUnique(cachedBlobUrl);
  }

  // 2. Supabase Storage CDN 公开直链 & Edge Function 代理
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '');
  if (supabaseUrl) {
    pushUnique(
      `${supabaseUrl}/storage/v1/object/public/favicons/favicons/${domain}-64.ico`
    );
    pushUnique(
      `${supabaseUrl}/functions/v1/favicon-service?domain=${encodeURIComponent(domain)}&size=64`
    );
  }

  // 3. 目标站点直连 /favicon.ico（<img> 标签无 CORS 限制，适合国内及内网站点）
  const origin = extractOrigin(urlOrDomain, domain);
  pushUnique(`${origin}/favicon.ico`);
  if (!origin.includes(`://${domain}`)) {
    pushUnique(`https://${domain}/favicon.ico`);
  }

  // 4. 公开图标服务兜底
  pushUnique(`https://favicon.im/${domain}?larger=true`);

  // 5. 最终本地兜底图标
  pushUnique('/icon/favicon.png');

  return candidates;
};

/**
 * 规范化待展示的图标 URL（已移除已失效的 allorigins 公共代理重写）
 */
export const processFaviconUrl = (
  url: string,
  _originalUrl: string,
  faviconUrl: string
): string => {
  if (!url || typeof url !== 'string') {
    return faviconUrl || '/icon/favicon.png';
  }

  if (url.startsWith('http://')) {
    if (url.includes('localhost') || url.includes('127.0.0.1')) {
      return url;
    }

    if (
      url.includes('favicon.im') ||
      url.includes('google.com') ||
      url.includes('duckduckgo.com')
    ) {
      return url.replace('http://', 'https://');
    }
  }

  return url;
};
