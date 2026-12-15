/**
 * 雪花效果组件
 * 使用三层 Canvas 实现视觉深度与 UI 物理交互：
 * - 远景层（小雪花，z-0）：位于背景之上、搜索框与卡片下方
 * - 中景交互层（清晰锐利，z-[5]）：与 UI 同焦平面，落在卡片/搜索框顶边堆积并响应物理交互
 * - 近景层（大雪花/散景，z-[25]）：位于搜索框之上、下拉建议与弹窗之下（同时承接搜索框顶边积雪）
 */
import { useEffect, useRef, useCallback } from 'react';
import {
    useAtmosphereParallax,
    usePrefersReducedMotion,
    AtmosphereParallaxMode,
} from './useAtmosphereParallax';
import {
    AtmosphereSurfaceEngine,
    SNOW_SURFACE_CONFIG,
    SurfaceRenderCallbacks,
} from './atmosphereSurfacePhysics';

export type { AtmosphereParallaxMode as SnowParallaxMode } from './useAtmosphereParallax';

type SnowLayer = 'far' | 'mid' | 'near';
type SpriteKind = 'far' | 'mid' | 'near' | 'bokeh';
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

interface SnowEffectProps {
    particleCount?: number;
    windEnabled?: boolean; // 风力开关
    isSlowMotion?: boolean; // 慢放效果
    isPaused?: boolean; // 弹窗覆盖或切后台时暂停绘制
    isExiting?: boolean; // 退场状态：停止生成新粒子，加速飘出
    onExitComplete?: () => void;
    parallaxMode?: AtmosphereParallaxMode; // 鼠标随动模式：关闭 / 仅左键拖动 / 始终随动
    isSearchFocused?: boolean; // 搜索框聚焦时淡化近景大雪花
    interactive?: boolean; // 是否启用中景积雪与 UI 物理交互（桌面端默认开启）
}

interface SnowSprites {
    far: HTMLCanvasElement;
    mid: HTMLCanvasElement;
    near: HTMLCanvasElement;
    bokeh: HTMLCanvasElement;
}

// 性能与物理配置
const SLOW_MOTION_FACTOR = 0.1; // 慢放时速度降为原来的 10%
const MOTION_DAMPING = 4.5; // 慢放状态指数阻尼系数（1/s）
const FOCUS_DAMPING = 8.0; // 搜索聚焦淡化近景雪花阻尼系数（1/s）
const EXIT_SPEED_MULTIPLIER = 2.2; // 退场时下落速度倍率
const EXIT_MAX_HOLD_MS = 2500; // 退场最长等待积雪消融时间（ms）
const ENTER_DURATION = 1200; // 入场时长（ms）
const WRAP_MARGIN = 32; // 左右边界回绕与底部回收边距（CSS px）

