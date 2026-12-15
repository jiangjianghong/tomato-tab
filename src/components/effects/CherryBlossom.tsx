/**
 * 樱花花瓣效果组件
 * 使用三层 DPR Canvas 实现视觉深度、稳态飘落与 UI 物理交互：
 * - 远景层（小花瓣，z-0）：位于背景之上、搜索框与卡片下方
 * - 中景交互层（清晰花瓣，z-[5]）：与 UI 同焦平面，落在卡片/搜索框顶边停驻并响应物理交互
 * - 近景层（大花瓣/散景，z-[25]）：位于搜索框之上、下拉建议与顶部控件之下（同时承接搜索框顶边花瓣）
 */
import { useEffect, useRef, useCallback } from 'react';
import {
    useAtmosphereParallax,
    usePrefersReducedMotion,
    AtmosphereParallaxMode,
} from './useAtmosphereParallax';
import {
    AtmosphereSurfaceEngine,
    PETAL_SURFACE_CONFIG,
    SurfaceRenderCallbacks,
} from './atmosphereSurfacePhysics';

type PetalLayer = 'far' | 'mid' | 'near';
type OpacityBucket = 0 | 1 | 2;

interface Petal {
    x: number;
    y: number;
    depth: number;
    size: number;
    speed: number;
    windFactor: number;
    swing: number;
    swingSpeed: number;
    swingOffset: number;
    rotation: number;
    rotationSpeed: number;
    tilt: number;
    tiltSpeed: number;
    opacityBucket: OpacityBucket;
    layer: PetalLayer;
    colorIndex: number;
    isBokeh: boolean;
    parallaxScale: number;
}

interface CherryBlossomProps {
    particleCount?: number;
    windEnabled?: boolean;
    isSlowMotion?: boolean;
    isPaused?: boolean;
    isExiting?: boolean;
    onExitComplete?: () => void;
    parallaxMode?: AtmosphereParallaxMode;
    isSearchFocused?: boolean;
    interactive?: boolean;
}

interface PetalSpriteSet {
    sharp: HTMLCanvasElement[];
    bokeh: HTMLCanvasElement[];
}

const SLOW_MOTION_FACTOR = 0.1;
const MOTION_DAMPING = 4.5;
const FOCUS_DAMPING = 8.0;
const EXIT_SPEED_MULTIPLIER = 2.2;
const EXIT_MAX_HOLD_MS = 2500;
const ENTER_DURATION = 1200;
const WRAP_MARGIN = 36;

const FAR_ALPHAS: readonly [number, number, number] = [0.34, 0.48, 0.62];
const MID_ALPHAS: readonly [number, number, number] = [0.60, 0.78, 0.94];
const NEAR_ALPHAS: readonly [number, number, number] = [0.58, 0.76, 0.92];

const PETAL_GRADIENTS: ReadonlyArray<readonly [string, string]> = [
    ['#ffd6e0', '#ffb3c6'],
    ['#ffc2d1', '#ff8fa3'],
    ['#ffe0e9', '#ffb8ca'],
    ['#ffd0dc', '#fa9fb5'],
    ['#ffebf0', '#ffc4d4'],
];

let cachedPetalSprites: PetalSpriteSet | null = null;

function drawPetalShape(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    topColor: string,
    bottomColor: string
) {
    const cx = w * 0.5;
    const topY = h * 0.14;
    const notchY = h * 0.22;
    const bottomY = h * 0.88;

    const grad = ctx.createLinearGradient(cx, topY, cx, bottomY);
    grad.addColorStop(0, topColor);
    grad.addColorStop(1, bottomColor);

    ctx.beginPath();
    ctx.moveTo(cx, bottomY);
    ctx.bezierCurveTo(w * 0.88, h * 0.64, w * 0.92, h * 0.28, w * 0.64, topY);
    ctx.quadraticCurveTo(w * 0.55, topY + 2, cx, notchY);
    ctx.quadraticCurveTo(w * 0.45, topY + 2, w * 0.36, topY);
    ctx.bezierCurveTo(w * 0.08, h * 0.28, w * 0.12, h * 0.64, cx, bottomY);
    ctx.closePath();

    ctx.fillStyle = grad;
    ctx.fill();
}

