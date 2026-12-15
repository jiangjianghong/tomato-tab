/**
 * 雪花效果组件
 * 使用双层 Canvas 实现视觉深度效果：
 * - 远景层（小雪花，z-0）：位于背景之上、搜索框与卡片下方
 * - 近景层（大雪花/散景，z-[25]）：位于搜索框之上、顶部控件与弹窗之下
 */
import { useEffect, useRef, useCallback } from 'react';

type SnowLayer = 'far' | 'near';
type SpriteKind = 'far' | 'near' | 'bokeh';
type OpacityBucket = 0 | 1 | 2;

interface Snowflake {
    x: number;
    y: number;
    depth: number;
    radius: number;
    speed: number;
    windFactor: number;
    swing: number;
    swingSpeed: number;
    swingOffset: number;
    opacityBucket: OpacityBucket;
    layer: SnowLayer;
    spriteKind: SpriteKind;
    spriteScale: number;
    parallaxScale: number;
}

export type SnowParallaxMode = 'off' | 'drag' | 'always';

interface SnowEffectProps {
    particleCount?: number;
    windEnabled?: boolean; // 风力开关
    isSlowMotion?: boolean; // 慢放效果
    isPaused?: boolean; // 弹窗覆盖或切后台时暂停绘制
    isExiting?: boolean; // 退场状态：停止生成新粒子，加速飘出
    onExitComplete?: () => void;
    parallaxMode?: SnowParallaxMode; // 鼠标随动模式：关闭 / 仅左键拖动 / 始终随动
    isSearchFocused?: boolean; // 搜索框聚焦时淡化近景层
}

interface SnowSprites {
    far: HTMLCanvasElement;
    near: HTMLCanvasElement;
    bokeh: HTMLCanvasElement;
}

// 性能与物理配置
const SLOW_MOTION_FACTOR = 0.1; // 慢放时速度降为原来的 10%
const MOTION_DAMPING = 4.5; // 慢放状态指数阻尼系数（1/s）
const PARALLAX_DAMPING = 6; // 视差偏移指数阻尼系数（1/s）
const EXIT_SPEED_MULTIPLIER = 2.2; // 退场时下落速度倍率
const ENTER_DURATION = 1200; // 入场时长（ms）
const WRAP_MARGIN = 32; // 左右边界回绕与底部回收边距（CSS px）

const FAR_ALPHAS: readonly [number, number, number] = [0.31, 0.45, 0.59];
const NEAR_ALPHAS: readonly [number, number, number] = [0.46, 0.66, 0.84];

let cachedSprites: SnowSprites | null = null;

function createRadialSprite(
    size: number,
    stops: ReadonlyArray<readonly [number, string]>
): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const half = size / 2;
        const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
        for (let i = 0; i < stops.length; i++) {
            grad.addColorStop(stops[i][0], stops[i][1]);
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);
    }
    return canvas;
}

function getSnowSprites(): SnowSprites | null {
    if (typeof document === 'undefined') return null;
    if (cachedSprites) return cachedSprites;

    cachedSprites = {
        far: createRadialSprite(32, [
            [0, 'rgba(255, 255, 255, 0.96)'],
            [0.42, 'rgba(255, 255, 255, 0.82)'],
            [0.72, 'rgba(255, 255, 255, 0.30)'],
            [1, 'rgba(255, 255, 255, 0)'],
        ]),
        near: createRadialSprite(64, [
            [0, 'rgba(255, 255, 255, 0.98)'],
            [0.38, 'rgba(255, 255, 255, 0.86)'],
            [0.70, 'rgba(240, 248, 255, 0.34)'],
            [1, 'rgba(240, 248, 255, 0)'],
        ]),
        bokeh: createRadialSprite(64, [
            [0, 'rgba(255, 255, 255, 0.82)'],
            [0.30, 'rgba(255, 255, 255, 0.62)'],
            [0.64, 'rgba(235, 246, 255, 0.25)'],
            [0.88, 'rgba(235, 246, 255, 0.06)'],
            [1, 'rgba(235, 246, 255, 0)'],
        ]),
    };
    return cachedSprites;
}

