/**
 * 图片颜色分析工具
 * 使用 Canvas API 计算图片平均颜色
 * 支持缓存机制，避免重复计算
 */

export interface ColorAnalysisResult {
    r: number;
    g: number;
    b: number;
    brightness: number; // 0-255，越高越亮
    isLight: boolean; // 是否为浅色/白色调
}

interface CachedColorResult extends ColorAnalysisResult {
    timestamp: number; // 缓存时间戳
}

interface ColorCache {
    [key: string]: CachedColorResult;
}

export interface MonetPalette {
  sourceHex: string; // 壁纸提取的主色 HEX
  accentLightRgb: string; // 浅色模式 UI 强调色 "r, g, b"
  accentLightHex: string;
  accentDarkRgb: string; // 深色模式 UI 强调色 "r, g, b"
  accentDarkHex: string;
  secondaryLightRgb: string; // 浅色辅助色 "r, g, b"
  secondaryDarkRgb: string; // 深色辅助色 "r, g, b"
  tintLightRgb: string; // 浅色模式玻璃染色基色
  tintDarkRgb: string; // 深色模式玻璃染色基色
  swatches: string[]; // 4 个代表性 HEX 色块
}

interface CachedMonetResult extends MonetPalette {
  timestamp: number;
}

interface MonetCache {
  [key: string]: CachedMonetResult;
}

const CACHE_KEY = 'wallpaper-color-cache';
const MONET_CACHE_KEY = 'wallpaper-monet-cache-v1';
const CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 缓存有效期7天

/**
 * 获取颜色缓存
 */
function getColorCache(): ColorCache {
    try {
        const cached = localStorage.getItem(CACHE_KEY);
        return cached ? JSON.parse(cached) : {};
    } catch {
        return {};
    }
}

/**
 * 保存颜色缓存
 */
function saveColorCache(cache: ColorCache): void {
    try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch (error) {
        console.warn('保存颜色缓存失败:', error);
    }
}

/**
 * 生成缓存键
 * - Bing 壁纸：使用日期作为键
 * - 自定义壁纸：使用壁纸 ID 作为键
 */
export function generateCacheKey(wallpaperId?: string): string {
    // 如果提供了壁纸 ID（自定义壁纸），直接使用
    if (wallpaperId) {
        return `custom:${wallpaperId}`;
    }

    // 对于 Bing 壁纸，使用当天日期作为键
    const today = new Date();
    const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    return `bing:${dateKey}`;
}

/**
 * 从缓存获取颜色分析结果
 */
export function getCachedColorResult(cacheKey: string): ColorAnalysisResult | null {
    const cache = getColorCache();
    const cached = cache[cacheKey];

    if (!cached) {
        return null;
    }

    // 检查缓存是否过期
    if (Date.now() - cached.timestamp > CACHE_MAX_AGE) {
        // 缓存过期，删除并返回 null
        delete cache[cacheKey];
        saveColorCache(cache);
        return null;
    }

    const { timestamp, ...result } = cached;
    return result;
}

/**
 * 缓存颜色分析结果
 */
export function cacheColorResult(cacheKey: string, result: ColorAnalysisResult): void {
    const cache = getColorCache();

    // 清理过期缓存
    const now = Date.now();
    Object.keys(cache).forEach(key => {
        if (now - cache[key].timestamp > CACHE_MAX_AGE) {
            delete cache[key];
        }
    });

    // 添加新缓存
    cache[cacheKey] = {
        ...result,
        timestamp: now,
    };

    saveColorCache(cache);
}

/**
 * 删除指定缓存
 */
export function deleteCachedColorResult(cacheKey: string): void {
    const cache = getColorCache();
    if (cache[cacheKey]) {
        delete cache[cacheKey];
        saveColorCache(cache);
    }
}

function getMonetCache(): MonetCache {
  try {
    const cached = localStorage.getItem(MONET_CACHE_KEY);
    return cached ? JSON.parse(cached) : {};
  } catch {
    return {};
  }
}

function saveMonetCache(cache: MonetCache): void {
  try {
    localStorage.setItem(MONET_CACHE_KEY, JSON.stringify(cache));
  } catch (error) {
    console.warn('保存莫奈颜色缓存失败:', error);
  }
}

