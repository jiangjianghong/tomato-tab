import { useEffect, useRef, useCallback, useState } from 'react';

export type AtmosphereParallaxMode = 'off' | 'drag' | 'always';

/**
 * 订阅系统 `prefers-reduced-motion: reduce` 偏好
 */
export function usePrefersReducedMotion(): boolean {
    const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
        typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)
    );

    useEffect(() => {
        if (typeof window === 'undefined' || !window.matchMedia) return;
        const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
        const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
        setPrefersReducedMotion(mql.matches);
        mql.addEventListener('change', onChange);
        return () => mql.removeEventListener('change', onChange);
    }, []);

    return prefersReducedMotion;
}

const ZERO_VEC = { x: 0, y: 0 };
const PARALLAX_DAMPING = 6; // 视差偏移指数阻尼系数（1/s）

/**
 * 氛围粒子鼠标视差随动 Hook：
 * - 'off'：关闭随动，平滑归零
 * - 'drag'：默认模式，仅按住鼠标左键拖动时相对起点产生随动，松开柔和回弹
 * - 'always'：全屏实时随动
 */
export function useAtmosphereParallax(parallaxMode: AtmosphereParallaxMode) {
    const modeRef = useRef<AtmosphereParallaxMode>(parallaxMode);
    const targetRef = useRef({ x: 0, y: 0 });
    const currentRef = useRef({ x: 0, y: 0 });

    modeRef.current = parallaxMode;

    useEffect(() => {
        const prefersReducedMotion =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

        if (parallaxMode === 'off' || prefersReducedMotion) {
            targetRef.current = { x: 0, y: 0 };
            return;
        }

        if (parallaxMode === 'always') {
            const handleMouseMove = (e: MouseEvent) => {
                const w = window.innerWidth || 1;
                const h = window.innerHeight || 1;
                targetRef.current = {
                    x: (e.clientX / w - 0.5) * 2,
                    y: (e.clientY / h - 0.5) * 2,
                };
            };

            const handleMouseLeave = () => {
                targetRef.current = { x: 0, y: 0 };
            };

            window.addEventListener('mousemove', handleMouseMove, { passive: true });
            document.addEventListener('mouseleave', handleMouseLeave);
            return () => {
                window.removeEventListener('mousemove', handleMouseMove);
                document.removeEventListener('mouseleave', handleMouseLeave);
                targetRef.current = { x: 0, y: 0 };
            };
        }

        // 'drag' 模式：平时静止，仅按住鼠标左键拖动时相对按下起点产生随动
        let isLeftPressed = false;
        let originX = 0;
        let originY = 0;

        const resetDrag = () => {
            isLeftPressed = false;
            targetRef.current = { x: 0, y: 0 };
        };

        const handleMouseDown = (e: MouseEvent) => {
            if (e.button !== 0) return;
            isLeftPressed = true;
            originX = e.clientX;
            originY = e.clientY;
            targetRef.current = { x: 0, y: 0 };
        };

        const handleMouseMove = (e: MouseEvent) => {
            if (!isLeftPressed) return;
            if ((e.buttons & 1) === 0) {
                resetDrag();
                return;
            }
            const rangeX = Math.max(160, (window.innerWidth || 1) * 0.35);
            const rangeY = Math.max(120, (window.innerHeight || 1) * 0.35);
            const nx = Math.max(-1, Math.min(1, (e.clientX - originX) / rangeX));
            const ny = Math.max(-1, Math.min(1, (e.clientY - originY) / rangeY));
            targetRef.current = { x: nx, y: ny };
        };

        window.addEventListener('mousedown', handleMouseDown);
        window.addEventListener('mousemove', handleMouseMove, { passive: true });
        window.addEventListener('mouseup', resetDrag);
        window.addEventListener('blur', resetDrag);
        window.addEventListener('dragstart', resetDrag);
        document.addEventListener('mouseleave', resetDrag);

        return () => {
            window.removeEventListener('mousedown', handleMouseDown);
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', resetDrag);
            window.removeEventListener('blur', resetDrag);
            window.removeEventListener('dragstart', resetDrag);
            document.removeEventListener('mouseleave', resetDrag);
            resetDrag();
        };
    }, [parallaxMode]);

    // 原地阻尼插值，每帧零对象分配
    const stepParallax = useCallback((dt: number): { x: number; y: number } => {
        const target = modeRef.current === 'off' ? ZERO_VEC : targetRef.current;
        const alpha = 1 - Math.exp(-PARALLAX_DAMPING * dt);
        const cur = currentRef.current;
        cur.x += (target.x - cur.x) * alpha;
        cur.y += (target.y - cur.y) * alpha;
        return cur;
    }, []);

    return stepParallax;
}