function createPetalSprite(
    colors: readonly [string, string],
    blurred: boolean
): HTMLCanvasElement {
    const w = 48;
    const h = 64;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        if (blurred) {
            try {
                ctx.filter = 'blur(1.4px)';
            } catch {
                ctx.globalAlpha = 0.88;
            }
        }
        drawPetalShape(ctx, w, h, colors[0], colors[1]);
        ctx.filter = 'none';
        ctx.globalAlpha = 1;
    }
    return canvas;
}

function getPetalSprites(): PetalSpriteSet | null {
    if (typeof document === 'undefined') return null;
    if (cachedPetalSprites) return cachedPetalSprites;

    cachedPetalSprites = {
        sharp: PETAL_GRADIENTS.map((colors) => createPetalSprite(colors, false)),
        bokeh: PETAL_GRADIENTS.map((colors) => createPetalSprite(colors, true)),
    };
    return cachedPetalSprites;
}

function drawTransformedPetal(
    ctx: CanvasRenderingContext2D,
    sprite: HTMLCanvasElement,
    x: number,
    y: number,
    size: number,
    rotation: number,
    tilt: number,
    scaleX = 1,
    scaleYExtra = 1
): void {
    const h = size;
    const w = h * 0.75;
    const tiltScaleY = 0.35 + 0.65 * Math.abs(Math.cos(tilt));

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.scale(scaleX, tiltScaleY * scaleYExtra);
    ctx.drawImage(sprite, -w * 0.5, -h * 0.5, w, h);
    ctx.restore();
}

