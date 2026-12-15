/**
 * 萤火虫效果组件
 * 使用双层 DPR Canvas + 离屏发光精灵与增量相位积分：
 * - 远景层（小光点，z-0）：位于背景之上、搜索框与卡片下方
 * - 近景层（大光晕，z-[25]）：位于搜索框之上、顶部控件与弹窗之下
 */
import { useEffect, useRef, useCallback } from 'react';
import { useAtmosphereParallax, AtmosphereParallaxMode } from './useAtmosphereParallax';

type FireflyLayer = 'far' | 'near';

interface Firefly {
    x: number;
    y: number;
    depth: number;
    glowRadius: number;
    opacity: number;
    targetOpacity: number;
    fadeRate: number;
    alphaScale: number;
    baseX: number;
    baseY: number;
    phaseX: number;
    phaseY: number;
    ampX: number;
    ampY: number;
    freqX: number;
    freqY: number;
    driftPhase: number;
    driftFreq: number;
    driftSpeed: number;
    colorIndex: number;
    layer: FireflyLayer;
    parallaxScale: number;
}

interface FireflyEffectProps {
    particleCount?: number;
    isSlowMotion?: boolean;
    isPaused?: boolean;
    isExiting?: boolean;
    onExitComplete?: () => void;
    parallaxMode?: AtmosphereParallaxMode;
    isSearchFocused?: boolean;
}

const SLOW_MOTION_FACTOR = 0.1;
const MOTION_DAMPING = 4.5;
const ENTER_DURATION_SEC = 2.0;
const WRAP_MARGIN = 80;

// 萤火虫颜色：温暖的黄色/橙色/黄绿
const FIREFLY_COLORS = [
    { r: 255, g: 220, b: 80 },  // 暖黄
    { r: 255, g: 190, b: 60 },  // 橙黄
    { r: 255, g: 240, b: 130 }, // 亮黄
    { r: 180, g: 255, b: 100 }, // 黄绿
] as const;

let cachedFireflySprites: HTMLCanvasElement[] | null = null;