export default function SnowEffect({
    particleCount = 100,
    windEnabled = true,
    isSlowMotion = false,
    isPaused = false,
    isExiting = false,
    onExitComplete,
    parallaxMode = 'drag',
    isSearchFocused = false,
}: SnowEffectProps) {
    const maxSnowflakes = particleCount;
    const farCanvasRef = useRef<HTMLCanvasElement>(null);
    const nearCanvasRef = useRef<HTMLCanvasElement>(null);
    const farCtxRef = useRef<CanvasRenderingContext2D | null>(null);
    const nearCtxRef = useRef<CanvasRenderingContext2D | null>(null);
    const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });

    const snowflakesRef = useRef<Snowflake[]>([]);
    const farBucketsRef = useRef<[Snowflake[], Snowflake[], Snowflake[]]>([[], [], []]);
    const nearBucketsRef = useRef<[Snowflake[], Snowflake[], Snowflake[]]>([[], [], []]);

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

    const parallaxModeRef = useRef<SnowParallaxMode>(parallaxMode);
    const parallaxTargetRef = useRef({ x: 0, y: 0 });
    const parallaxCurrentRef = useRef({ x: 0, y: 0 });

    isSlowMotionRef.current = isSlowMotion;
    isExitingRef.current = isExiting;
    onExitCompleteRef.current = onExitComplete;
    parallaxModeRef.current = parallaxMode;

    // 风力系统（秒制）
    const windRef = useRef({
        magnitude: 0.8,
        maxSpeed: 6,
        duration: 4,
        start: -1,
        speed: (_t: number, _y: number): number => 0,
    });

    // 创建雪花（所有物理属性均与景深 depth 耦合）
    const createSnowflake = useCallback((canvasWidth: number): Snowflake => {
        const isFar = Math.random() < 0.7;
        const layer: SnowLayer = isFar ? 'far' : 'near';
        const depth = isFar
            ? Math.random() * 0.55
            : 0.62 + Math.random() * 0.38;

        const radius = isFar
            ? 1.45 + depth * 2.0
            : 3.0 + ((depth - 0.62) / 0.38) * 2.8;

        const speed = (22 + depth * 56) * (0.88 + Math.random() * 0.24);
        const windFactor = 0.35 + depth * 0.95;
        const swing = (4 + depth * 10) * (0.8 + Math.random() * 0.4);
        const swingSpeed = 0.6 + Math.random() * 0.7;
        const swingOffset = Math.random() * Math.PI * 2;

        const depthNorm = isFar ? depth / 0.55 : (depth - 0.62) / 0.38;
        const opacityScore = Math.min(1, Math.max(0, depthNorm * 0.7 + Math.random() * 0.3));
        const opacityBucket: OpacityBucket = opacityScore < 0.34 ? 0 : opacityScore < 0.68 ? 1 : 2;

        const spriteKind: SpriteKind = isFar ? 'far' : depth > 0.82 ? 'bokeh' : 'near';
        const spriteScale = spriteKind === 'far' ? 1.45 : spriteKind === 'bokeh' ? 1.9 : 1.5;
        const parallaxScale = isFar
            ? -(4 + (1 - depth / 0.55) * 12)
            : 6 + ((depth - 0.62) / 0.38) * 16;

        return {
            x: Math.random() * (canvasWidth + WRAP_MARGIN * 2) - WRAP_MARGIN,
            y: -16,
            depth,
            radius,
            speed,
            windFactor,
            swing,
            swingSpeed,
            swingOffset,
            opacityBucket,
            layer,
            spriteKind,
            spriteScale,
            parallaxScale,
        };
    }, []);

    // 更新风力（秒制）
    const updateWind = useCallback((height: number, elapsedSec: number) => {
        const wind = windRef.current;

        if (wind.start < 0 || elapsedSec > wind.start + wind.duration) {
            wind.magnitude = Math.random() * wind.maxSpeed;
            wind.duration = Math.max(2.2, wind.magnitude * 1.4 + (Math.random() - 0.5));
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

    // 动画循环（跟随刷新率，dt 归一化）
    const animate = useCallback((currentTime: number) => {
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

        // 重置 globalAlpha 后清空画布（额外 +2px 避免小数 DPR 残留边缘像素）
        farCtx.globalAlpha = 1;
        farCtx.clearRect(0, 0, width + 2, height + 2);
        nearCtx.globalAlpha = 1;
        nearCtx.clearRect(0, 0, width + 2, height + 2);

        // 平滑过渡运动系数与鼠标视差（均使用帧率无关指数阻尼）
        const targetFactor = isSlowMotionRef.current ? SLOW_MOTION_FACTOR : 1;
        const motionAlpha = 1 - Math.exp(-MOTION_DAMPING * dt);
        currentMotionFactorRef.current += (targetFactor - currentMotionFactorRef.current) * motionAlpha;
        const motionFactor = currentMotionFactorRef.current;

        const pTarget = parallaxModeRef.current === 'off' ? { x: 0, y: 0 } : parallaxTargetRef.current;
        const pCurrent = parallaxCurrentRef.current;
        const pAlpha = 1 - Math.exp(-PARALLAX_DAMPING * dt);
        pCurrent.x += (pTarget.x - pCurrent.x) * pAlpha;
        pCurrent.y += (pTarget.y - pCurrent.y) * pAlpha;

        const px = pCurrent.x;
        const py = pCurrent.y;

        // 入场与粒子补充：按屏幕高度与平均滞留时间计算稳态生成速率，避免首屏涌出后出现空档断层
        const flakes = snowflakesRef.current;
        if (isExitingRef.current || flakes.length >= maxSnowflakes) {
            spawnAccumulatorRef.current = 0;
        } else {
            const avgDwellSec = Math.max(6, (height + WRAP_MARGIN + 16) * 0.0232);
            const steadySpawnRate = maxSnowflakes / avgDwellSec;
            const enterProgress = Math.min(1, Math.max(0, (currentTime - mountTimeRef.current) / ENTER_DURATION));
            const effectiveSpawnRate = steadySpawnRate * (0.25 + 0.75 * enterProgress);

            spawnAccumulatorRef.current = Math.min(
                2,
                spawnAccumulatorRef.current + effectiveSpawnRate * motionFactor * dt
            );
            while (spawnAccumulatorRef.current >= 1 && flakes.length < maxSnowflakes) {
                flakes.push(createSnowflake(width));
                spawnAccumulatorRef.current -= 1;
            }
        }

        // 清空复用桶
        const farBuckets = farBucketsRef.current;
        const nearBuckets = nearBucketsRef.current;
        farBuckets[0].length = 0;
        farBuckets[1].length = 0;
        farBuckets[2].length = 0;
        nearBuckets[0].length = 0;
        nearBuckets[1].length = 0;
        nearBuckets[2].length = 0;

        // 原地双指针更新位置并分桶（零临时数组分配）
        const speedBoost = isExitingRef.current ? EXIT_SPEED_MULTIPLIER : 1;
        const windTime = elapsedSec - wind.start;
        let writeIdx = 0;

        for (let i = 0; i < flakes.length; i++) {
            const flake = flakes[i];
            const windBase = windEnabled ? wind.speed(windTime, flake.y) * 15 : 0;

            flake.x -= windBase * flake.windFactor * motionFactor * dt;
            flake.y += flake.speed * motionFactor * speedBoost * dt;
            flake.swingOffset += flake.swingSpeed * motionFactor * dt;

            if (flake.x < -WRAP_MARGIN) flake.x = width + WRAP_MARGIN;
            else if (flake.x > width + WRAP_MARGIN) flake.x = -WRAP_MARGIN;

            if (flake.y < height + WRAP_MARGIN) {
                flakes[writeIdx++] = flake;
                if (flake.layer === 'far') {
                    farBuckets[flake.opacityBucket].push(flake);
                } else {
                    nearBuckets[flake.opacityBucket].push(flake);
                }
            }
        }
        flakes.length = writeIdx;

        // 退场完成检测：粒子清空后通知一次
        if (isExitingRef.current && flakes.length === 0 && !hasNotifiedExitRef.current) {
            hasNotifiedExitRef.current = true;
            onExitCompleteRef.current?.();
        }

        // 按景深层与 3 档透明度分桶批量绘制预渲染柔和雪花精灵
        const sprites = getSnowSprites();
        if (sprites) {
            for (let b = 0; b < 3; b++) {
                const fb = farBuckets[b];
                if (fb.length > 0) {
                    farCtx.globalAlpha = FAR_ALPHAS[b];
                    for (let i = 0; i < fb.length; i++) {
                        const flake = fb[i];
                        const drawX = flake.x + Math.sin(flake.swingOffset) * flake.swing + px * flake.parallaxScale;
                        const drawY = flake.y + py * flake.parallaxScale * 0.6;
                        const size = flake.radius * 2 * flake.spriteScale;
                        const half = size * 0.5;
                        farCtx.drawImage(sprites[flake.spriteKind], drawX - half, drawY - half, size, size);
                    }
                }

                const nb = nearBuckets[b];
                if (nb.length > 0) {
                    nearCtx.globalAlpha = NEAR_ALPHAS[b];
                    for (let i = 0; i < nb.length; i++) {
                        const flake = nb[i];
                        const drawX = flake.x + Math.sin(flake.swingOffset) * flake.swing + px * flake.parallaxScale;
                        const drawY = flake.y + py * flake.parallaxScale * 0.6;
                        const size = flake.radius * 2 * flake.spriteScale;
                        const half = size * 0.5;
                        nearCtx.drawImage(sprites[flake.spriteKind], drawX - half, drawY - half, size, size);
                    }
                }
            }
        }

        animationFrameRef.current = requestAnimationFrame(animate);
    }, [createSnowflake, maxSnowflakes, updateWind, windEnabled]);

    // 调整 Canvas 大小（高分屏 DPR 适配 + Context 缓存）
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

    // 鼠标视差目标跟踪（复用现有动画循环插值，不额外开启 RAF）
    useEffect(() => {
        const prefersReducedMotion =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

        if (parallaxMode === 'off' || prefersReducedMotion) {
            parallaxTargetRef.current = { x: 0, y: 0 };
            return;
        }

        if (parallaxMode === 'always') {
            const handleMouseMove = (e: MouseEvent) => {
                const w = window.innerWidth || 1;
                const h = window.innerHeight || 1;
                parallaxTargetRef.current = {
                    x: (e.clientX / w - 0.5) * 2,
                    y: (e.clientY / h - 0.5) * 2,
                };
            };

            const handleMouseLeave = () => {
                parallaxTargetRef.current = { x: 0, y: 0 };
            };

            window.addEventListener('mousemove', handleMouseMove, { passive: true });
            document.addEventListener('mouseleave', handleMouseLeave);
            return () => {
                window.removeEventListener('mousemove', handleMouseMove);
                document.removeEventListener('mouseleave', handleMouseLeave);
                parallaxTargetRef.current = { x: 0, y: 0 };
            };
        }

        // 'drag' 模式：平时静止，仅按住鼠标左键拖动时相对按下起点产生随动
        let isLeftPressed = false;
        let originX = 0;
        let originY = 0;

        const resetDrag = () => {
            isLeftPressed = false;
            parallaxTargetRef.current = { x: 0, y: 0 };
        };

        const handleMouseDown = (e: MouseEvent) => {
            if (e.button !== 0) return;
            isLeftPressed = true;
            originX = e.clientX;
            originY = e.clientY;
            parallaxTargetRef.current = { x: 0, y: 0 };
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
            parallaxTargetRef.current = { x: nx, y: ny };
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

    useEffect(() => {
        resizeCanvas();
        mountTimeRef.current = performance.now();
        spawnAccumulatorRef.current = 0;
        window.addEventListener('resize', resizeCanvas);

        const farBuckets = farBucketsRef.current;
        const nearBuckets = nearBucketsRef.current;

        return () => {
            window.removeEventListener('resize', resizeCanvas);
            snowflakesRef.current = [];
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
            {/* 远景层 - 小雪花，在背景之上、卡片与搜索框下方 */}
            <canvas
                ref={farCanvasRef}
                className="fixed inset-0 pointer-events-none z-0"
                style={{ background: 'transparent' }}
            />
            {/* 近景层 - 大雪花与离焦散景，在搜索框之上、弹窗与顶部控件之下 */}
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