export default function CherryBlossom({
    particleCount = 80,
    windEnabled = true,
    isSlowMotion = false,
    isPaused = false,
    isExiting = false,
    onExitComplete,
    parallaxMode = 'drag',
    isSearchFocused = false,
    interactive = true,
}: CherryBlossomProps) {
    const maxPetals = particleCount;
    const farCanvasRef = useRef<HTMLCanvasElement>(null);
    const midCanvasRef = useRef<HTMLCanvasElement>(null);
    const nearCanvasRef = useRef<HTMLCanvasElement>(null);
    const farCtxRef = useRef<CanvasRenderingContext2D | null>(null);
    const midCtxRef = useRef<CanvasRenderingContext2D | null>(null);
    const nearCtxRef = useRef<CanvasRenderingContext2D | null>(null);
    const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });

    const prefersReducedMotion = usePrefersReducedMotion();
    const isInteractive = interactive && !prefersReducedMotion;

    const petalsRef = useRef<Petal[]>([]);
    const farBucketsRef = useRef<[Petal[], Petal[], Petal[]]>([[], [], []]);
    const midBucketsRef = useRef<[Petal[], Petal[], Petal[]]>([[], [], []]);
    const nearBucketsRef = useRef<[Petal[], Petal[], Petal[]]>([[], [], []]);
    const surfaceEngineRef = useRef<AtmosphereSurfaceEngine | null>(null);

    const animationFrameRef = useRef<number | null>(null);
    const lastTimeRef = useRef<number>(0);
    const elapsedSecRef = useRef<number>(0);
    const spawnAccumulatorRef = useRef<number>(0);

    const isSlowMotionRef = useRef(isSlowMotion);
    const currentMotionFactorRef = useRef(1);
    const isExitingRef = useRef(isExiting);
    const exitStartTimeRef = useRef<number | null>(null);
    const onExitCompleteRef = useRef(onExitComplete);
    const hasNotifiedExitRef = useRef(false);
    const mountTimeRef = useRef(0);
    const isSearchFocusedRef = useRef(isSearchFocused);
    const nearFocusAlphaRef = useRef(isSearchFocused ? 0.35 : 1);
    const isInteractiveRef = useRef(isInteractive);
    const stepParallax = useAtmosphereParallax(parallaxMode);

    isSlowMotionRef.current = isSlowMotion;
    isExitingRef.current = isExiting;
    onExitCompleteRef.current = onExitComplete;
    isSearchFocusedRef.current = isSearchFocused;
    isInteractiveRef.current = isInteractive;

    // 温和秒制阵风系统
    const windRef = useRef({
        magnitude: 0.6,
        maxSpeed: 4.5,
        duration: 5,
        start: -1,
        speed: (_t: number, _y: number): number => 0,
    });

    const updateWind = useCallback((height: number, elapsedSec: number) => {
        const wind = windRef.current;

        if (wind.start < 0 || elapsedSec > wind.start + wind.duration) {
            wind.magnitude = Math.random() * wind.maxSpeed;
            wind.duration = Math.max(3.0, wind.magnitude * 2.0 + (Math.random() - 0.5));
            wind.start = elapsedSec;

            const screenHeight = Math.max(1, height);
            const mag = wind.magnitude;
            const dur = wind.duration;

            wind.speed = (t: number, y: number) => {
                const a = (mag / 2) * (screenHeight - (2 * y) / 3) / screenHeight;
                return a * Math.sin((2 * Math.PI / dur) * t + (3 * Math.PI / 2)) + a;
            };
        }
    }, []);

    const createPetal = useCallback((canvasWidth: number): Petal => {
        const useMidLayer = isInteractiveRef.current;
        const r = Math.random();

        let layer: PetalLayer;
        let depth: number;
        let depthNorm: number;
        let size: number;
        let parallaxScale: number;
        let isBokeh: boolean;

        if (useMidLayer) {
            if (r < 0.50) {
                layer = 'far';
                depth = Math.random() * 0.48;
                depthNorm = depth / 0.48;
                size = 5.5 + depthNorm * 2.5;
                parallaxScale = -(4 + (1 - depthNorm) * 12);
                isBokeh = false;
            } else if (r < 0.80) {
                layer = 'mid';
                depth = 0.50 + Math.random() * 0.14;
                depthNorm = (depth - 0.50) / 0.14;
                size = 7.8 + depthNorm * 2.7;
                parallaxScale = 0; // 与 UI 处于同一焦平面
                isBokeh = false;
            } else {
                layer = 'near';
                depth = 0.66 + Math.random() * 0.34;
                depthNorm = (depth - 0.66) / 0.34;
                size = 10.5 + depthNorm * 7.0;
                parallaxScale = 6 + depthNorm * 16;
                isBokeh = depth > 0.84;
            }
        } else {
            const isFar = r < 0.68;
            layer = isFar ? 'far' : 'near';
            depth = isFar ? Math.random() * 0.55 : 0.62 + Math.random() * 0.38;
            depthNorm = isFar ? depth / 0.55 : (depth - 0.62) / 0.38;
            size = isFar ? 5.5 + depth * 5.0 : 10.0 + depthNorm * 7.5;
            parallaxScale = isFar ? -(4 + (1 - depthNorm) * 12) : 6 + depthNorm * 16;
            isBokeh = !isFar && depth > 0.84;
        }

        const speed = (20 + depth * 42) * (0.88 + Math.random() * 0.24);
        const windFactor = 0.35 + depth * 0.95;
        const swing = (10 + depth * 18) * (0.8 + Math.random() * 0.4);
        const swingSpeed = 0.8 + Math.random() * 0.7;
        const swingOffset = Math.random() * Math.PI * 2;

        const opacityScore = Math.min(1, Math.max(0, depthNorm * 0.7 + Math.random() * 0.3));
        const opacityBucket: OpacityBucket = opacityScore < 0.34 ? 0 : opacityScore < 0.68 ? 1 : 2;

        return {
            x: Math.random() * (canvasWidth + WRAP_MARGIN * 2) - WRAP_MARGIN,
            y: -20,
            depth,
            size,
            speed,
            windFactor,
            swing,
            swingSpeed,
            swingOffset,
            rotation: Math.random() * Math.PI * 2,
            rotationSpeed: (Math.random() - 0.5) * 1.4,
            tilt: Math.random() * Math.PI * 2,
            tiltSpeed: 1.2 + Math.random() * 1.4,
            opacityBucket,
            layer,
            colorIndex: Math.floor(Math.random() * PETAL_GRADIENTS.length),
            isBokeh,
            parallaxScale,
        };
    }, []);

    const drawBuckets = useCallback(
        (
            ctx: CanvasRenderingContext2D,
            buckets: [Petal[], Petal[], Petal[]],
            alphas: readonly [number, number, number],
            sprites: PetalSpriteSet,
            px: number,
            py: number,
            alphaScale = 1
        ) => {
            for (let b = 0; b < 3; b++) {
                const list = buckets[b];
                if (list.length === 0) continue;
                ctx.globalAlpha = alphas[b] * alphaScale;
                for (let i = 0; i < list.length; i++) {
                    const petal = list[i];
                    const drawX =
                        petal.x + Math.sin(petal.swingOffset) * petal.swing + px * petal.parallaxScale;
                    const drawY = petal.y + py * petal.parallaxScale * 0.6;
                    const sprite = petal.isBokeh
                        ? sprites.bokeh[petal.colorIndex]
                        : sprites.sharp[petal.colorIndex];
                    drawTransformedPetal(ctx, sprite, drawX, drawY, petal.size, petal.rotation, petal.tilt);
                }
            }
        },
        []
    );

    const animate = useCallback(
        (currentTime: number) => {
            const farCtx = farCtxRef.current;
            const midCtx = midCtxRef.current;
            const nearCtx = nearCtxRef.current;
            if (!farCtx || !nearCtx) return;

            const dt = Math.min(Math.max((currentTime - lastTimeRef.current) / 1000, 0), 0.05);
            lastTimeRef.current = currentTime;
            elapsedSecRef.current += dt;

            const elapsedSec = elapsedSecRef.current;
            const { width, height } = sizeRef.current;
            if (width <= 0 || height <= 0) {
                animationFrameRef.current = requestAnimationFrame(animate);
                return;
            }

            if (windEnabled) {
                updateWind(height, elapsedSec);
            }
            const wind = windRef.current;

            farCtx.globalAlpha = 1;
            farCtx.clearRect(0, 0, width + 2, height + 2);
            if (isInteractiveRef.current && midCtx) {
                midCtx.globalAlpha = 1;
                midCtx.clearRect(0, 0, width + 2, height + 2);
            }
            nearCtx.globalAlpha = 1;
            nearCtx.clearRect(0, 0, width + 2, height + 2);

            const targetFactor = isSlowMotionRef.current ? SLOW_MOTION_FACTOR : 1;
            const motionAlpha = 1 - Math.exp(-MOTION_DAMPING * dt);
            currentMotionFactorRef.current += (targetFactor - currentMotionFactorRef.current) * motionAlpha;
            const motionFactor = currentMotionFactorRef.current;

            const targetNearAlpha = isSearchFocusedRef.current ? 0.35 : 1;
            const focusAlpha = 1 - Math.exp(-FOCUS_DAMPING * dt);
            nearFocusAlphaRef.current += (targetNearAlpha - nearFocusAlphaRef.current) * focusAlpha;

            const { x: px, y: py } = stepParallax(dt);

            if (isExitingRef.current) {
                if (exitStartTimeRef.current === null) {
                    exitStartTimeRef.current = currentTime;
                }
            } else {
                exitStartTimeRef.current = null;
            }

            // 稳态生成率：按屏幕高度与平均滞留时间匹配回收节奏
            const petals = petalsRef.current;
            if (isExitingRef.current || petals.length >= maxPetals) {
                spawnAccumulatorRef.current = 0;
            } else {
                const avgDwellSec = Math.max(7, (height + WRAP_MARGIN + 20) * 0.0275);
                const steadySpawnRate = maxPetals / avgDwellSec;
                const enterProgress = Math.min(
                    1,
                    Math.max(0, (currentTime - mountTimeRef.current) / ENTER_DURATION)
                );
                const effectiveSpawnRate = steadySpawnRate * (0.25 + 0.75 * enterProgress);

                spawnAccumulatorRef.current = Math.min(
                    2,
                    spawnAccumulatorRef.current + effectiveSpawnRate * motionFactor * dt
                );
                while (spawnAccumulatorRef.current >= 1 && petals.length < maxPetals) {
                    petals.push(createPetal(width));
                    spawnAccumulatorRef.current -= 1;
                }
            }

            const farBuckets = farBucketsRef.current;
            const midBuckets = midBucketsRef.current;
            const nearBuckets = nearBucketsRef.current;
            farBuckets[0].length = 0;
            farBuckets[1].length = 0;
            farBuckets[2].length = 0;
            midBuckets[0].length = 0;
            midBuckets[1].length = 0;
            midBuckets[2].length = 0;
            nearBuckets[0].length = 0;
            nearBuckets[1].length = 0;
            nearBuckets[2].length = 0;

            const speedBoost = isExitingRef.current ? EXIT_SPEED_MULTIPLIER : 1;
            const windTime = elapsedSec - wind.start;
            const surfaceEngine = isInteractiveRef.current ? surfaceEngineRef.current : null;
            const searchFocused = isSearchFocusedRef.current;
            let writeIdx = 0;

            for (let i = 0; i < petals.length; i++) {
                const petal = petals[i];
                const prevY = petal.y;
                const windBase = windEnabled ? wind.speed(windTime, petal.y) * 14 : 0;

                petal.x -= windBase * petal.windFactor * motionFactor * dt;
                petal.y += petal.speed * motionFactor * speedBoost * dt;
                petal.swingOffset += petal.swingSpeed * motionFactor * dt;
                petal.rotation += petal.rotationSpeed * motionFactor * dt;
                petal.tilt += petal.tiltSpeed * motionFactor * dt;

                if (petal.x < -WRAP_MARGIN) petal.x = width + WRAP_MARGIN;
                else if (petal.x > width + WRAP_MARGIN) petal.x = -WRAP_MARGIN;

                if (petal.layer === 'mid' && surfaceEngine && !isExitingRef.current) {
                    const landX = petal.x + Math.sin(petal.swingOffset) * petal.swing;
                    if (
                        surfaceEngine.tryLandFlake(landX, prevY, petal.y, petal.size * 0.48, searchFocused, null, {
                            visualSize: petal.size,
                            colorIndex: petal.colorIndex,
                            rotation: petal.rotation,
                            tilt: petal.tilt,
                        })
                    ) {
                        continue;
                    }
                }

                if (petal.y < height + WRAP_MARGIN) {
                    petals[writeIdx++] = petal;
                    if (petal.layer === 'far') {
                        farBuckets[petal.opacityBucket].push(petal);
                    } else if (petal.layer === 'mid') {
                        midBuckets[petal.opacityBucket].push(petal);
                    } else {
                        nearBuckets[petal.opacityBucket].push(petal);
                    }
                }
            }
            petals.length = writeIdx;

            if (surfaceEngine) {
                const avgWindX = windEnabled ? -wind.speed(windTime, height * 0.4) * 14 * 0.7 : 0;
                surfaceEngine.update({
                    dt,
                    motionFactor,
                    speedBoost,
                    windSpeedX: avgWindX,
                    viewportWidth: width,
                    viewportHeight: height,
                    isExiting: isExitingRef.current,
                    isSearchFocused: searchFocused,
                });
            }

            const exitElapsed = exitStartTimeRef.current !== null ? currentTime - exitStartTimeRef.current : 0;
            const surfacesCleared = !surfaceEngine || !surfaceEngine.hasActiveContent() || exitElapsed >= EXIT_MAX_HOLD_MS;
            if (isExitingRef.current && petals.length === 0 && surfacesCleared && !hasNotifiedExitRef.current) {
                hasNotifiedExitRef.current = true;
                onExitCompleteRef.current?.();
            }

            const sprites = getPetalSprites();
            if (sprites) {
                const surfaceCallbacks: SurfaceRenderCallbacks | null = surfaceEngine
                    ? {
                        drawSettled: (ctx, x, y, f, settleProgress, meltScale) => {
                            const sprite = sprites.sharp[f.colorIndex % sprites.sharp.length];
                            const size = f.visualSize * meltScale;
                            const scaleX = 1 + settleProgress * 0.06;
                            const scaleYExtra = 1 - settleProgress * (1 - f.squashY);
                            ctx.globalAlpha = f.alpha * meltScale;
                            drawTransformedPetal(ctx, sprite, x, y, size, f.rotation, f.tilt, scaleX, scaleYExtra);
                        },
                        drawShed: (ctx, p, alpha) => {
                            const sprite = sprites.sharp[p.colorIndex % sprites.sharp.length];
                            ctx.globalAlpha = alpha;
                            drawTransformedPetal(ctx, sprite, p.x, p.y, p.visualSize, p.rotation, p.tilt);
                        },
                    }
                    : null;

                drawBuckets(farCtx, farBuckets, FAR_ALPHAS, sprites, px, py);

                if (isInteractiveRef.current && midCtx) {
                    drawBuckets(midCtx, midBuckets, MID_ALPHAS, sprites, 0, 0);
                    midCtx.globalAlpha = 1;
                    if (surfaceEngine && surfaceCallbacks) {
                        surfaceEngine.renderCardLayer(midCtx, surfaceCallbacks);
                    }
                }

                if (surfaceEngine && surfaceCallbacks) {
                    nearCtx.globalAlpha = 1;
                    surfaceEngine.renderSearchLayer(nearCtx, surfaceCallbacks);
                }
                drawBuckets(nearCtx, nearBuckets, NEAR_ALPHAS, sprites, px, py, nearFocusAlphaRef.current);
            }

            animationFrameRef.current = requestAnimationFrame(animate);
        },
        [createPetal, drawBuckets, maxPetals, stepParallax, updateWind, windEnabled]
    );

    const resizeCanvas = useCallback(() => {
        const farCanvas = farCanvasRef.current;
        const midCanvas = midCanvasRef.current;
        const nearCanvas = nearCanvasRef.current;
        if (!farCanvas || !nearCanvas) return;

        const width = window.innerWidth;
        const height = window.innerHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        sizeRef.current = { width, height, dpr };

        const applyCanvasSize = (canvas: HTMLCanvasElement): CanvasRenderingContext2D | null => {
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
            canvas.style.width = `${width}px`;
            canvas.style.height = `${height}px`;
            const ctx = canvas.getContext('2d');
            ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
            return ctx;
        };

        farCtxRef.current = applyCanvasSize(farCanvas);
        midCtxRef.current = midCanvas ? applyCanvasSize(midCanvas) : null;
        nearCtxRef.current = applyCanvasSize(nearCanvas);
    }, []);

    useEffect(() => {
        if (!isInteractive) {
            surfaceEngineRef.current?.detach();
            midCtxRef.current = null;
            const midBuckets = midBucketsRef.current;
            midBuckets[0].length = 0;
            midBuckets[1].length = 0;
            midBuckets[2].length = 0;
            return;
        }

        if (!surfaceEngineRef.current) {
            surfaceEngineRef.current = new AtmosphereSurfaceEngine(PETAL_SURFACE_CONFIG);
        }
        const engine = surfaceEngineRef.current;
        engine.attach();
        resizeCanvas();

        return () => {
            engine.detach();
        };
    }, [isInteractive, resizeCanvas]);

    useEffect(() => {
        resizeCanvas();
        mountTimeRef.current = performance.now();
        spawnAccumulatorRef.current = 0;
        window.addEventListener('resize', resizeCanvas);

        const farBuckets = farBucketsRef.current;
        const midBuckets = midBucketsRef.current;
        const nearBuckets = nearBucketsRef.current;

        return () => {
            window.removeEventListener('resize', resizeCanvas);
            petalsRef.current = [];
            farBuckets[0].length = 0;
            farBuckets[1].length = 0;
            farBuckets[2].length = 0;
            midBuckets[0].length = 0;
            midBuckets[1].length = 0;
            midBuckets[2].length = 0;
            nearBuckets[0].length = 0;
            nearBuckets[1].length = 0;
            nearBuckets[2].length = 0;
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
                surfaceEngineRef.current?.resetTemporalState();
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
            {isInteractive && (
                <canvas
                    ref={midCanvasRef}
                    className="fixed inset-0 pointer-events-none z-[5] transition-opacity duration-300"
                    style={{
                        background: 'transparent',
                        opacity: isPaused ? 0 : 1,
                    }}
                />
            )}
            <canvas
                ref={nearCanvasRef}
                className="fixed inset-0 pointer-events-none z-[25] transition-opacity duration-300"
                style={{
                    background: 'transparent',
                    opacity: isPaused ? 0 : 1,
                }}
            />
        </>
    );
}
