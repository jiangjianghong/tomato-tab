import { flushSync } from 'react-dom';
import { prefersReducedMotion } from '@/lib/motionPresets';

export interface TransitionOrigin {
  x: number;
  y: number;
}

type DocumentWithVT = Document & {
  startViewTransition?: (cb: () => void) => {
    ready: Promise<void>;
    finished: Promise<void>;
  };
};

interface PendingOriginRecord {
  x: number;
  y: number;
  ts: number;
}

const ORIGIN_TTL_MS = 10_000;
let pendingWallpaperOrigin: PendingOriginRecord | null = null;

/**
 * 默认光波扩散原点（搜索栏中心偏上）
 */
export function getDefaultOrigin(): TransitionOrigin {
  if (typeof window === 'undefined') {
    return { x: 0, y: 0 };
  }
  return {
    x: window.innerWidth / 2,
    y: window.innerHeight * 0.36,
  };
}

/**
 * 从鼠标/点击事件提取原点坐标；若为键盘触发的 (0, 0) 则取目标元素中心，否则回退默认原点
 */
export function getEventOrigin(
  e?: {
    clientX?: number;
    clientY?: number;
    currentTarget?: EventTarget | null;
  } | null
): TransitionOrigin {
  if (
    e &&
    typeof e.clientX === 'number' &&
    typeof e.clientY === 'number' &&
    Number.isFinite(e.clientX) &&
    Number.isFinite(e.clientY) &&
    !(e.clientX === 0 && e.clientY === 0)
  ) {
    return { x: e.clientX, y: e.clientY };
  }

  if (e?.currentTarget instanceof HTMLElement) {
    return getElementCenterOrigin(e.currentTarget);
  }

  return getDefaultOrigin();
}

/**
 * 取指定 DOM 元素的视觉中心点坐标
 */
export function getElementCenterOrigin(el?: HTMLElement | null): TransitionOrigin {
  if (!el) return getDefaultOrigin();
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return getDefaultOrigin();
  }
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

/**
 * 暂存即将触发的壁纸切换原点（跨设置弹窗与首页壁纸层传递）
 */
export function setPendingWallpaperOrigin(origin?: TransitionOrigin): void {
  const pos = origin ?? getDefaultOrigin();
  pendingWallpaperOrigin = { x: pos.x, y: pos.y, ts: Date.now() };
}

/**
 * 消费暂存的壁纸切换原点（超过 TTL 自动失效）
 */
export function consumePendingWallpaperOrigin(): TransitionOrigin | null {
  const record = pendingWallpaperOrigin;
  pendingWallpaperOrigin = null;
  if (!record) return null;
  if (Date.now() - record.ts > ORIGIN_TTL_MS) return null;
  return { x: record.x, y: record.y };
}

function computeEndRadius(origin: TransitionOrigin): number {
  return Math.hypot(
    Math.max(origin.x, window.innerWidth - origin.x),
    Math.max(origin.y, window.innerHeight - origin.y)
  );
}

/**
 * 渲染一圈从原点向外扩散的柔和光学波前（用于壁纸切换前沿或不支持 VT 的浏览器降级光环）
 */
