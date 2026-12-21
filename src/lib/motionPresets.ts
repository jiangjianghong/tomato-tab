import { useEffect, useRef, useState } from 'react';
import type { Transition } from 'framer-motion';
import { useTransparency } from '@/contexts/TransparencyContext';

export type AnimationStyle = 'dynamic' | 'simple';

export const EASE_FLUENT = [0.22, 1, 0.36, 1] as const;
export const EASE_EXIT = [0.4, 0, 1, 1] as const;

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

export function getModalTransition(style: AnimationStyle): Transition {
  return style === 'dynamic'
    ? { type: 'spring', stiffness: 400, damping: 28, mass: 0.85 }
    : { duration: 0.18, ease: EASE_FLUENT };
}

export const MODAL_EXIT_TRANSITION: Transition = {
  duration: 0.14,
  ease: EASE_EXIT,
};

export function getPopoverTransition(style: AnimationStyle): Transition {
  return style === 'dynamic'
    ? { type: 'spring', stiffness: 460, damping: 28, mass: 0.7 }
    : { duration: 0.16, ease: EASE_FLUENT };
}

export function getIndicatorTransition(style: AnimationStyle): Transition {
  return style === 'dynamic'
    ? { type: 'spring', stiffness: 480, damping: 32, mass: 0.75 }
    : { duration: 0.2, ease: EASE_FLUENT };
}

export function getLayoutTransition(style: AnimationStyle): Transition {
  return style === 'dynamic'
    ? { type: 'spring', stiffness: 360, damping: 28, mass: 0.85 }
    : { duration: 0.22, ease: EASE_FLUENT };
}

export function getSearchWidthTransition(style: AnimationStyle): Transition {
  return style === 'dynamic'
    ? { type: 'spring', stiffness: 340, damping: 21, mass: 0.75 }
    : { type: 'spring', stiffness: 280, damping: 20, mass: 0.5 };
}

export const BACKDROP_TRANSITION: Transition = {
  duration: 0.18,
  ease: 'easeOut',
};

export function useMotionPresets() {
  const { animationStyle } = useTransparency();
  return {
    animationStyle,
    modalTransition: getModalTransition(animationStyle),
    modalExitTransition: MODAL_EXIT_TRANSITION,
    popoverTransition: getPopoverTransition(animationStyle),
    indicatorTransition: getIndicatorTransition(animationStyle),
    layoutTransition: getLayoutTransition(animationStyle),
    searchWidthTransition: getSearchWidthTransition(animationStyle),
    backdropTransition: BACKDROP_TRANSITION,
  };
}

/**
 * 帧率无关 RAF 物理循环辅助（用于彩带、庆祝粒子、番茄雨等全屏 DOM 特效）
 * step 返回 true 继续下一帧，返回 false 自动停止。
 */
export function startParticleLoop(
  step: (dt: number, elapsedSec: number) => boolean
): () => void {
  let rafId = 0;
  let stopped = false;
  let startTime: number | null = null;
  let lastTime: number | null = null;

  const tick = (now: number) => {
    if (stopped) return;
    if (startTime === null) {
      startTime = now;
      lastTime = now;
    }
    const dt = Math.min(Math.max((now - (lastTime ?? now)) / 1000, 0.001), 0.05);
    lastTime = now;
    const elapsedSec = (now - startTime) / 1000;

    if (step(dt, elapsedSec)) {
      rafId = requestAnimationFrame(tick);
    }
  };

  rafId = requestAnimationFrame(tick);
  return () => {
    stopped = true;
    cancelAnimationFrame(rafId);
  };
}

/**
 * 数字缓动计数 Hook（easeOutExpo），自动响应系统减弱动效设置
 */
export function useCountUp(
  target: number,
  durationMs = 850,
  enabled = true,
  decimals = 0
): number {
  const skipAnimation = prefersReducedMotion() || durationMs <= 0;
  const [value, setValue] = useState<number>(() => (skipAnimation ? target : 0));
  const currentValueRef = useRef<number>(skipAnimation ? target : 0);

  useEffect(() => {
    if (skipAnimation) {
      currentValueRef.current = target;
      return;
    }
    if (!enabled) {
      return;
    }

    const from = currentValueRef.current;
    let rafId = 0;
    let startTime: number | null = null;
    const factor = Math.pow(10, decimals);

    const tick = (now: number) => {
      if (startTime === null) startTime = now;
      const progress =
        from === target ? 1 : Math.min((now - startTime) / durationMs, 1);
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      const nextRaw = from + (target - from) * eased;
      const rounded =
        progress === 1 ? target : Math.round(nextRaw * factor) / factor;

      currentValueRef.current = rounded;
      setValue(rounded);

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs, enabled, decimals, skipAnimation]);

  return skipAnimation ? target : value;
}