function getCachedMonetResult(cacheKey: string): MonetPalette | null {
  const cache = getMonetCache();
  const cached = cache[cacheKey];
  if (!cached) return null;

  if (Date.now() - cached.timestamp > CACHE_MAX_AGE) {
    delete cache[cacheKey];
    saveMonetCache(cache);
    return null;
  }

  const { timestamp: _timestamp, ...palette } = cached;
  return palette;
}

function cacheMonetResult(cacheKey: string, palette: MonetPalette): void {
  const cache = getMonetCache();
  const now = Date.now();
  Object.keys(cache).forEach((key) => {
    if (now - cache[key].timestamp > CACHE_MAX_AGE) {
      delete cache[key];
    }
  });
  cache[cacheKey] = { ...palette, timestamp: now };
  saveMonetCache(cache);
}

/**
 * 清除所有颜色缓存
 */
export function clearAllColorCache(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
    localStorage.removeItem(MONET_CACHE_KEY);
  } catch (error) {
    console.warn('清除颜色缓存失败:', error);
  }
}

/**
 * 清除自定义壁纸的颜色缓存
 */
export function clearCustomWallpaperColorCache(wallpaperId: string): void {
  deleteCachedColorResult(`custom:${wallpaperId}`);
  const cache = getMonetCache();
  const key = `custom:${wallpaperId}`;
  if (cache[key]) {
    delete cache[key];
    saveMonetCache(cache);
  }
}

/**
 * 从已加载的 HTMLImageElement 直接采样中心上方区域平均颜色（避免重复创建 Image 解码）
 */
function sampleImageElementColor(img: HTMLImageElement): ColorAnalysisResult | null {
    try {
        if (!img.naturalWidth || !img.naturalHeight) {
            return null;
        }
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            console.warn('无法获取 Canvas 2D 上下文');
            return null;
        }

        const sampleSize = 10;
        canvas.width = sampleSize;
        canvas.height = sampleSize;

        const sourceX = img.naturalWidth * 0.2;
        const sourceY = img.naturalHeight * 0.05;
        const sourceWidth = img.naturalWidth * 0.6;
        const sourceHeight = img.naturalHeight * 0.35;

        ctx.drawImage(
            img,
            sourceX, sourceY, sourceWidth, sourceHeight,
            0, 0, sampleSize, sampleSize
        );

        const imageData = ctx.getImageData(0, 0, sampleSize, sampleSize);
        const pixels = imageData.data;

        let totalR = 0, totalG = 0, totalB = 0;
        const pixelCount = sampleSize * sampleSize;

        for (let i = 0; i < pixels.length; i += 4) {
            totalR += pixels[i];
            totalG += pixels[i + 1];
            totalB += pixels[i + 2];
        }

        const r = Math.round(totalR / pixelCount);
        const g = Math.round(totalG / pixelCount);
        const b = Math.round(totalB / pixelCount);
        const brightness = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
        const isLight = brightness > 150;

        return { r, g, b, brightness, isLight };
    } catch (error) {
        console.warn('分析图片颜色失败:', error);
        return null;
    }
}

/**
 * 分析图片中心上方区域的平均颜色
 * 重点分析时间和搜索栏所在位置（水平20%-80%，垂直5%-40%）
 * 使用10x10采样点取平均，性能好且精准
 * 支持缓存，避免重复计算
 * @param imageUrl 图片 URL（可以是 blob URL 或普通 URL）
 * @param cacheKey 可选的缓存键，不传则每次都重新计算
 * @param preloadedImage 可选已加载完成的图片元素，命中时直接复用避免二次解码
 * @returns 颜色分析结果
 */