const FAR_ALPHAS: readonly [number, number, number] = [0.31, 0.45, 0.59];
const MID_ALPHAS: readonly [number, number, number] = [0.56, 0.74, 0.90];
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
        mid: createRadialSprite(40, [
            [0, 'rgba(255, 255, 255, 1)'],
            [0.52, 'rgba(255, 255, 255, 0.92)'],
            [0.78, 'rgba(242, 249, 255, 0.42)'],
            [1, 'rgba(242, 249, 255, 0)'],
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
    interactive = true,
}: SnowEffectProps) {
    const maxSnowflakes = particleCount;
    const farCanvasRef = useRef<HTMLCanvasElement>(null);
    const midCanvasRef = useRef<HTMLCanvasElement>(null);
    const nearCanvasRef = useRef<HTMLCanvasElement>(null);
    const farCtxRef = useRef<CanvasRenderingContext2D | null>(null);
    const midCtxRef = useRef<CanvasRenderingContext2D | null>(null);
    const nearCtxRef = useRef<CanvasRenderingContext2D | null>(null);
    const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });

    const prefersReducedMotion = usePrefersReducedMotion();
    const isInteractive = interactive && !prefersReducedMotion;

    const snowflakesRef = useRef<Snowflake[]>([]);
    const farBucketsRef = useRef<[Snowflake[], Snowflake[], Snowflake[]]>([[], [], []]);
    const midBucketsRef = useRef<[Snowflake[], Snowflake[], Snowflake[]]>([[], [], []]);
    const nearBucketsRef = useRef<[Snowflake[], Snowflake[], Snowflake[]]>([[], [], []]);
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
        const useMidLayer = isInteractiveRef.current;
        const r = Math.random();

        let layer: SnowLayer;
        let depth: number;
        let radius: number;
        let depthNorm: number;
        let spriteKind: SpriteKind;
        let spriteScale: number;
        let parallaxScale: number;

        if (useMidLayer) {
            if (r < 0.52) {
                layer = 'far';
                depth = Math.random() * 0.48;
                depthNorm = depth / 0.48;
                radius = 1.45 + depthNorm * 1.1;
                spriteKind = 'far';
                spriteScale = 1.45;
                parallaxScale = -(4 + (1 - depthNorm) * 12);
            } else if (r < 0.80) {
                layer = 'mid';
                depth = 0.50 + Math.random() * 0.14;
                depthNorm = (depth - 0.50) / 0.14;
                radius = 2.0 + depthNorm * 1.0;
                spriteKind = 'mid';
                spriteScale = 1.38;
                parallaxScale = 0; // 与 UI 处于同一焦平面，保持精准碰撞对齐
            } else {
                layer = 'near';
                depth = 0.66 + Math.random() * 0.34;
                depthNorm = (depth - 0.66) / 0.34;
                radius = 3.1 + depthNorm * 2.7;
                spriteKind = depth > 0.82 ? 'bokeh' : 'near';
                spriteScale = spriteKind === 'bokeh' ? 1.9 : 1.5;
                parallaxScale = 6 + depthNorm * 16;
            }
        } else {
            const isFar = r < 0.7;
            layer = isFar ? 'far' : 'near';
            depth = isFar ? Math.random() * 0.55 : 0.62 + Math.random() * 0.38;
            depthNorm = isFar ? depth / 0.55 : (depth - 0.62) / 0.38;
            radius = isFar ? 1.45 + depth * 2.0 : 3.0 + depthNorm * 2.8;
            spriteKind = isFar ? 'far' : depth > 0.82 ? 'bokeh' : 'near';
            spriteScale = spriteKind === 'far' ? 1.45 : spriteKind === 'bokeh' ? 1.9 : 1.5;
            parallaxScale = isFar ? -(4 + (1 - depthNorm) * 12) : 6 + depthNorm * 16;
        }

        const speed = (22 + depth * 56) * (0.88 + Math.random() * 0.24);
        const windFactor = 0.35 + depth * 0.95;
        const swing = (4 + depth * 10) * (0.8 + Math.random() * 0.4);
        const swingSpeed = 0.6 + Math.random() * 0.7;
        const swingOffset = Math.random() * Math.PI * 2;

        const opacityScore = Math.min(1, Math.max(0, depthNorm * 0.7 + Math.random() * 0.3));
        const opacityBucket: OpacityBucket = opacityScore < 0.34 ? 0 : opacityScore < 0.68 ? 1 : 2;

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

        // 重置 globalAlpha 后清空画布（额外 +2px 避免小数 DPR 残留边缘像素）
        farCtx.globalAlpha = 1;
        farCtx.clearRect(0, 0, width + 2, height + 2);
        if (isInteractiveRef.current && midCtx) {
            midCtx.globalAlpha = 1;
            midCtx.clearRect(0, 0, width + 2, height + 2);
        }
        nearCtx.globalAlpha = 1;
        nearCtx.clearRect(0, 0, width + 2, height + 2);

        // 平滑过渡运动系数、搜索聚焦淡化系数与鼠标视差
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

        // 入场与粒子补充：按屏幕高度与平均滞留时间计算稳态生成速率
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

        // 原地双指针更新位置并分桶（零临时数组分配）
        const speedBoost = isExitingRef.current ? EXIT_SPEED_MULTIPLIER : 1;
        const windTime = elapsedSec - wind.start;
        const surfaceEngine = isInteractiveRef.current ? surfaceEngineRef.current : null;
        const searchFocused = isSearchFocusedRef.current;
        let writeIdx = 0;

        for (let i = 0; i < flakes.length; i++) {
            const flake = flakes[i];
            const prevY = flake.y;
            const windBase = windEnabled ? wind.speed(windTime, flake.y) * 15 : 0;

            flake.x -= windBase * flake.windFactor * motionFactor * dt;
            flake.y += flake.speed * motionFactor * speedBoost * dt;
            flake.swingOffset += flake.swingSpeed * motionFactor * dt;

            if (flake.x < -WRAP_MARGIN) flake.x = width + WRAP_MARGIN;
            else if (flake.x > width + WRAP_MARGIN) flake.x = -WRAP_MARGIN;

            if (flake.layer === 'mid' && surfaceEngine && !isExitingRef.current) {
                const landX = flake.x + Math.sin(flake.swingOffset) * flake.swing;
                if (surfaceEngine.tryLandFlake(landX, prevY, flake.y, flake.radius, searchFocused)) {
                    continue;
                }
            }

            if (flake.y < height + WRAP_MARGIN) {
                flakes[writeIdx++] = flake;
                if (flake.layer === 'far') {
                    farBuckets[flake.opacityBucket].push(flake);
                } else if (flake.layer === 'mid') {
                    midBuckets[flake.opacityBucket].push(flake);
                } else {
                    nearBuckets[flake.opacityBucket].push(flake);
                }
            }
        }
        flakes.length = writeIdx;

        // 更新积雪与碎雪物理状态
        if (surfaceEngine) {
            const avgWindX = windEnabled ? -wind.speed(windTime, height * 0.4) * 15 * 0.7 : 0;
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

        // 退场完成检测：粒子与积雪清空（或达到最长消融上限）后通知一次
        const exitElapsed = exitStartTimeRef.current !== null ? currentTime - exitStartTimeRef.current : 0;
        const surfacesCleared = !surfaceEngine || !surfaceEngine.hasActiveContent() || exitElapsed >= EXIT_MAX_HOLD_MS;
        if (isExitingRef.current && flakes.length === 0 && surfacesCleared && !hasNotifiedExitRef.current) {
            hasNotifiedExitRef.current = true;
            onExitCompleteRef.current?.();
        }

        // 按景深层与 3 档透明度分桶批量绘制预渲染柔和雪花精灵
        const sprites = getSnowSprites();
        if (sprites) {
            // 1. 远景层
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
            }

            const surfaceCallbacks: SurfaceRenderCallbacks | null = surfaceEngine
                ? {
                    drawSettled: (ctx, x, y, f, settleProgress, meltScale) => {
                        const scaleX = 1 + settleProgress * 0.12;
                        const scaleY = 1 - settleProgress * (1 - f.squashY);
                        const baseSize = f.radius * 2 * 1.38 * meltScale;
                        const drawW = baseSize * scaleX;
                        const drawH = baseSize * scaleY;
                        ctx.globalAlpha = f.alpha * meltScale;
                        ctx.drawImage(sprites.mid, x - drawW * 0.5, y - drawH * 0.5, drawW, drawH);
                    },
                    drawShed: (ctx, p, alpha) => {
                        ctx.globalAlpha = alpha;
                        const size = p.radius * 2 * 1.38;
                        const half = size * 0.5;
                        ctx.drawImage(sprites.mid, p.x - half, p.y - half, size, size);
                    },
                }
                : null;

            // 2. 中景交互层：中景飘雪 + 卡片积雪 + 卡片层碎雪
            if (isInteractiveRef.current && midCtx) {
                for (let b = 0; b < 3; b++) {
                    const mb = midBuckets[b];
                    if (mb.length > 0) {
                        midCtx.globalAlpha = MID_ALPHAS[b];
                        for (let i = 0; i < mb.length; i++) {
                            const flake = mb[i];
                            const drawX = flake.x + Math.sin(flake.swingOffset) * flake.swing;
                            const drawY = flake.y;
                            const size = flake.radius * 2 * flake.spriteScale;
                            const half = size * 0.5;
                            midCtx.drawImage(sprites[flake.spriteKind], drawX - half, drawY - half, size, size);
                        }
                    }
                }
                midCtx.globalAlpha = 1;
                if (surfaceEngine && surfaceCallbacks) {
                    surfaceEngine.renderCardLayer(midCtx, surfaceCallbacks);
                }
            }

            // 3. 近景层：先以满透明度绘制搜索框顶边积雪，再叠画受聚焦淡化的近景大雪花
            if (surfaceEngine && surfaceCallbacks) {
                nearCtx.globalAlpha = 1;
                surfaceEngine.renderSearchLayer(nearCtx, surfaceCallbacks);
            }

            const nearFade = nearFocusAlphaRef.current;
            for (let b = 0; b < 3; b++) {
                const nb = nearBuckets[b];
                if (nb.length > 0) {
                    nearCtx.globalAlpha = NEAR_ALPHAS[b] * nearFade;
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
    }, [createSnowflake, maxSnowflakes, stepParallax, updateWind, windEnabled]);

    // 调整 Canvas 大小（高分屏 DPR 适配 + Context 缓存）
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

    // 生命周期与物理表面引擎挂载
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
            surfaceEngineRef.current = new AtmosphereSurfaceEngine(SNOW_SURFACE_CONFIG);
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
            snowflakesRef.current = [];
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
            {/* 远景层 - 小雪花，在背景之上、卡片与搜索框下方 */}
            <canvas
                ref={farCanvasRef}
                className="fixed inset-0 pointer-events-none z-0"
                style={{ background: 'transparent' }}
            />
            {/* 中景交互层 - 锐利中景雪花、卡片顶边积雪与卡片碎雪（位于搜索聚焦模糊遮罩 z-10 之下） */}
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
            {/* 近景层 - 搜索框顶边积雪与大雪花/散景，在搜索框之上、下拉建议与顶部控件之下 */}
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
