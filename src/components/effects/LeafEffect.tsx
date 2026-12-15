/**
 * 落叶效果组件
 * 使用双层 DPR Canvas + 离屏正反面精灵实现 3D 翻转立体效果与稳态飘落：
 * - 远景层（小落叶，z-0）：位于背景之上、搜索框与卡片下方
 * - 近景层（大落叶，z-[25]）：位于搜索框之上、顶部控件与弹窗之下
 */
import { useEffect, useRef, useCallback } from 'react';
import { useAtmosphereParallax, AtmosphereParallaxMode } from './useAtmosphereParallax';

type LeafLayer = 'far' | 'near';
type OpacityBucket = 0 | 1 | 2;

interface Leaf {
    x: number;
    y: number;
    depth: number;
    size: number;
    speed: number;
    windFactor: number;
    xDrift: number;
    swing: number;
    swingSpeed: number;
    swingOffset: number;
    rotX: number;
    rotY: number;
    rotZ: number;
    rotXSpeed: number;
    rotYSpeed: number;
    rotZSpeed: number;
    opacityBucket: OpacityBucket;
    layer: LeafLayer;
    colorIndex: number;
    parallaxScale: number;
}

interface LeafEffectProps {
    particleCount?: number;
    windEnabled?: boolean;
    isSlowMotion?: boolean;
    isPaused?: boolean;
    isExiting?: boolean;
    onExitComplete?: () => void;
    parallaxMode?: AtmosphereParallaxMode;
    isSearchFocused?: boolean;
}

interface LeafSpritePair {
    front: HTMLCanvasElement;
    back: HTMLCanvasElement;
}

const SLOW_MOTION_FACTOR = 0.1;
const MOTION_DAMPING = 4.5;
const EXIT_SPEED_MULTIPLIER = 2.2;
const ENTER_DURATION = 1200;
const WRAP_MARGIN = 40;

const FAR_ALPHAS: readonly [number, number, number] = [0.36, 0.48, 0.60];
const NEAR_ALPHAS: readonly [number, number, number] = [0.68, 0.80, 0.92];

// 6 种秋叶配色（延续原 SVG 尖叶色系）
const LEAF_PALETTES: ReadonlyArray<readonly [string, string]> = [
    ['#E57C23', '#C45A1F'], // 橙色
    ['#E74C3C', '#C0392B'], // 红色
    ['#F1C40F', '#D4AC0D'], // 金黄色
    ['#D35400', '#A04000'], // 深橙色
    ['#DC7633', '#BA4A00'], // 棕橙色
    ['#F39C12', '#D68910'], // 橙黄色
];

let cachedLeafSprites: LeafSpritePair[] | null = null;

function createLeafCanvas(fill: string, stroke: string, isBack: boolean): HTMLCanvasElement {
    const w = 48;
    const h = 80;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const cx = w * 0.5;
        const tipY = h * 0.05;
        const baseY = h * 0.94;
        const bellyY = h * 0.62;

        ctx.beginPath();
        ctx.moveTo(cx, tipY);
        ctx.quadraticCurveTo(w * 0.94, h * 0.36, w * 0.74, bellyY);
        ctx.quadraticCurveTo(w * 0.60, h * 0.86, cx, baseY);
        ctx.quadraticCurveTo(w * 0.40, h * 0.86, w * 0.26, bellyY);
        ctx.quadraticCurveTo(w * 0.06, h * 0.36, cx, tipY);
        ctx.closePath();

        ctx.fillStyle = fill;
        ctx.fill();

        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // 中央叶脉
        ctx.beginPath();
        ctx.moveTo(cx, h * 0.16);
        ctx.lineTo(cx, h * 0.90);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.3;
        ctx.stroke();

        // 背面翻面叠加轻微背光暗调
        if (isBack) {
            ctx.globalCompositeOperation = 'source-atop';
            ctx.fillStyle = 'rgba(28, 12, 4, 0.16)';
            ctx.fillRect(0, 0, w, h);
            ctx.globalCompositeOperation = 'source-over';
        }
    }
    return canvas;
}

