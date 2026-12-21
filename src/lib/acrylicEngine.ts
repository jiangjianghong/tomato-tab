/**
 * Win 11 Acrylic & Mica 光学引擎（高性能版）
 * 1. 初始化时离屏生成浅色 / 深色透明微米级磨砂噪点贴图并写入 CSS 变量；
 * 2. 单例 RAF 合并鼠标追光调度：仅计算并更新指针正下方唯一 [data-acrylic-specular]
 *    元素的局部 --acrylic-mx / --acrylic-my，零全局 Style Recalc，稳态 60fps。
 */

let initialized = false;
let liquidFiltersMounted = false;
const grainBlobUrls: string[] = [];

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';

function clampByte(value: number): number {
  if (value <= 0) return 0;
  if (value >= 255) return 255;
  return Math.round(value);
}

/** 精确 2D 圆角矩形 SDF（内部为负，边界为 0，外部为正） */
function roundedBoxSdf(cx: number, cy: number, hx: number, hy: number, r: number): number {
  const qx = Math.abs(cx) - (hx - r);
  const qy = Math.abs(cy) - (hy - r);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
}

/** 生成凸透镜边缘折射位移贴图（内部严格中性 128，边缘按法线向内采样包裹） */
function generateLensDisplacementDataUrl(
  width: number,
  height: number,
  radius: number,
  bezel: number
): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(width, height);
  const data = img.data;
  const hx = width * 0.5;
  const hy = height * 0.5;
  const eps = 1;

  for (let y = 0; y < height; y++) {
    const cy = y + 0.5 - hy;
    for (let x = 0; x < width; x++) {
      const cx = x + 0.5 - hx;
      const idx = (y * width + x) * 4;
      const d = -roundedBoxSdf(cx, cy, hx, hy, radius);

      // 中心区域与外部保持绝对中性（128），保证文字图标零畸变
      if (d >= bezel || d < 0) {
        data[idx] = 128;
        data[idx + 1] = 128;
        data[idx + 2] = 128;
        data[idx + 3] = 255;
        continue;
      }

      // 有限差分求平滑外法线
      const gx =
        roundedBoxSdf(cx + eps, cy, hx, hy, radius) -
        roundedBoxSdf(cx - eps, cy, hx, hy, radius);
      const gy =
        roundedBoxSdf(cx, cy + eps, hx, hy, radius) -
        roundedBoxSdf(cx, cy - eps, hx, hy, radius);
      const len = Math.hypot(gx, gy) || 1;
      const nx = gx / len;
      const ny = gy / len;

      // 边缘弯月凸面曲线
      const t = 1 - d / bezel;
      const mag = Math.pow(t, 1.6);

      // 向内采样方向（拉取内部画面向边缘放大包裹，避免越界黑边）
      const dx = -nx * mag;
      const dy = -ny * mag;

      data[idx] = clampByte(128 + dx * 127);
      data[idx + 1] = clampByte(128 + dy * 127);
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}

function createSvgEl(tag: string, attrs: Record<string, string>): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, val] of Object.entries(attrs)) {
    el.setAttribute(key, val);
  }
  return el;
}

function setFeImageHref(feImage: SVGElement, dataUrl: string): void {
  feImage.setAttribute('href', dataUrl);
  feImage.setAttributeNS(XLINK_NS, 'xlink:href', dataUrl);
}