export async function analyzeImageColor(
    imageUrl: string,
    cacheKey?: string,
    preloadedImage?: HTMLImageElement
): Promise<ColorAnalysisResult | null> {
    // 如果有缓存键，先尝试从缓存获取
    if (cacheKey) {
        const cached = getCachedColorResult(cacheKey);
        if (cached) {
            console.log('🎨 使用缓存的颜色分析结果:', cacheKey);
            return cached;
        }
    }

    if (preloadedImage && preloadedImage.complete && preloadedImage.naturalWidth > 0) {
        const result = sampleImageElementColor(preloadedImage);
        if (result) {
            if (cacheKey) {
                cacheColorResult(cacheKey, result);
            }
            return result;
        }
    }

    return new Promise((resolve) => {
        let settled = false;
        const img = new Image();
        if (!imageUrl.startsWith('blob:') && !imageUrl.startsWith('/')) {
            img.crossOrigin = 'anonymous';
        }

        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                resolve(null);
            }
        }, 5000);

        img.onload = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            const result = sampleImageElementColor(img);
            if (result && cacheKey) {
                cacheColorResult(cacheKey, result);
                console.log('🎨 缓存中心区域颜色分析结果:', cacheKey, result);
            }
            resolve(result);
        };

        img.onerror = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            console.warn('加载图片失败，无法分析颜色');
            resolve(null);
        };

        img.src = imageUrl;
    });
}

/**
 * 判断当前壁纸是否需要遮罩（偏白色）
 * 支持缓存
 * @param imageUrl 壁纸 URL
 * @param wallpaperId 可选的壁纸 ID（用于自定义壁纸缓存）
 * @param preloadedImage 可选已加载完成的图片元素
 * @returns 是否需要遮罩
 */
export async function shouldApplyOverlay(
    imageUrl: string,
    wallpaperId?: string,
    preloadedImage?: HTMLImageElement
): Promise<boolean> {
    const cacheKey = generateCacheKey(wallpaperId);
    const result = await analyzeImageColor(imageUrl, cacheKey, preloadedImage);

    if (!result) {
        // 分析失败时默认不应用遮罩
        return false;
    }

    console.log('🎨 壁纸中心区域颜色分析:', {
        cacheKey,
        rgb: `rgb(${result.r}, ${result.g}, ${result.b})`,
        brightness: result.brightness,
        isLight: result.isLight,
        note: '已优化为只分析中心上方区域（时间和搜索栏位置）',
    });

    return result.isLight;
}