function createFireflySprite(r: number, g: number, b: number): HTMLCanvasElement {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const half = size / 2;

        // 外围柔和荧光光晕
        const outerGrad = ctx.createRadialGradient(half, half, 0, half, half, half);
        outerGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.95)`);
        outerGrad.addColorStop(0.28, `rgba(${r}, ${g}, ${b}, 0.36)`);
        outerGrad.addColorStop(0.65, `rgba(${r}, ${g}, ${b}, 0.10)`);
        outerGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        ctx.fillStyle = outerGrad;
        ctx.fillRect(0, 0, size, size);

        // 中心暖白高光核
        const coreGrad = ctx.createRadialGradient(half, half, 0, half, half, half * 0.22);
        coreGrad.addColorStop(0, 'rgba(255, 255, 235, 0.98)');
        coreGrad.addColorStop(0.65, 'rgba(255, 255, 230, 0.65)');
        coreGrad.addColorStop(1, 'rgba(255, 255, 230, 0)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(half, half, half * 0.22, 0, Math.PI * 2);
        ctx.fill();
    }
    return canvas;
}

function getFireflySprites(): HTMLCanvasElement[] | null {
    if (typeof document === 'undefined') return null;
    if (cachedFireflySprites) return cachedFireflySprites;

    cachedFireflySprites = FIREFLY_COLORS.map((c) => createFireflySprite(c.r, c.g, c.b));
    return cachedFireflySprites;
}

export default function FireflyEffect({
    particleCount = 40,
    isSlowMotion = false,
    isPaused = false,
    isExiting = false,
    onExitComplete,
    parallaxMode = 'drag',
    isSearchFocused = false,
}: FireflyEffectProps) {
    const maxFireflies = particleCount;
    const farCanvasRef = useRef<HTMLCanvasElement>(null);
    const nearCanvasRef = useRef<HTMLCanvasElement>(null);
    const farCtxRef = useRef<CanvasRenderingContext2D | null>(null);
    const nearCtxRef = useRef<CanvasRenderingContext2D | null>(null);
    const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });

    const firefliesRef = useRef<Firefly[]>([]);
    const farListRef = useRef<Firefly[]>([]);
    const nearListRef = useRef<Firefly[]>([]);

    const animationFrameRef = useRef<number | null>(null);
    const lastTimeRef = useRef<number>(0);
    const spawnAccumulatorRef = useRef<number>(0);

    const isSlowMotionRef = useRef(isSlowMotion);
    const currentMotionFactorRef = useRef(1);
    const isExitingRef = useRef(isExiting);
    const onExitCompleteRef = useRef(onExitComplete);
    const hasNotifiedExitRef = useRef(false);
    const stepParallax = useAtmosphereParallax(parallaxMode);

    isSlowMotionRef.current = isSlowMotion;
    isExitingRef.current = isExiting;
    onExitCompleteRef.current = onExitComplete;

    const createFirefly = useCallback((width: number, height: number): Firefly => {
        const isFar = Math.random() < 0.6;
        const layer: FireflyLayer = isFar ? 'far' : 'near';
        const depth = isFar
            ? Math.random() * 0.55
            : 0.62 + Math.random() * 0.38;

        const baseX = Math.random() * width;
        const baseY = Math.random() * height;
        const glowRadius = isFar
            ? (1.6 + depth * 1.6) * 4.2
            : (2.8 + ((depth - 0.62) / 0.38) * 2.4) * 5.0;

        const alphaScale = isFar
            ? 0.36 + (depth / 0.55) * 0.22
            : 0.68 + ((depth - 0.62) / 0.38) * 0.32;

        const parallaxScale = isFar
            ? -(4 + (1 - depth / 0.55) * 12)
            : 6 + ((depth - 0.62) / 0.38) * 16;

        return {
            x: baseX,
            y: baseY,
            baseX,
            baseY,
            depth,
            glowRadius,
            opacity: 0,
            targetOpacity: 0.55 + Math.random() * 0.45,
            fadeRate: 0.9 + Math.random() * 1.2,
            alphaScale,
            phaseX: Math.random() * Math.PI * 2,
            phaseY: Math.random() * Math.PI * 2,
            ampX: 28 + depth * 65,
            ampY: 20 + depth * 45,
            freqX: 0.25 + Math.random() * 0.35,
            freqY: 0.20 + Math.random() * 0.30,
            driftPhase: Math.random() * Math.PI * 2,
            driftFreq: 0.14 + Math.random() * 0.18,
            driftSpeed: 6 + depth * 10,
            colorIndex: Math.floor(Math.random() * FIREFLY_COLORS.length),
            layer,
            parallaxScale,
        };
    }, []);

    const drawLayer = useCallback(
        (
            ctx: CanvasRenderingContext2D,
            list: Firefly[],
            sprites: HTMLCanvasElement[],
            px: number,
            py: number
        ) => {
            for (let i = 0; i < list.length; i++) {
                const f = list[i];
                const alpha = Math.max(0, Math.min(1, f.opacity * f.alphaScale));
                if (alpha <= 0.01) continue;
                const drawX = f.x + px * f.parallaxScale;
                const drawY = f.y + py * f.parallaxScale * 0.6;
                const diameter = f.glowRadius * 2;
                ctx.globalAlpha = alpha;
                ctx.drawImage(
                    sprites[f.colorIndex],
                    drawX - f.glowRadius,
                    drawY - f.glowRadius,
                    diameter,
                    diameter
                );
            }
        },
        []
    );

    const animate = useCallback(
        (currentTime: number) => {
            const farCtx = farCtxRef.current;
            const nearCtx = nearCtxRef.current;
            if (!farCtx || !nearCtx) return;

            const dt = Math.min(Math.max((currentTime - lastTimeRef.current) / 1000, 0), 0.05);
            lastTimeRef.current = currentTime;

            const { width, height } = sizeRef.current;
            if (width <= 0 || height <= 0) {
                animationFrameRef.current = requestAnimationFrame(animate);
                return;
            }

            farCtx.globalAlpha = 1;
            farCtx.clearRect(0, 0, width + 2, height + 2);
            nearCtx.globalAlpha = 1;
            nearCtx.clearRect(0, 0, width + 2, height + 2);

            const targetFactor = isSlowMotionRef.current ? SLOW_MOTION_FACTOR : 1;
            const motionAlpha = 1 - Math.exp(-MOTION_DAMPING * dt);
            currentMotionFactorRef.current += (targetFactor - currentMotionFactorRef.current) * motionAlpha;
            const motionFactor = currentMotionFactorRef.current;

            const { x: px, y: py } = stepParallax(dt);

            // 入场匀速补满粒子；满额或退场清零累加器
            const fireflies = firefliesRef.current;
            if (isExitingRef.current || fireflies.length >= maxFireflies) {
                spawnAccumulatorRef.current = 0;
            } else {
                const spawnRatePerSec = Math.max(1, maxFireflies / ENTER_DURATION_SEC);
                spawnAccumulatorRef.current = Math.min(
                    2,
                    spawnAccumulatorRef.current + spawnRatePerSec * dt
                );
                while (spawnAccumulatorRef.current >= 1 && fireflies.length < maxFireflies) {
                    fireflies.push(createFirefly(width, height));
                    spawnAccumulatorRef.current -= 1;
                }
            }

            const farList = farListRef.current;
            const nearList = nearListRef.current;
            farList.length = 0;
            nearList.length = 0;

            const exiting = isExitingRef.current;
            const exitDecay = exiting ? Math.exp(-2.4 * dt) : 1;
            let writeIdx = 0;

            for (let i = 0; i < fireflies.length; i++) {
                const f = fireflies[i];

                if (exiting) {
                    f.opacity *= exitDecay;
                    f.baseY -= (26 + f.depth * 30) * dt;
                    f.targetOpacity = 0;
                    if (f.opacity <= 0.02) continue;
                } else {
                    const fadeAlpha = 1 - Math.exp(-f.fadeRate * motionFactor * dt);
                    f.opacity += (f.targetOpacity - f.opacity) * fadeAlpha;
                    if (Math.abs(f.opacity - f.targetOpacity) < 0.03) {
                        f.targetOpacity = Math.random() > 0.7 ? 0 : 0.55 + Math.random() * 0.45;
                    }
                }

                // 增量相位积分（避免慢放过渡期间发生位置跳变）
                f.phaseX += f.freqX * motionFactor * dt;
                f.phaseY += f.freqY * motionFactor * dt;
                f.driftPhase += f.driftFreq * motionFactor * dt;

                f.baseX += Math.sin(f.driftPhase) * f.driftSpeed * motionFactor * dt;
                f.baseY += Math.cos(f.driftPhase * 0.8) * f.driftSpeed * 0.7 * motionFactor * dt;

                if (f.baseX < -WRAP_MARGIN) f.baseX = width + WRAP_MARGIN;
                else if (f.baseX > width + WRAP_MARGIN) f.baseX = -WRAP_MARGIN;
                if (f.baseY < -WRAP_MARGIN) f.baseY = height + WRAP_MARGIN;
                else if (f.baseY > height + WRAP_MARGIN) f.baseY = -WRAP_MARGIN;

                f.x = f.baseX + Math.sin(f.phaseX) * f.ampX;
                f.y = f.baseY + Math.cos(f.phaseY) * f.ampY;

                fireflies[writeIdx++] = f;
                if (f.layer === 'far') farList.push(f);
                else nearList.push(f);
            }
            fireflies.length = writeIdx;

            if (exiting && fireflies.length === 0 && !hasNotifiedExitRef.current) {
                hasNotifiedExitRef.current = true;
                onExitCompleteRef.current?.();
            }

            const sprites = getFireflySprites();
            if (sprites) {
                drawLayer(farCtx, farList, sprites, px, py);
                drawLayer(nearCtx, nearList, sprites, px, py);
            }

            animationFrameRef.current = requestAnimationFrame(animate);
        },
        [createFirefly, drawLayer, maxFireflies, stepParallax]
    );

    const resizeCanvas = useCallback(() => {
        const farCanvas = farCanvasRef.current;
        const nearCanvas = nearCanvasRef.current;
        if (!farCanvas || !nearCanvas) return;

        const width = window.innerWidth;
        const height = window.innerHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        sizeRef.current = { width, height, dpr };

        farCanvas.width = Math.round(width * dpr);
        farCanvas.height = Math.round(height * dpr);
        farCanvas.style.width = `${width}px`;
        farCanvas.style.height = `${height}px`;

        nearCanvas.width = Math.round(width * dpr);
        nearCanvas.height = Math.round(height * dpr);
        nearCanvas.style.width = `${width}px`;
        nearCanvas.style.height = `${height}px`;

        const farCtx = farCanvas.getContext('2d');
        const nearCtx = nearCanvas.getContext('2d');
        farCtxRef.current = farCtx;
        nearCtxRef.current = nearCtx;

        farCtx?.setTransform(dpr, 0, 0, dpr, 0, 0);
        nearCtx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }, []);

    useEffect(() => {
        resizeCanvas();
        spawnAccumulatorRef.current = 0;
        window.addEventListener('resize', resizeCanvas);

        const farList = farListRef.current;
        const nearList = nearListRef.current;

        return () => {
            window.removeEventListener('resize', resizeCanvas);
            firefliesRef.current = [];
            farList.length = 0;
            nearList.length = 0;
        };
    }, [resizeCanvas]);

    useEffect(() => {
        const stopLoop = () => {
            if (animationFrameRef.current !== null) {
                cancelAnimationFrame(animationFrameRef.current);
                animationFrameRef.current = null;
            }
        };

        const startLoop = () => {
            if (isPaused || document.visibilityState !== 'visible') {
                stopLoop();
                return;
            }
            if (animationFrameRef.current === null) {
                lastTimeRef.current = performance.now();
                animationFrameRef.current = requestAnimationFrame(animate);
            }
        };

        startLoop();
        document.addEventListener('visibilitychange', startLoop);

        return () => {
            stopLoop();
            document.removeEventListener('visibilitychange', startLoop);
        };
    }, [animate, isPaused]);

    return (
        <>
            <canvas
                ref={farCanvasRef}
                className="fixed inset-0 pointer-events-none z-0"
                style={{ background: 'transparent' }}
            />
            <canvas
                ref={nearCanvasRef}
                className="fixed inset-0 pointer-events-none z-[25] transition-opacity duration-300"
                style={{
                    background: 'transparent',
                    opacity: isPaused ? 0 : isSearchFocused ? 0.35 : 1,
                }}
            />
        </>
    );
}
