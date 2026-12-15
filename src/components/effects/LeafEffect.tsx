/**
 * 落叶效果组件
 * 使用三层 DPR Canvas + 离屏正反面精灵实现 3D 翻转立体效果、稳态飘落与 UI 物理交互：
 * - 远景层（小落叶，z-0）：位于背景之上、搜索框与卡片下方
 * - 中景交互层（清晰落叶，z-[5]）：与 UI 同焦平面，落在卡片/搜索框顶边停驻并响应物理交互
 * - 近景层（大落叶，z-[25]）：位于搜索框之上、下拉建议与顶部控件之下（同时承接搜索框顶边落叶）
 */
import { useEffect, useRef, useCallback } from 'react';
import {
    useAtmosphereParallax,
    usePrefersReducedMotion,
    AtmosphereParallaxMode,
} from './useAtmosphereParallax';
import {
    AtmosphereSurfaceEngine,
    LEAF_SURFACE_CONFIG,
    SurfaceRenderCallbacks,
} from './atmosphereSurfacePhysics';

type LeafLayer = 'far' | 'mid' | 'near';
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
    interactive?: boolean;
}

const LEAF_FRAME_COUNT = 48;
const LEAF_FRAME_W = 64;
const LEAF_FRAME_H = 84;

type LeafSpriteFrames = HTMLCanvasElement[];

const SLOW_MOTION_FACTOR = 0.1;
const MOTION_DAMPING = 4.5;
const FOCUS_DAMPING = 8.0;
const EXIT_SPEED_MULTIPLIER = 2.2;
const EXIT_MAX_HOLD_MS = 2500;
const ENTER_DURATION = 1200;
const WRAP_MARGIN = 40;

const FAR_ALPHAS: readonly [number, number, number] = [0.36, 0.48, 0.60];
const MID_ALPHAS: readonly [number, number, number] = [0.64, 0.78, 0.92];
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

let cachedLeafSprites: LeafSpriteFrames[] | null = null;