/** 仅在 Chromium 内核浏览器且质量模式下按需挂载液态玻璃 SVG 光学折射滤镜 */
export function ensureLiquidGlassFilters(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || liquidFiltersMounted) {
    return;
  }

  const supportsBackdrop =
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('backdrop-filter', 'blur(1px)');
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isChromium = /Chrome|Chromium|Edg\//.test(ua) && !/Firefox/.test(ua);

  if (!supportsBackdrop || !isChromium) {
    return;
  }

  if (document.getElementById('liquid-glass-svg-defs')) {
    liquidFiltersMounted = true;
    document.documentElement.setAttribute('data-liquid-refract', 'true');
    return;
  }

  try {
    const cardMapUrl = generateLensDisplacementDataUrl(256, 256, 32, 26);
    const pillMapUrl = generateLensDisplacementDataUrl(512, 128, 62, 22);
    if (!cardMapUrl || !pillMapUrl) return;

    const svg = createSvgEl('svg', {
      id: 'liquid-glass-svg-defs',
      'aria-hidden': 'true',
      focusable: 'false',
    });
    svg.setAttribute(
      'style',
      'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:-9999px;top:-9999px;'
    );

    const defs = createSvgEl('defs', {});

    // 1. 卡片单通道高效光学透镜折射
    const cardFilter = createSvgEl('filter', {
      id: 'liquid-glass-card',
      filterUnits: 'objectBoundingBox',
      x: '0%',
      y: '0%',
      width: '100%',
      height: '100%',
      'color-interpolation-filters': 'sRGB',
    });
    cardFilter.appendChild(
      createSvgEl('feGaussianBlur', {
        in: 'SourceGraphic',
        stdDeviation: '4.2',
        edgeMode: 'duplicate',
        result: 'soft',
      })
    );
    const cardFeImage = createSvgEl('feImage', {
      preserveAspectRatio: 'none',
      result: 'dispMap',
    });
    setFeImageHref(cardFeImage, cardMapUrl);
    cardFilter.appendChild(cardFeImage);
    cardFilter.appendChild(
      createSvgEl('feDisplacementMap', {
        in: 'soft',
        in2: 'dispMap',
        scale: '16',
        xChannelSelector: 'R',
        yChannelSelector: 'G',
      })
    );
    defs.appendChild(cardFilter);

    // 2. 搜索框 3 通道 RGB 棱镜色散折射
    const pillFilter = createSvgEl('filter', {
      id: 'liquid-glass-pill',
      filterUnits: 'objectBoundingBox',
      x: '0%',
      y: '0%',
      width: '100%',
      height: '100%',
      'color-interpolation-filters': 'sRGB',
    });
    pillFilter.appendChild(
      createSvgEl('feGaussianBlur', {
        in: 'SourceGraphic',
        stdDeviation: '4.8',
        edgeMode: 'duplicate',
        result: 'soft',
      })
    );
    const pillFeImage = createSvgEl('feImage', {
      preserveAspectRatio: 'none',
      result: 'dispMap',
    });
    setFeImageHref(pillFeImage, pillMapUrl);
    pillFilter.appendChild(pillFeImage);

    // R / G / B 三通道差异化折射产生棱镜色散
    pillFilter.appendChild(
      createSvgEl('feDisplacementMap', {
        in: 'soft',
        in2: 'dispMap',
        scale: '18',
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        result: 'dispR',
      })
    );
    pillFilter.appendChild(
      createSvgEl('feColorMatrix', {
        in: 'dispR',
        type: 'matrix',
        values: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0',
        result: 'rCh',
      })
    );

    pillFilter.appendChild(
      createSvgEl('feDisplacementMap', {
        in: 'soft',
        in2: 'dispMap',
        scale: '14',
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        result: 'dispG',
      })
    );
    pillFilter.appendChild(
      createSvgEl('feColorMatrix', {
        in: 'dispG',
        type: 'matrix',
        values: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0',
        result: 'gCh',
      })
    );

    pillFilter.appendChild(
      createSvgEl('feDisplacementMap', {
        in: 'soft',
        in2: 'dispMap',
        scale: '10',
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        result: 'dispB',
      })
    );
    pillFilter.appendChild(
      createSvgEl('feColorMatrix', {
        in: 'dispB',
        type: 'matrix',
        values: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0',
        result: 'bCh',
      })
    );

    pillFilter.appendChild(
      createSvgEl('feBlend', {
        in: 'rCh',
        in2: 'gCh',
        mode: 'screen',
        result: 'rg',
      })
    );
    pillFilter.appendChild(
      createSvgEl('feBlend', {
        in: 'rg',
        in2: 'bCh',
        mode: 'screen',
      })
    );
    defs.appendChild(pillFilter);

    svg.appendChild(defs);
    const mount = () => {
      if (document.body && !document.getElementById('liquid-glass-svg-defs')) {
        document.body.appendChild(svg);
        liquidFiltersMounted = true;
        window.requestAnimationFrame(() => {
          document.documentElement.setAttribute('data-liquid-refract', 'true');
        });
      }
    };

    if (document.body) {
      mount();
    } else {
      document.addEventListener('DOMContentLoaded', mount, { once: true });
    }
  } catch {
    // 忽略异常，CSS 自动保持高通透液态降级
  }
}

function renderGrainToCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  img: ImageData,
  maxAlpha: number,
  toneMin: number,
  toneMax: number,
  seedInit: number
): Promise<string> {
  const data = img.data;
  let seed = seedInit >>> 0;

  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const toneSpan = toneMax - toneMin;

  for (let i = 0; i < data.length; i += 4) {
    // 柔和三角分布微光颗粒（无纯黑椒盐脏点）
    const tone = Math.round(toneMin + ((rand() + rand()) * 0.5) * toneSpan);
    // 平方分布偏向稀疏透明，避免满屏噪点发灰
    const alpha = Math.round(rand() * rand() * maxAlpha);
    data[i] = tone;
    data[i + 1] = tone;
    data[i + 2] = tone;
    data[i + 3] = alpha;
  }

  ctx.putImageData(img, 0, 0);

  return new Promise((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (blob) {
          const url = URL.createObjectURL(blob);
          grainBlobUrls.push(url);
          resolve(`url("${url}")`);
        } else {
          resolve(`url("${canvas.toDataURL('image/png')}")`);
        }
      }, 'image/png');
    } else {
      resolve(`url("${canvas.toDataURL('image/png')}")`);
    }
  });
}