function getLeafSprites(): LeafSpritePair[] | null {
    if (typeof document === 'undefined') return null;
    if (cachedLeafSprites) return cachedLeafSprites;

    cachedLeafSprites = LEAF_PALETTES.map(([fill, stroke]) => ({
        front: createLeafCanvas(fill, stroke, false),
        back: createLeafCanvas(fill, stroke, true),
    }));
    return cachedLeafSprites;
}

export default function LeafEffect({
    particleCount = 100,
    windEnabled = true,
    isSlowMotion = false,
    isPaused = false,
    isExiting = false,
    onExitComplete,
    parallaxMode = 'drag',
    isSearchFocused = false,
}: LeafEffectProps) {
    const maxLeaves = Math.max(particleCount, 10);
    const farCanvasRef = useRef<HTMLCanvasElement>(null);
    const nearCanvasRef = useRef<HTMLCanvasElement>(null);
    const farCtxRef = useRef<CanvasRenderingContext2D | null>(null);
    const nearCtxRef = useRef<CanvasRenderingContext2D | null>(null);
    const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });

    const leavesRef = useRef<Leaf[]>([]);
    const farBucketsRef = useRef<[Leaf[], Leaf[], Leaf[]]>([[], [], []]);
    const nearBucketsRef = useRef<[Leaf[], Leaf[], Leaf[]]>([[], [], []]);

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

    // 秋风秒制阵风系统
    const windRef = useRef({
        magnitude: 1.2,
        maxSpeed: 8,
        duration: 4.5,
        start: -1,
        speed: (_t: number, _y: number): number => 0,
    });

    const updateWind = useCallback((height: number, elapsedSec: number) => {
        const wind = windRef.current;

        if (wind.start < 0 || elapsedSec > wind.start + wind.duration) {
            wind.magnitude = Math.random() * wind.maxSpeed;
            wind.duration = Math.max(2.5, wind.magnitude * 1.4 + (Math.random() - 0.5));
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

    const createLeaf = useCallback((canvasWidth: number): Leaf => {
        const isFar = Math.random() < 0.66;
        const layer: LeafLayer = isFar ? 'far' : 'near';
        const depth = isFar
            ? Math.random() * 0.55
            : 0.62 + Math.random() * 0.38;

        const size = isFar
            ? 7.5 + depth * 6.5
            : 13.5 + ((depth - 0.62) / 0.38) * 9.5;

        const speed = (32 + depth * 56) * (0.88 + Math.random() * 0.24);
        const windFactor = 0.38 + depth * 0.92;
        const xDrift = (Math.random() * 32 - 16) * (0.6 + depth * 0.4);
        const swing = (6 + depth * 12) * (0.8 + Math.random() * 0.4);
        const swingSpeed = 0.7 + Math.random() * 0.7;
        const swingOffset = Math.random() * Math.PI * 2;

        const depthNorm = isFar ? depth / 0.55 : (depth - 0.62) / 0.38;
        const opacityScore = Math.min(1, Math.max(0, depthNorm * 0.7 + Math.random() * 0.3));
        const opacityBucket: OpacityBucket = opacityScore < 0.34 ? 0 : opacityScore < 0.68 ? 1 : 2;

        const parallaxScale = isFar
            ? -(4 + (1 - depth / 0.55) * 12)
            : 6 + ((depth - 0.62) / 0.38) * 16;

        return {
            x: Math.random() * (canvasWidth + WRAP_MARGIN * 2) - WRAP_MARGIN,
            y: -24,
            depth,
            size,
            speed,
            windFactor,
            xDrift,
            swing,
            swingSpeed,
            swingOffset,
            rotX: Math.random() * Math.PI * 2,
            rotY: Math.random() * Math.PI * 2,
            rotZ: Math.random() * Math.PI * 2,
            rotXSpeed: (Math.random() > 0.5 ? 1 : -1) * (1.4 + Math.random() * 2.2),
            rotYSpeed: (Math.random() > 0.5 ? 1 : -1) * (1.2 + Math.random() * 2.0),
            rotZSpeed: (Math.random() - 0.5) * 1.4,
            opacityBucket,
            layer,
            colorIndex: Math.floor(Math.random() * LEAF_PALETTES.length),
            parallaxScale,
        };
    }, []);

    const drawBuckets = useCallback(
        (
            ctx: CanvasRenderingContext2D,
            buckets: [Leaf[], Leaf[], Leaf[]],
            alphas: readonly [number, number, number],
            sprites: LeafSpritePair[],
            px: number,
            py: number
        ) => {
            for (let b = 0; b < 3; b++) {
                const list = buckets[b];
                if (list.length === 0) continue;
                ctx.globalAlpha = alphas[b];
                for (let i = 0; i < list.length; i++) {
                    const leaf = list[i];
                    const drawX =
                        leaf.x + Math.sin(leaf.swingOffset) * leaf.swing + px * leaf.parallaxScale;
                    const drawY = leaf.y + py * leaf.parallaxScale * 0.6;
                    const h = leaf.size;
                    const w = h * 0.62;

                    const cosX = Math.cos(leaf.rotX);
                    const cosY = Math.cos(leaf.rotY);
                    const sx = (cosY >= 0 ? 1 : -1) * Math.max(0.18, Math.abs(cosY));
                    const sy = (cosX >= 0 ? 1 : -1) * Math.max(0.18, Math.abs(cosX));
                    const pair = sprites[leaf.colorIndex];
                    const sprite = cosX * cosY < 0 ? pair.back : pair.front;

                    ctx.save();
                    ctx.translate(drawX, drawY);
                    ctx.rotate(leaf.rotZ);
                    ctx.scale(sx, sy);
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
            const leaves = leavesRef.current;
            if (isExitingRef.current || leaves.length >= maxLeaves) {
                spawnAccumulatorRef.current = 0;
            } else {
                const avgDwellSec = Math.max(5, (height + WRAP_MARGIN + 24) * 0.0183);
                const steadySpawnRate = maxLeaves / avgDwellSec;
                const enterProgress = Math.min(
                    1,
                    Math.max(0, (currentTime - mountTimeRef.current) / ENTER_DURATION)
                );
                const effectiveSpawnRate = steadySpawnRate * (0.25 + 0.75 * enterProgress);

                spawnAccumulatorRef.current = Math.min(
                    2,
                    spawnAccumulatorRef.current + effectiveSpawnRate * motionFactor * dt
                );
                while (spawnAccumulatorRef.current >= 1 && leaves.length < maxLeaves) {
                    leaves.push(createLeaf(width));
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

            for (let i = 0; i < leaves.length; i++) {
                const leaf = leaves[i];
                const windBase = windEnabled ? wind.speed(windTime, leaf.y) * 16 : 0;

                leaf.x -= (windBase * leaf.windFactor + leaf.xDrift) * motionFactor * dt;
                leaf.y += leaf.speed * motionFactor * speedBoost * dt;
                leaf.swingOffset += leaf.swingSpeed * motionFactor * dt;
                leaf.rotX += leaf.rotXSpeed * motionFactor * dt;
                leaf.rotY += leaf.rotYSpeed * motionFactor * dt;
                leaf.rotZ += leaf.rotZSpeed * motionFactor * dt;

                if (leaf.x < -WRAP_MARGIN) leaf.x = width + WRAP_MARGIN;
                else if (leaf.x > width + WRAP_MARGIN) leaf.x = -WRAP_MARGIN;

                if (leaf.y < height + WRAP_MARGIN) {
                    leaves[writeIdx++] = leaf;
                    if (leaf.layer === 'far') {
                        farBuckets[leaf.opacityBucket].push(leaf);
                    } else {
                        nearBuckets[leaf.opacityBucket].push(leaf);
                    }
                }
            }
            leaves.length = writeIdx;

            if (isExitingRef.current && leaves.length === 0 && !hasNotifiedExitRef.current) {
                hasNotifiedExitRef.current = true;
                onExitCompleteRef.current?.();
            }

            const sprites = getLeafSprites();
            if (sprites) {
                drawBuckets(farCtx, farBuckets, FAR_ALPHAS, sprites, px, py);
                drawBuckets(nearCtx, nearBuckets, NEAR_ALPHAS, sprites, px, py);
            }

            animationFrameRef.current = requestAnimationFrame(animate);
        },
        [createLeaf, drawBuckets, maxLeaves, stepParallax, updateWind, windEnabled]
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
            leavesRef.current = [];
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
