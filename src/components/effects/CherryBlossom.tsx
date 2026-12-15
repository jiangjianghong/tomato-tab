/**
 * 樱花花瓣效果组件
 * 使用双层 DPR Canvas 实现视觉深度与稳态飘落：
 * - 远景层（小花瓣，z-0）：位于背景之上、搜索框与卡片下方
 * - 近景层（大花瓣/散景，z-[25]）：位于搜索框之上、顶部控件与弹窗之下
 */
import { useEffect, useRef, useCallback } from 'react';
import { useAtmosphereParallax, AtmosphereParallaxMode } from './useAtmosphereParallax';

type PetalLayer = 'far' | 'near';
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
}

interface PetalSpriteSet {
    sharp: HTMLCanvasElement[];
    bokeh: HTMLCanvasElement[];
}

const SLOW_MOTION_FACTOR = 0.1;
const MOTION_DAMPING = 4.5;
const EXIT_SPEED_MULTIPLIER = 2.2;
const ENTER_DURATION = 1200;
const WRAP_MARGIN = 36;

const FAR_ALPHAS: readonly [number, number, number] = [0.34, 0.48, 0.62];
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
            // 先用柔焦滤镜（不支持时静默忽略），同时留出柔和透明度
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

export default function CherryBlossom({
    particleCount = 80,
    windEnabled = true,
    isSlowMotion = false,
    isPaused = false,
    isExiting = false,
    onExitComplete,
    parallaxMode = 'drag',
    isSearchFocused = false,
}: CherryBlossomProps) {
    const maxPetals = particleCount;
    const farCanvasRef = useRef<HTMLCanvasElement>(null);
    const nearCanvasRef = useRef<HTMLCanvasElement>(null);
    const farCtxRef = useRef<CanvasRenderingContext2D | null>(null);
    const nearCtxRef = useRef<CanvasRenderingContext2D | null>(null);
    const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });

    const petalsRef = useRef<Petal[]>([]);
    const farBucketsRef = useRef<[Petal[], Petal[], Petal[]]>([[], [], []]);
    const nearBucketsRef = useRef<[Petal[], Petal[], Petal[]]>([[], [], []]);

    const animationFrameRef = useRef<number | null>(null);
    const lastTimeRef = useRef<number>(0);
    const elapsedSecRef = useRef<number>(0);
    const spawnAccumulatorRef = useRef<number>(0);

    const isSlowMotionRef = useRef(isSlowMotion);
    const currentMotionFactorRef = useRef(1);
    const isExitingRef = useRef(isExiting);
    const onExitCompleteRef = useRef(onExitComplete);
    const hasNotifiedExitRef = useRef(false);
    const mountTimeRef = useRef(0);
    const stepParallax = useAtmosphereParallax(parallaxMode);

    isSlowMotionRef.current = isSlowMotion;
    isExitingRef.current = isExiting;
    onExitCompleteRef.current = onExitComplete;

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
        const isFar = Math.random() < 0.68;
        const layer: PetalLayer = isFar ? 'far' : 'near';
        const depth = isFar
            ? Math.random() * 0.55
            : 0.62 + Math.random() * 0.38;

        const size = isFar
            ? 5.5 + depth * 5.0
            : 10.0 + ((depth - 0.62) / 0.38) * 7.5;

        const speed = (20 + depth * 42) * (0.88 + Math.random() * 0.24);
        const windFactor = 0.35 + depth * 0.95;
        const swing = (10 + depth * 18) * (0.8 + Math.random() * 0.4);
        const swingSpeed = 0.8 + Math.random() * 0.7;
        const swingOffset = Math.random() * Math.PI * 2;

        const depthNorm = isFar ? depth / 0.55 : (depth - 0.62) / 0.38;
        const opacityScore = Math.min(1, Math.max(0, depthNorm * 0.7 + Math.random() * 0.3));
        const opacityBucket: OpacityBucket = opacityScore < 0.34 ? 0 : opacityScore < 0.68 ? 1 : 2;

        const parallaxScale = isFar
            ? -(4 + (1 - depth / 0.55) * 12)
            : 6 + ((depth - 0.62) / 0.38) * 16;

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
            isBokeh: !isFar && depth > 0.84,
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
            py: number
        ) => {
            for (let b = 0; b < 3; b++) {
                const list = buckets[b];
                if (list.length === 0) continue;
                ctx.globalAlpha = alphas[b];
                for (let i = 0; i < list.length; i++) {
                    const petal = list[i];
                    const drawX =
                        petal.x + Math.sin(petal.swingOffset) * petal.swing + px * petal.parallaxScale;
                    const drawY = petal.y + py * petal.parallaxScale * 0.6;
                    const h = petal.size;
                    const w = h * 0.75;
                    const scaleY = 0.35 + 0.65 * Math.abs(Math.cos(petal.tilt));
                    const sprite = petal.isBokeh
                        ? sprites.bokeh[petal.colorIndex]
                        : sprites.sharp[petal.colorIndex];

                    ctx.save();
                    ctx.translate(drawX, drawY);
                    ctx.rotate(petal.rotation);
                    ctx.scale(1, scaleY);
                    ctx.drawImage(sprite, -w * 0.5, -h * 0.5, w, h);
                    ctx.restore();
                }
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
            nearCtx.globalAlpha = 1;
            nearCtx.clearRect(0, 0, width + 2, height + 2);

            const targetFactor = isSlowMotionRef.current ? SLOW_MOTION_FACTOR : 1;
            const motionAlpha = 1 - Math.exp(-MOTION_DAMPING * dt);
            currentMotionFactorRef.current += (targetFactor - currentMotionFactorRef.current) * motionAlpha;
            const motionFactor = currentMotionFactorRef.current;

            const { x: px, y: py } = stepParallax(dt);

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
            const nearBuckets = nearBucketsRef.current;
            farBuckets[0].length = 0;
            farBuckets[1].length = 0;
            farBuckets[2].length = 0;
            nearBuckets[0].length = 0;
            nearBuckets[1].length = 0;
            nearBuckets[2].length = 0;

            const speedBoost = isExitingRef.current ? EXIT_SPEED_MULTIPLIER : 1;
            const windTime = elapsedSec - wind.start;
            let writeIdx = 0;

            for (let i = 0; i < petals.length; i++) {
                const petal = petals[i];
                const windBase = windEnabled ? wind.speed(windTime, petal.y) * 14 : 0;

                petal.x -= windBase * petal.windFactor * motionFactor * dt;
                petal.y += petal.speed * motionFactor * speedBoost * dt;
                petal.swingOffset += petal.swingSpeed * motionFactor * dt;
                petal.rotation += petal.rotationSpeed * motionFactor * dt;
                petal.tilt += petal.tiltSpeed * motionFactor * dt;

                if (petal.x < -WRAP_MARGIN) petal.x = width + WRAP_MARGIN;
                else if (petal.x > width + WRAP_MARGIN) petal.x = -WRAP_MARGIN;

                if (petal.y < height + WRAP_MARGIN) {
                    petals[writeIdx++] = petal;
                    if (petal.layer === 'far') {
                        farBuckets[petal.opacityBucket].push(petal);
                    } else {
                        nearBuckets[petal.opacityBucket].push(petal);
                    }
                }
            }
            petals.length = writeIdx;

            if (isExitingRef.current && petals.length === 0 && !hasNotifiedExitRef.current) {
                hasNotifiedExitRef.current = true;
                onExitCompleteRef.current?.();
            }

            const sprites = getPetalSprites();
            if (sprites) {
                drawBuckets(farCtx, farBuckets, FAR_ALPHAS, sprites, px, py);
                drawBuckets(nearCtx, nearBuckets, NEAR_ALPHAS, sprites, px, py);
            }

            animationFrameRef.current = requestAnimationFrame(animate);
        },
        [createPetal, drawBuckets, maxPetals, stepParallax, updateWind, windEnabled]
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
        mountTimeRef.current = performance.now();
        spawnAccumulatorRef.current = 0;
        window.addEventListener('resize', resizeCanvas);

        const farBuckets = farBucketsRef.current;
        const nearBuckets = nearBucketsRef.current;

        return () => {
            window.removeEventListener('resize', resizeCanvas);
            petalsRef.current = [];
            farBuckets[0].length = 0;
            farBuckets[1].length = 0;
            farBuckets[2].length = 0;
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