export function spawnRadialLightRing(
  origin: TransitionOrigin,
  endRadius: number,
  options?: {
    durationMs?: number;
    zIndex?: number;
    variant?: 'theme' | 'wallpaper';
  }
): void {
  if (typeof document === 'undefined' || prefersReducedMotion()) {
    return;
  }

  const variant = options?.variant ?? 'wallpaper';
  const durationMs = options?.durationMs ?? (variant === 'theme' ? 520 : 780);
  const zIndex = options?.zIndex ?? (variant === 'theme' ? 2147483000 : -9);

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.inset = '0';
  container.style.overflow = 'hidden';
  container.style.pointerEvents = 'none';
  container.style.zIndex = String(zIndex);

  const ring = document.createElement('div');
  const diameter = Math.max(120, Math.ceil(endRadius * 2));
  ring.style.position = 'absolute';
  ring.style.left = `${origin.x}px`;
  ring.style.top = `${origin.y}px`;
  ring.style.width = `${diameter}px`;
  ring.style.height = `${diameter}px`;
  ring.style.borderRadius = '50%';
  ring.style.transform = 'translate(-50%, -50%) scale(0)';
  ring.style.willChange = 'transform, opacity';

  if (variant === 'theme') {
    ring.style.border = '2px solid rgba(var(--monet-accent-rgb, 147, 197, 253), 0.72)';
    ring.style.boxShadow =
      '0 0 28px rgba(var(--monet-accent-rgb, 147, 197, 253), 0.42), inset 0 0 24px rgba(255, 255, 255, 0.25)';
    ring.style.background =
      'radial-gradient(circle, transparent 62%, rgba(var(--monet-accent-rgb, 147, 197, 253), 0.16) 94%, rgba(255, 255, 255, 0.28) 100%)';
  } else {
    ring.style.border = '1.5px solid rgba(255, 255, 255, 0.65)';
    ring.style.boxShadow =
      '0 0 36px rgba(var(--monet-accent-rgb, 186, 230, 253), 0.45), inset 0 0 30px rgba(255, 255, 255, 0.22)';
    ring.style.background =
      'radial-gradient(circle, transparent 74%, rgba(var(--monet-accent-rgb, 186, 230, 253), 0.14) 95%, rgba(255, 255, 255, 0.26) 100%)';
  }

  container.appendChild(ring);
  document.body.appendChild(container);

  const cleanup = () => {
    container.parentNode?.removeChild(container);
  };

  if (typeof ring.animate === 'function') {
    const anim = ring.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0)', opacity: 0.95 },
        { transform: 'translate(-50%, -50%) scale(0.55)', opacity: 0.72, offset: 0.5 },
        { transform: 'translate(-50%, -50%) scale(1.03)', opacity: 0 },
      ],
      {
        duration: durationMs,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards',
      }
    );
    anim.onfinish = cleanup;
    anim.oncancel = cleanup;
    window.setTimeout(cleanup, durationMs + 120);
  } else {
    cleanup();
  }
}

/**
 * 主题切换径向光波扩散转场（优先使用 View Transitions API，不支持时降级为光学波纹）
 */
export function runThemeRadialTransition(
  applyChange: () => void,
  origin?: TransitionOrigin
): void {
  if (typeof document === 'undefined' || typeof window === 'undefined' || prefersReducedMotion()) {
    applyChange();
    return;
  }

  const pos = origin ?? getDefaultOrigin();
  const endRadius = computeEndRadius(pos);
  const doc = document as DocumentWithVT;

  if (typeof doc.startViewTransition === 'function') {
    const root = document.documentElement;
    root.setAttribute('data-vt-kind', 'theme');

    try {
      const vt = doc.startViewTransition(() => {
        flushSync(applyChange);
      });

      vt.ready
        .then(() => {
          try {
            root.animate(
              {
                clipPath: [
                  `circle(0px at ${pos.x}px ${pos.y}px)`,
                  `circle(${endRadius}px at ${pos.x}px ${pos.y}px)`,
                ],
              },
              {
                duration: 580,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                pseudoElement: '::view-transition-new(root)',
              }
            );
          } catch {
            // 忽略不支持 pseudoElement 动画的环境
          }
        })
        .catch(() => {
          // 忽略过渡被中断的情况
        });

      vt.finished.finally(() => {
        root.removeAttribute('data-vt-kind');
      });
      return;
    } catch {
      root.removeAttribute('data-vt-kind');
    }
  }

  applyChange();
  spawnRadialLightRing(pos, endRadius, {
    durationMs: 520,
    zIndex: 2147483000,
    variant: 'theme',
  });
}

/**
 * 对新壁纸图层执行实景径向 clip-path 展开 + 背后光学波前（让毛玻璃卡片折射穿过光波）
 */
export function animateWallpaperRadialReveal(
  el: HTMLElement | null,
  origin?: TransitionOrigin
): number {
  if (!el || typeof window === 'undefined' || prefersReducedMotion()) {
    return 0;
  }

  const pos = origin ?? getDefaultOrigin();
  const endRadius = computeEndRadius(pos);

  if (typeof el.animate === 'function') {
    try {
      el.animate(
        [
          { clipPath: `circle(0px at ${pos.x}px ${pos.y}px)` },
          { clipPath: `circle(${endRadius}px at ${pos.x}px ${pos.y}px)` },
        ],
        {
          duration: 760,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'none',
        }
      );
    } catch {
      // 忽略旧浏览器异常
    }
  }

  spawnRadialLightRing(pos, endRadius, {
    durationMs: 780,
    zIndex: -9,
    variant: 'wallpaper',
  });

  return 780;
}