// ========================= 莫奈壁纸取色 =========================

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;

  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    default:
      h = (rn - gn) / d + 4;
      break;
  }

  return { h: h * 60, s, l };
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp01(s);
  const ln = clamp01(l);

  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;

  let rn = 0;
  let gn = 0;
  let bn = 0;

  if (hn < 60) {
    rn = c;
    gn = x;
  } else if (hn < 120) {
    rn = x;
    gn = c;
  } else if (hn < 180) {
    gn = c;
    bn = x;
  } else if (hn < 240) {
    gn = x;
    bn = c;
  } else if (hn < 300) {
    rn = x;
    bn = c;
  } else {
    rn = c;
    bn = x;
  }

  return [
    Math.round((rn + m) * 255),
    Math.round((gn + m) * 255),
    Math.round((bn + m) * 255),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rgbTupleToString(rgb: [number, number, number]): string {
  return `${rgb[0]}, ${rgb[1]}, ${rgb[2]}`;
}

function hueDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

function buildMonetPalette(
  primaryHue: number,
  primarySat: number,
  primaryLight: number,
  secondaryHue: number,
  secondarySat: number,
  sourceRgb: [number, number, number]
): MonetPalette {
  const isNeutral = primarySat < 0.12;

  const accentLightS = isNeutral ? 0.18 : Math.min(0.68, Math.max(0.42, primarySat * 1.05));
  const accentLightL = Math.min(0.48, Math.max(0.36, primaryLight * 0.85));
  const accentLightTuple = hslToRgb(primaryHue, accentLightS, accentLightL);

  const accentDarkS = isNeutral ? 0.22 : Math.min(0.76, Math.max(0.48, primarySat * 1.08));
  const accentDarkL = Math.min(0.76, Math.max(0.64, primaryLight + 0.18));
  const accentDarkTuple = hslToRgb(primaryHue, accentDarkS, accentDarkL);

  const secLightS = isNeutral ? 0.16 : Math.min(0.62, Math.max(0.34, secondarySat * 0.95));
  const secLightTuple = hslToRgb(secondaryHue, secLightS, 0.52);

  const secDarkS = isNeutral ? 0.2 : Math.min(0.7, Math.max(0.4, secondarySat));
  const secDarkTuple = hslToRgb(secondaryHue, secDarkS, 0.68);

  const tintLightS = isNeutral ? 0.12 : Math.min(0.46, Math.max(0.22, primarySat * 0.72));
  const tintLightTuple = hslToRgb(primaryHue, tintLightS, 0.74);

  const tintDarkS = isNeutral ? 0.14 : Math.min(0.48, Math.max(0.24, primarySat * 0.74));
  const tintDarkTuple = hslToRgb(primaryHue, tintDarkS, 0.28);

  const sourceHex = rgbToHex(sourceRgb[0], sourceRgb[1], sourceRgb[2]);
  const accentLightHex = rgbToHex(...accentLightTuple);
  const accentDarkHex = rgbToHex(...accentDarkTuple);
  const secondaryHex = rgbToHex(...secDarkTuple);
  const tintLightHex = rgbToHex(...tintLightTuple);
  const tintDarkHex = rgbToHex(...tintDarkTuple);

  // 4 个代表性展示色块（去重后补齐）
  const candidates = [sourceHex, secondaryHex, tintLightHex, tintDarkHex, accentLightHex, accentDarkHex];
  const swatches: string[] = [];
  for (const hex of candidates) {
    if (!swatches.includes(hex)) {
      swatches.push(hex);
    }
    if (swatches.length === 4) break;
  }

  return {
    sourceHex,
    accentLightRgb: rgbTupleToString(accentLightTuple),
    accentLightHex,
    accentDarkRgb: rgbTupleToString(accentDarkTuple),
    accentDarkHex,
    secondaryLightRgb: rgbTupleToString(secLightTuple),
    secondaryDarkRgb: rgbTupleToString(secDarkTuple),
    tintLightRgb: rgbTupleToString(tintLightTuple),
    tintDarkRgb: rgbTupleToString(tintDarkTuple),
    swatches,
  };
}

/**
 * 从已加载的图片或视频元素采样并生成莫奈动态调色板
 */
function sampleMonetPaletteFromSource(
  source: HTMLImageElement | HTMLVideoElement
): MonetPalette | null {
  try {
    const isVideo = typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement;
    const width = isVideo ? source.videoWidth : (source as HTMLImageElement).naturalWidth;
    const height = isVideo ? source.videoHeight : (source as HTMLImageElement).naturalHeight;
    if (!width || !height) {
      return null;
    }

    const sampleSize = 36;
    const canvas = document.createElement('canvas');
    canvas.width = sampleSize;
    canvas.height = sampleSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }

    ctx.drawImage(source, 0, 0, sampleSize, sampleSize);
    const pixels = ctx.getImageData(0, 0, sampleSize, sampleSize).data;

    const BUCKETS = 24;
    const buckets = Array.from({ length: BUCKETS }, () => ({
      count: 0,
      sumR: 0,
      sumG: 0,
      sumB: 0,
      sumS: 0,
      sumL: 0,
      sumSinH: 0,
      sumCosH: 0,
    }));

    let totalR = 0;
    let totalB = 0;
    let totalPixels = 0;
    let totalChromatic = 0;

    for (let i = 0; i < pixels.length; i += 4) {
      const a = pixels[i + 3];
      if (a < 128) continue;

      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];

      totalR += r;
      totalB += b;
      totalPixels++;

      const { h, s, l } = rgbToHsl(r, g, b);
      // 过滤极暗、极亮和近灰像素
      if (l < 0.08 || l > 0.94 || s < 0.1) continue;

      const bucketIdx = Math.min(BUCKETS - 1, Math.floor(h / 15));
      const bucket = buckets[bucketIdx];
      const rad = (h * Math.PI) / 180;
      bucket.count++;
      bucket.sumR += r;
      bucket.sumG += g;
      bucket.sumB += b;
      bucket.sumS += s;
      bucket.sumL += l;
      bucket.sumSinH += Math.sin(rad);
      bucket.sumCosH += Math.cos(rad);
      totalChromatic++;
    }

    if (totalPixels === 0) {
      return null;
    }

    // 黑白或低饱和度壁纸：回退为优雅的蓝灰 / 暖灰中性莫奈色
    if (totalChromatic < 6) {
      const avgR = Math.round(totalR / totalPixels);
      const avgB = Math.round(totalB / totalPixels);
      const isWarm = avgR >= avgB + 4;
      const fallbackHue = isWarm ? 30 : 215;
      const fallbackRgb = hslToRgb(fallbackHue, 0.14, isWarm ? 0.56 : 0.52);
      return buildMonetPalette(fallbackHue, 0.1, 0.5, (fallbackHue + 28) % 360, 0.1, fallbackRgb);
    }

    const lightnessBell = (avgL: number): number => {
      if (avgL >= 0.3 && avgL <= 0.72) return 1;
      const dist = avgL < 0.3 ? 0.3 - avgL : avgL - 0.72;
      return Math.max(0.25, 1 - dist * 2.2);
    };

    const scored = buckets
      .map((bucket) => {
        if (bucket.count === 0) return null;
        const avgS = bucket.sumS / bucket.count;
        const avgL = bucket.sumL / bucket.count;
        const avgH =
          (((Math.atan2(bucket.sumSinH, bucket.sumCosH) * 180) / Math.PI) % 360 + 360) % 360;
        const score = (bucket.count / totalChromatic) * (0.35 + avgS * 1.15) * lightnessBell(avgL);
        return {
          hue: avgH,
          sat: avgS,
          light: avgL,
          rgb: [
            Math.round(bucket.sumR / bucket.count),
            Math.round(bucket.sumG / bucket.count),
            Math.round(bucket.sumB / bucket.count),
          ] as [number, number, number],
          score,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => b.score - a.score);

    const primary = scored[0];
    if (!primary) {
      return null;
    }

    // 挑选色相距离 ≥ 35° 的最高分桶作为辅助色，否则取主色相 +30°
    const secondary = scored.find((item) => hueDistance(item.hue, primary.hue) >= 35);
    const secondaryHue = secondary ? secondary.hue : (primary.hue + 30) % 360;
    const secondarySat = secondary ? secondary.sat : primary.sat * 0.9;

    return buildMonetPalette(
      primary.hue,
      primary.sat,
      primary.light,
      secondaryHue,
      secondarySat,
      primary.rgb
    );
  } catch (error) {
    console.warn('莫奈壁纸取色失败:', error);
    return null;
  }
}

/**
 * 提取图片壁纸的莫奈调色板（支持本地缓存与复用已加载的 img 元素）
 */
export async function extractMonetPalette(
  imageUrl: string,
  wallpaperId?: string,
  preloadedImage?: HTMLImageElement
): Promise<MonetPalette | null> {
  const cacheKey = generateCacheKey(wallpaperId);
  const cached = getCachedMonetResult(cacheKey);
  if (cached) {
    return cached;
  }

  if (preloadedImage && preloadedImage.complete && preloadedImage.naturalWidth > 0) {
    const palette = sampleMonetPaletteFromSource(preloadedImage);
    if (palette) {
      cacheMonetResult(cacheKey, palette);
      return palette;
    }
    return null;
  }

  return new Promise((resolve) => {
    let settled = false;
    const img = new Image();
    if (!imageUrl.startsWith('blob:') && !imageUrl.startsWith('/')) {
      img.crossOrigin = 'anonymous';
    }

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, 5000);

    img.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const palette = sampleMonetPaletteFromSource(img);
      if (palette) {
        cacheMonetResult(cacheKey, palette);
      }
      resolve(palette);
    };

    img.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(null);
    };

    img.src = imageUrl;
  });
}

/**
 * 从视频壁纸当前帧提取莫奈调色板
 */
export function extractMonetPaletteFromVideo(
  video: HTMLVideoElement,
  wallpaperId?: string
): MonetPalette | null {
  const cacheKey = generateCacheKey(wallpaperId);
  const cached = getCachedMonetResult(cacheKey);
  if (cached) {
    return cached;
  }

  const palette = sampleMonetPaletteFromSource(video);
  if (palette) {
    cacheMonetResult(cacheKey, palette);
  }
  return palette;
}