function scheduleGrainGeneration(): void {
  if (typeof document === 'undefined') return;

  const run = () => {
    try {
      const cssTileSize = 160; // 160px 在 100%/125%/150%/175%/200% 缩放下均为精确整数物理像素
      const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
      const physicalSize = Math.round(cssTileSize * dpr);

      const canvas = document.createElement('canvas');
      canvas.width = physicalSize;
      canvas.height = physicalSize;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const img = ctx.createImageData(physicalSize, physicalSize);
      const rootStyle = document.documentElement.style;
      rootStyle.setProperty('--acrylic-noise-tile', `${cssTileSize}px`);

      // 先后复用同一 canvas 异步编码，避免首屏同步卡顿主线程
      renderGrainToCanvas(canvas, ctx, img, 7, 205, 255, 133742).then((lightGrain) => {
        rootStyle.setProperty('--acrylic-noise-light', lightGrain);
        return renderGrainToCanvas(canvas, ctx, img, 6, 185, 245, 918273);
      }).then((darkGrain) => {
        rootStyle.setProperty('--acrylic-noise-dark', darkGrain);
        return renderGrainToCanvas(canvas, ctx, img, 5, 220, 255, 514273);
      }).then((tintedGrain) => {
        rootStyle.setProperty('--acrylic-noise-tinted', tintedGrain);
      }).catch(() => {
        // 忽略无 Canvas 环境异常，CSS 自动保持优雅降级
      });
    } catch {
      // 忽略无 Canvas 环境异常
    }
  };

  // 延迟到首帧渲染后异步执行，不阻塞 React 首次挂载
  if (typeof window !== 'undefined' && 'requestAnimationFrame' in window) {
    window.requestAnimationFrame(() => {
      setTimeout(run, 0);
    });
  } else {
    setTimeout(run, 0);
  }
}

function initPointerSpecular(): void {
  if (typeof window === 'undefined') return;

  // 触屏设备或用户开启减少动画时不启用追光
  const hasHover = window.matchMedia?.('(hover: hover)').matches ?? true;
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  if (!hasHover || reduceMotion) return;

  let activeEl: HTMLElement | null = null;
  let rafId: number | null = null;
  let latestX = 0;
  let latestY = 0;
  let latestTarget: EventTarget | null = null;

  const clearActive = () => {
    if (activeEl) {
      activeEl.removeAttribute('data-acrylic-lit');
      activeEl = null;
    }
  };

  const flush = () => {
    rafId = null;
    const targetEl =
      latestTarget instanceof Element
        ? (latestTarget.closest('[data-acrylic-specular]') as HTMLElement | null)
        : null;

    if (activeEl && activeEl !== targetEl) {
      activeEl.removeAttribute('data-acrylic-lit');
      activeEl = null;
    }

    if (!targetEl) return;

    const rect = targetEl.getBoundingClientRect();
    const rx = latestX - rect.left;
    const ry = latestY - rect.top;

    targetEl.style.setProperty('--acrylic-mx', `${rx.toFixed(1)}px`);
    targetEl.style.setProperty('--acrylic-my', `${ry.toFixed(1)}px`);
    if (targetEl.getAttribute('data-acrylic-lit') !== 'true') {
      targetEl.setAttribute('data-acrylic-lit', 'true');
    }
    activeEl = targetEl;
  };

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    latestX = e.clientX;
    latestY = e.clientY;
    latestTarget = e.target;
    if (rafId === null) {
      rafId = window.requestAnimationFrame(flush);
    }
  };

  const onPointerLeave = () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    clearActive();
  };

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('pointerleave', onPointerLeave, { passive: true });
  window.addEventListener('blur', onPointerLeave, { passive: true });
}

export function initWin11Acrylic(): void {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;

  // 同步初始化玻璃渲染模式属性，避免 React 挂载前闪烁
  let initialQuality: 'performance' | 'quality' = 'performance';
  if (typeof document !== 'undefined') {
    try {
      const saved = window.localStorage.getItem('glassQuality');
      initialQuality = saved === 'quality' ? 'quality' : 'performance';
      document.documentElement.setAttribute('data-glass-quality', initialQuality);
    } catch {
      document.documentElement.setAttribute('data-glass-quality', 'performance');
    }
  }

  window.addEventListener('beforeunload', () => {
    for (const url of grainBlobUrls) {
      URL.revokeObjectURL(url);
    }
    grainBlobUrls.length = 0;
  });

  scheduleGrainGeneration();
  initPointerSpecular();

  // 仅当初始化已开启质量模式时，延迟到首帧后挂载光学折射滤镜
  if (initialQuality === 'quality') {
    if ('requestAnimationFrame' in window) {
      window.requestAnimationFrame(() => {
        setTimeout(() => ensureLiquidGlassFilters(), 0);
      });
    } else {
      setTimeout(() => ensureLiquidGlassFilters(), 0);
    }
  }
}