function hexToRgb(hex: string): [number, number, number] {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function clampByte(n: number): number {
    return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

interface Vec3 {
    x: number;
    y: number;
    z: number;
}

interface ProjectedPoint extends Vec3 {
    px: number;
    py: number;
}

interface LeafQuad {
    pts: [ProjectedPoint, ProjectedPoint, ProjectedPoint, ProjectedPoint];
    avgZ: number;
    color: string;
}

function leafHalfWidth(u: number): number {
    const c = u < 0 ? 0 : u > 1 ? 1 : u;
    return Math.sin(Math.pow(c, 0.72) * Math.PI) * (0.85 + 0.15 * Math.sin(c * Math.PI)) * 18;
}

function leafSurfacePoint(u: number, v: number): Vec3 {
    const c = u < 0 ? 0 : u > 1 ? 1 : u;
    const hw = leafHalfWidth(c);
    const hwNorm = hw / 18;
    const xSpine = Math.sin(c * Math.PI) * 1.4;
    const x = xSpine + v * hw;
    const y = (0.5 - c) * 56;
    const zArch = Math.sin(c * Math.PI) * 5.8 - Math.pow(c, 3) * 3.2;
    const zCup = Math.abs(v) * hwNorm * 4.2 + v * v * hwNorm * 2.0;
    return { x, y, z: zArch + zCup - 4.0 };
}

function projectLeafPoint(pt: Vec3, cosT: number, sinT: number): ProjectedPoint {
    const pitch = 0.24;
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    const x1 = pt.x * cosT + pt.z * sinT;
    const y1 = pt.y;
    const z1 = -pt.x * sinT + pt.z * cosT;

    const x2 = x1;
    const y2 = y1 * cosP - z1 * sinP;
    const z2 = y1 * sinP + z1 * cosP;

    const fov = 140;
    const scale = fov / (fov - z2);
    return {
        x: x2,
        y: y2,
        z: z2,
        px: LEAF_FRAME_W * 0.5 + x2 * scale,
        py: LEAF_FRAME_H * 0.5 + y2 * scale,
    };
}

function createCurvedLeafFrame(fillHex: string, strokeHex: string, theta: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = LEAF_FRAME_W;
    canvas.height = LEAF_FRAME_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;

    const [baseR, baseG, baseB] = hexToRgb(fillHex);
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    // 归一化左上方主光源
    const lx = -0.45;
    const ly = -0.55;
    const lz = 0.70;
    const lLen = Math.hypot(lx, ly, lz);
    const nLx = lx / lLen;
    const nLy = ly / lLen;
    const nLz = lz / lLen;

    const uSteps = 10;
    const vBounds: readonly [number, number] = [-1, 0];
    const vPairs: ReadonlyArray<readonly [number, number]> = [
        vBounds,
        [0, 1],
    ];

    const quads: LeafQuad[] = [];
    for (let ui = 0; ui < uSteps; ui++) {
        const u0 = ui / uSteps;
        const u1 = (ui + 1) / uSteps;
        for (let vi = 0; vi < vPairs.length; vi++) {
            const [v0, v1] = vPairs[vi];
            const p00 = projectLeafPoint(leafSurfacePoint(u0, v0), cosT, sinT);
            const p10 = projectLeafPoint(leafSurfacePoint(u1, v0), cosT, sinT);
            const p11 = projectLeafPoint(leafSurfacePoint(u1, v1), cosT, sinT);
            const p01 = projectLeafPoint(leafSurfacePoint(u0, v1), cosT, sinT);

            const ux = p10.x - p00.x;
            const uy = p10.y - p00.y;
            const uz = p10.z - p00.z;
            const vx = p01.x - p00.x;
            const vy = p01.y - p00.y;
            const vz = p01.z - p00.z;

            let nx = uy * vz - uz * vy;
            let ny = uz * vx - ux * vz;
            let nz = ux * vy - uy * vx;
            const nLen = Math.hypot(nx, ny, nz) || 1;
            nx /= nLen;
            ny /= nLen;
            nz /= nLen;

            const isBackFace = nz < 0;
            if (isBackFace) {
                nx = -nx;
                ny = -ny;
                nz = -nz;
            }

            const ndotl = Math.max(0, nx * nLx + ny * nLy + nz * nLz);
            const shade = isBackFace ? 0.62 + 0.24 * ndotl : 0.78 + 0.36 * ndotl;
            const r = clampByte(baseR * shade);
            const g = clampByte(baseG * shade);
            const b = clampByte(baseB * shade);

            quads.push({
                pts: [p00, p10, p11, p01],
                avgZ: (p00.z + p10.z + p11.z + p01.z) * 0.25,
                color: `rgb(${r},${g},${b})`,
            });
        }
    }

    // 画家算法：由远及近绘制曲面片，并辅以 0.6px 同色微描边消除接缝
    quads.sort((a, b) => a.avgZ - b.avgZ);
    ctx.lineJoin = 'round';
    for (let i = 0; i < quads.length; i++) {
        const q = quads[i];
        const [a, b, c, d] = q.pts;
        ctx.beginPath();
        ctx.moveTo(a.px, a.py);
        ctx.lineTo(b.px, b.py);
        ctx.lineTo(c.px, c.py);
        ctx.lineTo(d.px, d.py);
        ctx.closePath();
        ctx.fillStyle = q.color;
        ctx.fill();
        ctx.strokeStyle = q.color;
        ctx.lineWidth = 0.6;
        ctx.stroke();
    }

    // 投影绘制 3D 叶柄与叶脉
    ctx.save();
    ctx.strokeStyle = strokeHex;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.78;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const stemStart = projectLeafPoint({ x: -0.4, y: 0.64 * 56, z: -4.2 }, cosT, sinT);
    const stemMid = projectLeafPoint({ x: -0.1, y: 0.57 * 56, z: -4.1 }, cosT, sinT);
    const stemEnd = projectLeafPoint(leafSurfacePoint(0.02, 0), cosT, sinT);
    ctx.moveTo(stemStart.px, stemStart.py);
    ctx.quadraticCurveTo(stemMid.px, stemMid.py, stemEnd.px, stemEnd.py);
    ctx.stroke();

    // 中央主脉
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    for (let s = 0; s <= 8; s++) {
        const u = 0.04 + (s / 8) * 0.90;
        const p = projectLeafPoint(leafSurfacePoint(u, 0), cosT, sinT);
        if (s === 0) ctx.moveTo(p.px, p.py);
        else ctx.lineTo(p.px, p.py);
    }
    ctx.stroke();

    // 4 对斜向侧脉
    ctx.globalAlpha = 0.40;
    ctx.lineWidth = 0.75;
    const veinUs = [0.20, 0.38, 0.56, 0.74];
    for (let i = 0; i < veinUs.length; i++) {
        const uBase = veinUs[i];
        const root = projectLeafPoint(leafSurfacePoint(uBase, 0), cosT, sinT);
        const leftTip = projectLeafPoint(leafSurfacePoint(uBase + 0.12, -0.72), cosT, sinT);
        const rightTip = projectLeafPoint(leafSurfacePoint(uBase + 0.12, 0.72), cosT, sinT);
        ctx.beginPath();
        ctx.moveTo(root.px, root.py);
        ctx.lineTo(leftTip.px, leftTip.py);
        ctx.moveTo(root.px, root.py);
        ctx.lineTo(rightTip.px, rightTip.py);
        ctx.stroke();
    }
    ctx.restore();

    return canvas;
}

function getLeafSprites(): LeafSpriteFrames[] | null {
    if (typeof document === 'undefined') return null;
    if (cachedLeafSprites) return cachedLeafSprites;

    cachedLeafSprites = LEAF_PALETTES.map(([fill, stroke]) => {
        const frames: HTMLCanvasElement[] = [];
        for (let i = 0; i < LEAF_FRAME_COUNT; i++) {
            const theta = (i / LEAF_FRAME_COUNT) * Math.PI * 2;
            frames.push(createCurvedLeafFrame(fill, stroke, theta));
        }
        return frames;
    });
    return cachedLeafSprites;
}

function drawTransformedLeaf(
    ctx: CanvasRenderingContext2D,
    frames: LeafSpriteFrames,
    x: number,
    y: number,
    size: number,
    rotZ: number,
    rotX: number,
    rotY: number,
    scaleExtraX = 1,
    scaleExtraY = 1
): void {
    const h = size * 1.12;
    const w = h * (LEAF_FRAME_W / LEAF_FRAME_H);
    const frameIndex = ((Math.round((rotY / (Math.PI * 2)) * LEAF_FRAME_COUNT) % LEAF_FRAME_COUNT) + LEAF_FRAME_COUNT) % LEAF_FRAME_COUNT;
    const sprite = frames[frameIndex];
    const pitchScaleY = 0.74 + 0.26 * Math.abs(Math.cos(rotX));

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotZ);
    ctx.scale(scaleExtraX, pitchScaleY * scaleExtraY);
    ctx.drawImage(sprite, -w * 0.5, -h * 0.5, w, h);
    ctx.restore();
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
    interactive = true,
}: LeafEffectProps) {
    const maxLeaves = Math.max(particleCount, 10);
    const farCanvasRef = useRef<HTMLCanvasElement>(null);
    const midCanvasRef = useRef<HTMLCanvasElement>(null);
    const nearCanvasRef = useRef<HTMLCanvasElement>(null);
    const farCtxRef = useRef<CanvasRenderingContext2D | null>(null);
    const midCtxRef = useRef<CanvasRenderingContext2D | null>(null);
    const nearCtxRef = useRef<CanvasRenderingContext2D | null>(null);
    const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });

    const prefersReducedMotion = usePrefersReducedMotion();
    const isInteractive = interactive && !prefersReducedMotion;

    const leavesRef = useRef<Leaf[]>([]);
    const farBucketsRef = useRef<[Leaf[], Leaf[], Leaf[]]>([[], [], []]);
    const midBucketsRef = useRef<[Leaf[], Leaf[], Leaf[]]>([[], [], []]);
    const nearBucketsRef = useRef<[Leaf[], Leaf[], Leaf[]]>([[], [], []]);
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
        const useMidLayer = isInteractiveRef.current;
        const r = Math.random();

        let layer: LeafLayer;
        let depth: number;
        let depthNorm: number;
        let size: number;
        let parallaxScale: number;

        if (useMidLayer) {
            if (r < 0.50) {
                layer = 'far';
                depth = Math.random() * 0.48;
                depthNorm = depth / 0.48;
                size = 9.0 + depthNorm * 4.2;
                parallaxScale = -(4 + (1 - depthNorm) * 12);
            } else if (r < 0.80) {
                layer = 'mid';
                depth = 0.50 + Math.random() * 0.14;
                depthNorm = (depth - 0.50) / 0.14;
                size = 13.2 + depthNorm * 4.2;
                parallaxScale = 0; // 与 UI 处于同一焦平面
            } else {
                layer = 'near';
                depth = 0.66 + Math.random() * 0.34;
                depthNorm = (depth - 0.66) / 0.34;
                size = 17.5 + depthNorm * 10.0;
                parallaxScale = 6 + depthNorm * 16;
            }
        } else {
            const isFar = r < 0.66;
            layer = isFar ? 'far' : 'near';
            depth = isFar ? Math.random() * 0.55 : 0.62 + Math.random() * 0.38;
            depthNorm = isFar ? depth / 0.55 : (depth - 0.62) / 0.38;
            size = isFar ? 9.0 + depth * 7.8 : 16.2 + depthNorm * 11.3;
            parallaxScale = isFar ? -(4 + (1 - depthNorm) * 12) : 6 + depthNorm * 16;
        }

        const speed = (32 + depth * 56) * (0.88 + Math.random() * 0.24);
        const windFactor = 0.38 + depth * 0.92;
        const xDrift = (Math.random() * 32 - 16) * (0.6 + depth * 0.4);
        const swing = (6 + depth * 12) * (0.8 + Math.random() * 0.4);
        const swingSpeed = 0.7 + Math.random() * 0.7;
        const swingOffset = Math.random() * Math.PI * 2;

        const opacityScore = Math.min(1, Math.max(0, depthNorm * 0.7 + Math.random() * 0.3));
        const opacityBucket: OpacityBucket = opacityScore < 0.34 ? 0 : opacityScore < 0.68 ? 1 : 2;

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
            rotXSpeed: (Math.random() > 0.5 ? 1 : -1) * (0.9 + Math.random() * 1.3),
            rotYSpeed: (Math.random() > 0.5 ? 1 : -1) * (1.0 + Math.random() * 1.5),
            rotZSpeed: (Math.random() - 0.5) * 1.1,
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
            sprites: LeafSpriteFrames[],
            px: number,
            py: number,
            alphaScale = 1
        ) => {
            for (let b = 0; b < 3; b++) {
                const list = buckets[b];
                if (list.length === 0) continue;
                ctx.globalAlpha = alphas[b] * alphaScale;
                for (let i = 0; i < list.length; i++) {
                    const leaf = list[i];
                    const drawX =
                        leaf.x + Math.sin(leaf.swingOffset) * leaf.swing + px * leaf.parallaxScale;
                    const drawY = leaf.y + py * leaf.parallaxScale * 0.6;
                    drawTransformedLeaf(
                        ctx,
                        sprites[leaf.colorIndex],
                        drawX,
                        drawY,
                        leaf.size,
                        leaf.rotZ,
                        leaf.rotX,
                        leaf.rotY
                    );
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

            for (let i = 0; i < leaves.length; i++) {
                const leaf = leaves[i];
                const prevY = leaf.y;
                const windBase = windEnabled ? wind.speed(windTime, leaf.y) * 16 : 0;

                leaf.x -= (windBase * leaf.windFactor + leaf.xDrift) * motionFactor * dt;
                leaf.y += leaf.speed * motionFactor * speedBoost * dt;
                leaf.swingOffset += leaf.swingSpeed * motionFactor * dt;
                leaf.rotX += leaf.rotXSpeed * motionFactor * dt;
                leaf.rotY += leaf.rotYSpeed * motionFactor * dt;
                leaf.rotZ += leaf.rotZSpeed * motionFactor * dt;

                if (leaf.x < -WRAP_MARGIN) leaf.x = width + WRAP_MARGIN;
                else if (leaf.x > width + WRAP_MARGIN) leaf.x = -WRAP_MARGIN;

                if (leaf.layer === 'mid' && surfaceEngine && !isExitingRef.current) {
                    const landX = leaf.x + Math.sin(leaf.swingOffset) * leaf.swing;
                    if (
                        surfaceEngine.tryLandFlake(landX, prevY, leaf.y, leaf.size * 0.46, searchFocused, null, {
                            visualSize: leaf.size,
                            colorIndex: leaf.colorIndex,
                            rotation: leaf.rotZ,
                            rotX: leaf.rotX,
                            rotY: leaf.rotY,
                        })
                    ) {
                        continue;
                    }
                }

                if (leaf.y < height + WRAP_MARGIN) {
                    leaves[writeIdx++] = leaf;
                    if (leaf.layer === 'far') {
                        farBuckets[leaf.opacityBucket].push(leaf);
                    } else if (leaf.layer === 'mid') {
                        midBuckets[leaf.opacityBucket].push(leaf);
                    } else {
                        nearBuckets[leaf.opacityBucket].push(leaf);
                    }
                }
            }
            leaves.length = writeIdx;

            if (surfaceEngine) {
                const avgWindX = windEnabled ? -wind.speed(windTime, height * 0.4) * 16 * 0.7 : 0;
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
            if (isExitingRef.current && leaves.length === 0 && surfacesCleared && !hasNotifiedExitRef.current) {
                hasNotifiedExitRef.current = true;
                onExitCompleteRef.current?.();
            }

            const sprites = getLeafSprites();
            if (sprites) {
                const surfaceCallbacks: SurfaceRenderCallbacks | null = surfaceEngine
                    ? {
                        drawSettled: (ctx, x, y, f, settleProgress, meltScale) => {
                            const pair = sprites[f.colorIndex % sprites.length];
                            const size = f.visualSize * meltScale;
                            const scaleX = 1 + settleProgress * 0.05;
                            const scaleY = 1 - settleProgress * (1 - f.squashY);
                            ctx.globalAlpha = f.alpha * meltScale;
                            drawTransformedLeaf(ctx, pair, x, y, size, f.rotation, f.rotX, f.rotY, scaleX, scaleY);
                        },
                        drawShed: (ctx, p, alpha) => {
                            const pair = sprites[p.colorIndex % sprites.length];
                            ctx.globalAlpha = alpha;
                            drawTransformedLeaf(ctx, pair, p.x, p.y, p.visualSize, p.rotation, p.rotX, p.rotY);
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
        [createLeaf, drawBuckets, maxLeaves, stepParallax, updateWind, windEnabled]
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
            surfaceEngineRef.current = new AtmosphereSurfaceEngine(LEAF_SURFACE_CONFIG);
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
            leavesRef.current = [];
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
