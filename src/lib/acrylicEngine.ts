/**
 * Win 11 Acrylic & Mica 光学引擎（高性能版）
 * 1. 初始化时离屏生成浅色 / 深色透明微米级磨砂噪点贴图并写入 CSS 变量；
 * 2. 单例 RAF 合并鼠标追光调度：仅计算并更新指针正下方唯一 [data-acrylic-specular]
 *    元素的局部 --acrylic-mx / --acrylic-my，零全局 Style Recalc，稳态 60fps。
 */

let initialized = false;
const grainBlobUrls: string[] = [];

function renderGrainToCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  img: ImageData,
  maxAlpha: number,
  brightMin: number,
  brightMax: number,
  seedInit: number
): Promise<string> {
  const data = img.data;
  let seed = seedInit >>> 0;

  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < data.length; i += 4) {
    const isLightPixel = rand() > 0.48;
    const tone = isLightPixel
      ? Math.round(brightMin + rand() * (255 - brightMin))
      : Math.round(rand() * brightMax);
    data[i] = tone;
    data[i + 1] = tone;
    data[i + 2] = tone;
    data[i + 3] = Math.round(rand() * maxAlpha);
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
      const size = 128;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const img = ctx.createImageData(size, size);
      const rootStyle = document.documentElement.style;

      // 先后复用同一 canvas 异步编码，避免首屏同步卡顿主线程
      renderGrainToCanvas(canvas, ctx, img, 12, 210, 48, 133742).then((lightGrain) => {
        rootStyle.setProperty('--acrylic-noise-light', lightGrain);
        return renderGrainToCanvas(canvas, ctx, img, 10, 220, 32, 918273);
      }).then((darkGrain) => {
        rootStyle.setProperty('--acrylic-noise-dark', darkGrain);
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

  window.addEventListener('beforeunload', () => {
    for (const url of grainBlobUrls) {
      URL.revokeObjectURL(url);
    }
    grainBlobUrls.length = 0;
  });

  scheduleGrainGeneration();
  initPointerSpecular();
}
