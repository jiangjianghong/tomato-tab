/**
 * 中景积雪与 UI 物理交互引擎
 * - 使用离散软雪花颗粒（SettledFlake）在搜索框与卡片顶边自然落点、堆叠并融合成积雪簇
 * - 响应搜索框弹簧展开/收缩、打字微震、卡片 3D Tilt 倾斜滑落、按压抖落与拖拽甩空
 * - 不包含任何鼠标空气风场逻辑，所有扰动均来自真实 UI 交互
 */

const SLOT_SIZE = 4; // 仅用于计算最小跨度与圆角收窄基准
const MAX_SHED_PARTICLES = 260;
const MAX_CARD_SETTLED = 42;
const MAX_SEARCH_SETTLED = 110;
const SEARCH_MAX_HEIGHT = 7.5;
const CARD_MAX_HEIGHT = 5.0;
const MID_SPRITE_SCALE = 1.38; // 与 SnowEffect 中景空中雪花渲染尺寸严格一致
const SETTLE_DURATION = 0.14; // 落地微压扁缓冲时长（s）
const SUPPORT_GRAVITY = 65; // 下方雪花移走后的沉降速度（px/s）
const SHED_GRAVITY = 210; // 碎雪重力加速度（px/s²）
const SHED_TERMINAL_VY = 155; // 碎雪下落终端速度（px/s）

export interface SettledFlake {
    /** 卡片为相对 surface.left 的局部 X；搜索框为世界 X（水平滚动同步扣除 scrollDx） */
    offsetX: number;
    stackY: number;
    radius: number;
    settleT: number;
    squashY: number;
    alpha: number;
    grip: number;
    slideVx: number;
    age: number;
    maxAge: number;
}

export interface SnowSurface {
    id: string;
    kind: 'search' | 'card';
    el: HTMLElement;
    left: number;
    right: number;
    top: number;
    width: number;
    height: number;
    radius: number;
    spanLeft: number;
    spanRight: number;
    maxCount: number;
    maxHeight: number;
    settled: SettledFlake[];
    isHovered: boolean;
    isDragging: boolean;
    tiltEnabled: boolean;
    tiltX: number;
    tiltY: number;
    targetTiltX: number;
    targetTiltY: number;
    prevTiltX: number;
    prevTiltY: number;
    prevSpanLeft: number;
    prevSpanRight: number;
    prevTop: number;
    hasPrevSpan: boolean;
    hoverLeaveTimer: number | null;
}

export interface ShedParticle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    alpha: number;
    life: number;
    maxLife: number;
    gravity: number;
    excludeSurfaceId: string | null;
    settleDelay: number;
    renderOnNear: boolean;
}

export interface SurfaceUpdateParams {
    dt: number;
    motionFactor: number;
    speedBoost: number;
    windSpeedX: number;
    viewportWidth: number;
    viewportHeight: number;
    isExiting: boolean;
    isSearchFocused: boolean;
}

function clamp(v: number, min: number, max: number): number {
    return v < min ? min : v > max ? max : v;
}

function smoothstep(t: number): number {
    const c = clamp(t, 0, 1);
    return c * c * (3 - 2 * c);
}

/** 圆角肩部高度包络：两端柔和收尖至 0，中间平坦区为 1 */
function edgeFactor(u: number, shoulder: number): number {
    if (u <= 0 || u >= 1) return 0;
    if (u < shoulder) return smoothstep(u / shoulder);
    if (u > 1 - shoulder) return smoothstep((1 - u) / shoulder);
    return 1;
}

/** 计算圆角顶边在给定 X 处的精确贴合 Y 坐标 */
function getSurfaceTopAtX(surface: SnowSurface, x: number): number {
    const r = surface.radius;
    if (r <= 0.5) return surface.top;
    const leftCornerEnd = surface.left + r;
    const rightCornerStart = surface.right - r;
    if (x < leftCornerEnd) {
        const dx = leftCornerEnd - x;
        return surface.top + r - Math.sqrt(Math.max(0, r * r - dx * dx));
    }
    if (x > rightCornerStart) {
        const dx = x - rightCornerStart;
        return surface.top + r - Math.sqrt(Math.max(0, r * r - dx * dx));
    }
    return surface.top;
}

function readElementRadius(el: HTMLElement, width: number, height: number): number {
    const attr = el.getAttribute('data-snow-radius');
    let raw = attr !== null ? Number(attr) : NaN;
    if (!Number.isFinite(raw)) {
        const styleVal = parseFloat(window.getComputedStyle(el).borderTopLeftRadius || '12');
        raw = Number.isFinite(styleVal) ? styleVal : 12;
    }
    return clamp(raw, 0, Math.min(width * 0.45, height * 0.5));
}

function computeSpan(left: number, right: number, width: number, radius: number): { spanLeft: number; spanRight: number } {
    const inset = Math.min(radius * 0.18, width * 0.12);
    const spanLeft = left + inset;
    const spanRight = Math.max(spanLeft + SLOT_SIZE * 2, right - inset);
    return { spanLeft, spanRight };
}

function getFlakeWorldX(surface: SnowSurface, flake: SettledFlake): number {
    return surface.kind === 'search' ? flake.offsetX : surface.left + flake.offsetX;
}

export class SnowSurfaceEngine {
    private surfaces: SnowSurface[] = [];
    private surfaceMap = new Map<string, SnowSurface>();
    private shedParticles: ShedParticle[] = [];
    private attached = false;
    private hoveredCardId: string | null = null;
    private syncScheduled = false;
    private needsDeferredSync = false;
    private pendingScrollDx = 0;
    private pendingScrollDy = 0;
    private lastScrollX = 0;
    private lastScrollY = 0;
    private resizeObserver: ResizeObserver | null = null;
    private mutationObserver: MutationObserver | null = null;
    private settleTimerId: number | null = null;

    attach(): void {
        if (this.attached || typeof window === 'undefined') return;
        this.attached = true;
        this.lastScrollX = window.scrollX;
        this.lastScrollY = window.scrollY;

        document.addEventListener('pointerover', this.handlePointerOver, true);
        document.addEventListener('pointerout', this.handlePointerOut, true);
        document.addEventListener('pointermove', this.handlePointerMove, { passive: true, capture: true });
        document.addEventListener('mouseleave', this.handleDocumentMouseLeave);
        document.addEventListener('mousedown', this.handleMouseDown, true);
        document.addEventListener('dragstart', this.handleDragStart, true);
        document.addEventListener('dragend', this.handleDragEnd, true);
        document.addEventListener('keydown', this.handleKeyDown, true);
        window.addEventListener('scroll', this.handleScroll, { passive: true });
        window.addEventListener('resize', this.handleResize, { passive: true });
        window.addEventListener('blur', this.handleWindowBlur);

        if (typeof ResizeObserver !== 'undefined') {
            this.resizeObserver = new ResizeObserver(() => {
                this.scheduleSync();
            });
            this.resizeObserver.observe(document.body);
        }

        if (typeof MutationObserver !== 'undefined') {
            this.mutationObserver = new MutationObserver((mutations) => {
                for (let i = 0; i < mutations.length; i++) {
                    const m = mutations[i];
                    if (m.type === 'childList') {
                        this.scheduleSync();
                        break;
                    }
                    if (m.type === 'attributes') {
                        const target = m.target as HTMLElement;
                        if (target.hasAttribute('data-snow-surface')) {
                            this.scheduleSync();
                            break;
                        }
                    }
                }
            });
            this.mutationObserver.observe(document.body, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ['data-snow-surface', 'data-snow-dragging', 'data-snow-tilt-enabled', 'data-snow-radius'],
            });
        }

        this.syncAllSurfaces();
        // 等待卡片入场动画（y: 20 -> 0, ~0.45s）落定后再校准一次矩形
        this.settleTimerId = window.setTimeout(() => {
            this.settleTimerId = null;
            if (this.attached) {
                this.syncAllSurfaces();
            }
        }, 650);
    }

    detach(): void {
        if (!this.attached) return;
        this.attached = false;
        this.hoveredCardId = null;

        document.removeEventListener('pointerover', this.handlePointerOver, true);
        document.removeEventListener('pointerout', this.handlePointerOut, true);
        document.removeEventListener('pointermove', this.handlePointerMove, true);
        document.removeEventListener('mouseleave', this.handleDocumentMouseLeave);
        document.removeEventListener('mousedown', this.handleMouseDown, true);
        document.removeEventListener('dragstart', this.handleDragStart, true);
        document.removeEventListener('dragend', this.handleDragEnd, true);
        document.removeEventListener('keydown', this.handleKeyDown, true);
        window.removeEventListener('scroll', this.handleScroll);
        window.removeEventListener('resize', this.handleResize);
        window.removeEventListener('blur', this.handleWindowBlur);

        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
            this.resizeObserver = null;
        }
        if (this.mutationObserver) {
            this.mutationObserver.disconnect();
            this.mutationObserver = null;
        }
        if (this.settleTimerId !== null) {
            window.clearTimeout(this.settleTimerId);
            this.settleTimerId = null;
        }

        for (let i = 0; i < this.surfaces.length; i++) {
            const timer = this.surfaces[i].hoverLeaveTimer;
            if (timer !== null) {
                window.clearTimeout(timer);
            }
        }
        this.surfaces.length = 0;
        this.surfaceMap.clear();
        this.shedParticles.length = 0;
    }

    resetTemporalState(): void {
        for (let i = 0; i < this.surfaces.length; i++) {
            const s = this.surfaces[i];
            s.hasPrevSpan = false;
            s.prevTiltX = s.tiltX;
            s.prevTiltY = s.tiltY;
        }
        this.scheduleSync();
    }

    hasActiveContent(): boolean {
        if (this.shedParticles.length > 0) return true;
        for (let i = 0; i < this.surfaces.length; i++) {
            if (this.surfaces[i].settled.length > 0) return true;
        }
        return false;
    }

    private scheduleSync(): void {
        if (this.syncScheduled) return;
        this.syncScheduled = true;
        requestAnimationFrame(() => {
            this.syncScheduled = false;
            if (this.attached) {
                this.syncAllSurfaces();
            }
        });
    }

    syncAllSurfaces(): void {
        if (typeof document === 'undefined') return;
        const nodes = document.querySelectorAll<HTMLElement>('[data-snow-surface]');
        const activeIds = new Set<string>();

        for (let i = 0; i < nodes.length; i++) {
            const el = nodes[i];
            const kindAttr = el.getAttribute('data-snow-surface');
            if (kindAttr !== 'search' && kindAttr !== 'card') continue;

            const id = kindAttr === 'search' ? 'search' : (el.getAttribute('data-snow-id') || '');
            if (!id) continue;
            activeIds.add(id);

            const isDraggingAttr = el.getAttribute('data-snow-dragging') === 'true';
            const tiltEnabledAttr = el.getAttribute('data-snow-tilt-enabled') !== 'false';
            const existing = this.surfaceMap.get(id);

            if (existing) {
                existing.el = el;
                existing.tiltEnabled = tiltEnabledAttr;
                if (isDraggingAttr && !existing.isDragging) {
                    existing.isDragging = true;
                    this.shedSurfaceFraction(existing, 1.0, -35, false);
                } else if (!isDraggingAttr) {
                    existing.isDragging = false;
                }

                // 对正在悬停（3D Tilt 变形中）或拖拽中的卡片，跳过覆写基准矩形
                if (existing.kind === 'card' && (existing.isHovered || existing.isDragging)) {
                    continue;
                }

                const rect = el.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) continue;

                const radius = readElementRadius(el, rect.width, rect.height);
                const { spanLeft, spanRight } = computeSpan(rect.left, rect.right, rect.width, radius);

                existing.left = rect.left;
                existing.right = rect.right;
                existing.top = rect.top;
                existing.width = rect.width;
                existing.height = rect.height;
                existing.radius = radius;

                if (existing.kind === 'card') {
                    existing.spanLeft = spanLeft;
                    existing.spanRight = spanRight;
                }
            } else {
                const rect = el.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) continue;

                const radius = readElementRadius(el, rect.width, rect.height);
                const { spanLeft, spanRight } = computeSpan(rect.left, rect.right, rect.width, radius);

                const surface: SnowSurface = {
                    id,
                    kind: kindAttr,
                    el,
                    left: rect.left,
                    right: rect.right,
                    top: rect.top,
                    width: rect.width,
                    height: rect.height,
                    radius,
                    spanLeft,
                    spanRight,
                    maxCount: kindAttr === 'search' ? MAX_SEARCH_SETTLED : MAX_CARD_SETTLED,
                    maxHeight: kindAttr === 'search' ? SEARCH_MAX_HEIGHT : CARD_MAX_HEIGHT,
                    settled: [],
                    isHovered: false,
                    isDragging: isDraggingAttr,
                    tiltEnabled: tiltEnabledAttr,
                    tiltX: 0,
                    tiltY: 0,
                    targetTiltX: 0,
                    targetTiltY: 0,
                    prevTiltX: 0,
                    prevTiltY: 0,
                    prevSpanLeft: spanLeft,
                    prevSpanRight: spanRight,
                    prevTop: rect.top,
                    hasPrevSpan: kindAttr === 'search',
                    hoverLeaveTimer: null,
                };
                this.surfaces.push(surface);
                this.surfaceMap.set(id, surface);
            }
        }

        // 移除已卸载的 DOM 表面
        let writeIdx = 0;
        for (let i = 0; i < this.surfaces.length; i++) {
            const s = this.surfaces[i];
            if (activeIds.has(s.id)) {
                this.surfaces[writeIdx++] = s;
            } else {
                if (s.hoverLeaveTimer !== null) {
                    window.clearTimeout(s.hoverLeaveTimer);
                }
                if (this.hoveredCardId === s.id) {
                    this.hoveredCardId = null;
                }
                this.surfaceMap.delete(s.id);
            }
        }
        this.surfaces.length = writeIdx;
    }

    private getSurfaceFromTarget(target: EventTarget | null): SnowSurface | null {
        if (!(target instanceof Element)) return null;
        const el = target.closest('[data-snow-surface]');
        if (!el) return null;
        const kind = el.getAttribute('data-snow-surface');
        const id = kind === 'search' ? 'search' : el.getAttribute('data-snow-id');
        if (!id) return null;
        return this.surfaceMap.get(id) ?? null;
    }

    private setHoveredCard(surface: SnowSurface | null, clientX?: number, clientY?: number): void {
        if (this.hoveredCardId && this.hoveredCardId !== surface?.id) {
            const prev = this.surfaceMap.get(this.hoveredCardId);
            if (prev) {
                prev.isHovered = false;
                prev.targetTiltX = 0;
                prev.targetTiltY = 0;
                if (prev.hoverLeaveTimer !== null) {
                    window.clearTimeout(prev.hoverLeaveTimer);
                }
                prev.hoverLeaveTimer = window.setTimeout(() => {
                    prev.hoverLeaveTimer = null;
                    this.needsDeferredSync = true;
                }, 350);
            }
        }

        this.hoveredCardId = surface ? surface.id : null;
        if (!surface) return;

        if (surface.hoverLeaveTimer !== null) {
            window.clearTimeout(surface.hoverLeaveTimer);
            surface.hoverLeaveTimer = null;
        }

        if (!surface.isHovered) {
            surface.isHovered = true;
            if (clientX !== undefined && clientY !== undefined) {
                this.updateCardTiltTarget(surface, clientX, clientY);
            }
            if (surface.tiltEnabled) {
                // 触发 3D Tilt 倾斜与放大瞬间，立即把较松散或靠上的雪花甩落
                const fraction = 0.32 + Math.random() * 0.13;
                this.shedSurfaceFraction(surface, fraction, -16, true);
            } else {
                this.shedSurfaceFraction(surface, 0.15, -12, true);
            }
        } else if (clientX !== undefined && clientY !== undefined) {
            this.updateCardTiltTarget(surface, clientX, clientY);
        }
    }

    private handlePointerOver = (e: PointerEvent): void => {
        if (e.pointerType === 'touch') return;
        const surface = this.getSurfaceFromTarget(e.target);
        if (surface && surface.kind === 'card') {
            this.setHoveredCard(surface, e.clientX, e.clientY);
        }
    };

    private handlePointerOut = (e: PointerEvent): void => {
        if (e.pointerType === 'touch') return;
        const surface = this.getSurfaceFromTarget(e.target);
        if (!surface || surface.kind !== 'card') return;

        const related = e.relatedTarget;
        if (related instanceof Node && surface.el.contains(related)) {
            return;
        }

        if (this.hoveredCardId === surface.id) {
            this.setHoveredCard(null);
        }
    };

    private handlePointerMove = (e: PointerEvent): void => {
        if (e.pointerType === 'touch') return;
        const surface = this.getSurfaceFromTarget(e.target);
        if (surface && surface.kind === 'card') {
            this.setHoveredCard(surface, e.clientX, e.clientY);
        } else if (this.hoveredCardId !== null) {
            this.setHoveredCard(null);
        }
    };

    private handleDocumentMouseLeave = (): void => {
        this.setHoveredCard(null);
    };

    private handleWindowBlur = (): void => {
        this.setHoveredCard(null);
    };

    private updateCardTiltTarget(surface: SnowSurface, clientX: number, clientY: number): void {
        if (!surface.tiltEnabled || surface.width <= 1 || surface.height <= 1) {
            surface.targetTiltX = 0;
            surface.targetTiltY = 0;
            return;
        }
        const cx = surface.left + surface.width * 0.5;
        const cy = surface.top + surface.height * 0.5;
        surface.targetTiltX = clamp((clientX - cx) / (surface.width * 0.5), -1, 1);
        surface.targetTiltY = clamp((clientY - cy) / (surface.height * 0.5), -1, 1);
    }

    private handleMouseDown = (e: MouseEvent): void => {
        if (e.button !== 0) return;
        const surface = this.getSurfaceFromTarget(e.target);
        if (!surface) return;

        if (surface.kind === 'card') {
            this.shedSurfaceFraction(surface, 0.55, -46, true);
        } else if (surface.kind === 'search') {
            this.shedSurfaceFraction(surface, 0.2, -20, true);
        }
    };

    private handleDragStart = (e: DragEvent): void => {
        const surface = this.getSurfaceFromTarget(e.target);
        if (!surface || surface.kind !== 'card') return;
        if (this.hoveredCardId === surface.id) {
            this.hoveredCardId = null;
        }
        surface.isDragging = true;
        surface.isHovered = false;
        surface.targetTiltX = 0;
        surface.targetTiltY = 0;
        this.shedSurfaceFraction(surface, 1.0, -36, false);
    };

    private handleDragEnd = (): void => {
        for (let i = 0; i < this.surfaces.length; i++) {
            this.surfaces[i].isDragging = false;
        }
        this.scheduleSync();
    };

    private handleKeyDown = (e: KeyboardEvent): void => {
        if (
            e.key === 'Shift' ||
            e.key === 'Control' ||
            e.key === 'Alt' ||
            e.key === 'Meta' ||
            e.key === 'CapsLock' ||
            e.key === 'Tab' ||
            e.key === 'Escape'
        ) {
            return;
        }
        const active = document.activeElement;
        if (!(active instanceof Element)) return;
        const searchEl = active.closest('[data-snow-surface="search"]');
        if (!searchEl) return;

        const searchSurface = this.surfaceMap.get('search');
        if (!searchSurface) return;
        this.shedTinyBurstFromSurface(searchSurface, 1 + Math.floor(Math.random() * 3));
    };

    private handleScroll = (): void => {
        const sx = window.scrollX;
        const sy = window.scrollY;
        this.pendingScrollDx += sx - this.lastScrollX;
        this.pendingScrollDy += sy - this.lastScrollY;
        this.lastScrollX = sx;
        this.lastScrollY = sy;
        this.needsDeferredSync = true;
    };

    private handleResize = (): void => {
        this.scheduleSync();
    };

    private spawnShedParticle(
        x: number,
        y: number,
        vx: number,
        vy: number,
        radius: number,
        excludeSurfaceId: string | null,
        renderOnNear: boolean,
        settleDelay = 0.14
    ): void {
        if (this.shedParticles.length >= MAX_SHED_PARTICLES) {
            this.shedParticles.shift();
        }
        this.shedParticles.push({
            x,
            y,
            vx,
            vy,
            radius: clamp(radius, 1.4, 3.0),
            alpha: 0.78 + Math.random() * 0.2,
            life: 0,
            maxLife: 2.2 + Math.random() * 1.5,
            gravity: SHED_GRAVITY * (0.85 + Math.random() * 0.3),
            excludeSurfaceId,
            settleDelay,
            renderOnNear,
        });
    }

    private detachFlakeToShed(
        surface: SnowSurface,
        flake: SettledFlake,
        vx: number,
        vy: number,
        renderOnNear: boolean,
        settleDelay = 0.14
    ): void {
        const wx = getFlakeWorldX(surface, flake);
        const clampedX = clamp(wx, surface.left, surface.right);
        const wy = getSurfaceTopAtX(surface, clampedX) - flake.stackY - flake.radius * 0.25;
        this.spawnShedParticle(wx, wy, vx, vy, flake.radius, surface.id, renderOnNear, settleDelay);
    }

    private shedSurfaceFraction(
        surface: SnowSurface,
        fraction: number,
        upwardVy: number,
        preferLoose: boolean
    ): void {
        const settled = surface.settled;
        if (settled.length === 0) return;

        const renderOnNear = surface.kind === 'search';
        const tiltBiasVx = surface.kind === 'card' ? surface.targetTiltX * 42 : 0;
        let writeIdx = 0;

        for (let i = 0; i < settled.length; i++) {
            const f = settled[i];
            let dropProb = fraction;
            if (preferLoose && fraction < 0.99) {
                const looseFactor = (0.56 - f.grip) * 0.65; // grip 越低越容易被震落
                const upperBonus = f.stackY > 0.4 ? 0.25 : 0;
                dropProb = clamp(fraction + looseFactor + upperBonus, 0.08, 0.96);
            }

            if (fraction >= 0.99 || Math.random() < dropProb) {
                const scatterVx = tiltBiasVx + (Math.random() - 0.5) * (fraction >= 0.8 ? 72 : 44);
                const vy = upwardVy * (0.4 + Math.random() * 0.6);
                this.detachFlakeToShed(surface, f, scatterVx, vy, renderOnNear, 0.16);
            } else {
                settled[writeIdx++] = f;
            }
        }
        settled.length = writeIdx;
    }

    private shedTinyBurstFromSurface(surface: SnowSurface, maxDrops: number): void {
        const settled = surface.settled;
        if (settled.length === 0) return;

        let spawned = 0;
        let attempts = 0;
        while (spawned < maxDrops && settled.length > 0 && attempts < maxDrops * 4) {
            attempts++;
            // 优先从较上层挑选颗粒
            const idx = Math.floor(Math.random() * settled.length);
            const f = settled[idx];
            if (f.stackY <= 0.05 && settled.length > 6 && Math.random() < 0.45) {
                continue;
            }
            settled.splice(idx, 1);
            this.detachFlakeToShed(
                surface,
                f,
                (Math.random() - 0.5) * 26,
                -14 - Math.random() * 14,
                surface.kind === 'search',
                0.14
            );
            spawned++;
        }
    }

    private computeLocalTop(surface: SnowSurface, candidateX: number, candidateRadius: number): number {
        let localTop = 0;
        const settled = surface.settled;
        for (let i = 0; i < settled.length; i++) {
            const f = settled[i];
            const wx = getFlakeWorldX(surface, f);
            if (Math.abs(wx - candidateX) < (f.radius + candidateRadius) * 0.78) {
                const top = f.stackY + f.radius * 0.72;
                if (top > localTop) localTop = top;
            }
        }
        return localTop;
    }

    /** 尝试让一粒中景雪花（或二次碎雪）落在可见表面顶边 */
    tryLandFlake(
        x: number,
        prevY: number,
        currY: number,
        radius: number,
        isSearchFocused: boolean,
        excludeSurfaceId: string | null = null
    ): boolean {
        if (currY < prevY) return false;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 1080;

        for (let i = 0; i < this.surfaces.length; i++) {
            const s = this.surfaces[i];
            if (s.isDragging) continue;
            if (excludeSurfaceId !== null && s.id === excludeSurfaceId) continue;
            if (isSearchFocused && s.kind === 'card') continue;
            if (s.top + s.height < -20 || s.top > vh + 20) continue;
            if (x < s.spanLeft || x > s.spanRight) continue;

            const flakeRadius = clamp(radius, 1.8, 3.2);
            const localTop = this.computeLocalTop(s, x, flakeRadius);
            const baseTop = getSurfaceTopAtX(s, x);
            const hitY = baseTop - localTop;

            if (prevY <= hitY + 4 && currY >= hitY - 1.5) {
                // 卡片处于明显 3D 倾斜时，新落雪花不再强行贴平，直接顺坡滑落
                if (s.kind === 'card' && s.tiltEnabled && Math.hypot(s.tiltX, s.tiltY) > 0.25) {
                    this.spawnShedParticle(
                        x,
                        hitY - 1,
                        s.tiltX * 55 + (Math.random() - 0.5) * 18,
                        18 + Math.random() * 22,
                        flakeRadius,
                        s.id,
                        false,
                        0.14
                    );
                    return true;
                }

                const spanW = Math.max(1, s.spanRight - s.spanLeft);
                const shoulder = Math.max(0.08, Math.min(0.22, (s.radius * 0.85 + 6) / spanW));

                if (s.settled.length < s.maxCount) {
                    const u0 = (x - s.spanLeft) / spanW;
                    const maxPile0 = s.maxHeight * edgeFactor(u0, shoulder);
                    let finalX = x;
                    let finalTop = localTop;
                    let accepted = localTop <= maxPile0;

                    // 局部堆满时尝试向左右微滚寻找低洼处
                    if (!accepted) {
                        const dir = Math.random() < 0.5 ? -1 : 1;
                        const offsets = [dir * flakeRadius * 0.9, -dir * flakeRadius * 0.9];
                        for (let c = 0; c < offsets.length; c++) {
                            const candX = clamp(x + offsets[c], s.spanLeft + 2, s.spanRight - 2);
                            const candU = (candX - s.spanLeft) / spanW;
                            const candCap = s.maxHeight * edgeFactor(candU, shoulder);
                            const candTop = this.computeLocalTop(s, candX, flakeRadius);
                            if (candTop <= candCap) {
                                finalX = candX;
                                finalTop = candTop;
                                accepted = true;
                                break;
                            }
                        }
                    }

                    if (accepted) {
                        s.settled.push({
                            offsetX: s.kind === 'search' ? finalX : finalX - s.left,
                            stackY: finalTop,
                            radius: flakeRadius,
                            settleT: 0,
                            squashY: 0.72 + Math.random() * 0.16,
                            alpha: 0.78 + Math.random() * 0.18,
                            grip: 0.16 + Math.random() * 0.4,
                            slideVx: 0,
                            age: 0,
                            maxAge: 45 + Math.random() * 35,
                        });
                        return true;
                    }
                }

                // 达到数量或高度上限时，作为多余碎雪向边界微滚下落
                const rollSide = Math.random() < 0.5 ? -1 : 1;
                this.spawnShedParticle(
                    x,
                    hitY - 1,
                    rollSide * (16 + Math.random() * 20),
                    8 + Math.random() * 14,
                    flakeRadius,
                    s.id,
                    s.kind === 'search',
                    0.1
                );
                return true;
            }
        }
        return false;
    }

    private updateSearchBarMotion(surface: SnowSurface, dt: number): void {
        const rect = surface.el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        const radius = readElementRadius(surface.el, rect.width, rect.height);
        const { spanLeft, spanRight } = computeSpan(rect.left, rect.right, rect.width, radius);

        surface.left = rect.left;
        surface.right = rect.right;
        surface.top = rect.top;
        surface.width = rect.width;
        surface.height = rect.height;
        surface.radius = radius;
        surface.spanLeft = spanLeft;
        surface.spanRight = spanRight;

        if (!surface.hasPrevSpan) {
            surface.prevSpanLeft = spanLeft;
            surface.prevSpanRight = spanRight;
            surface.prevTop = rect.top;
            surface.hasPrevSpan = true;
            return;
        }

        const dLeft = spanLeft - surface.prevSpanLeft;
        const dRight = spanRight - surface.prevSpanRight;
        const dTop = rect.top - surface.prevTop;

        if (Math.abs(dLeft) > 0.25 || Math.abs(dRight) > 0.25 || Math.abs(dTop) > 0.25) {
            const safeDt = Math.max(dt, 0.008);
            const edgeSpeed = (Math.abs(dLeft) + Math.abs(dRight)) / safeDt;
            const center = (spanLeft + spanRight) * 0.5;
            const settled = surface.settled;
            let writeIdx = 0;

            for (let i = 0; i < settled.length; i++) {
                const f = settled[i];
                const wx = f.offsetX;

                // 搜索框收缩导致悬空失稳：直接垂直坍塌掉落
                if (wx < spanLeft || wx > spanRight) {
                    const side = wx < spanLeft ? -1 : 1;
                    this.detachFlakeToShed(
                        surface,
                        f,
                        side * (10 + Math.random() * 18),
                        14 + Math.random() * 24,
                        true,
                        0.08
                    );
                    continue;
                }

                // 弹簧展开/收缩过冲速度带来的惯性抖落
                if (edgeSpeed > 40) {
                    const dropProb = Math.min(0.45, (edgeSpeed - 40) * 0.00055 * (1.2 - f.grip));
                    if (Math.random() < dropProb) {
                        const outward = wx < center ? -1 : 1;
                        this.detachFlakeToShed(
                            surface,
                            f,
                            outward * Math.min(52, edgeSpeed * 0.09) + (Math.random() - 0.5) * 16,
                            -12 + Math.random() * 20,
                            true,
                            0.12
                        );
                        continue;
                    }
                }

                settled[writeIdx++] = f;
            }
            settled.length = writeIdx;
        }

        surface.prevSpanLeft = spanLeft;
        surface.prevSpanRight = spanRight;
        surface.prevTop = rect.top;
    }

    private updateCardSlopePhysics(surface: SnowSurface, dt: number): void {
        const tiltAlpha = 1 - Math.exp(-16 * dt);
        surface.prevTiltX = surface.tiltX;
        surface.prevTiltY = surface.tiltY;
        surface.tiltX += (surface.targetTiltX - surface.tiltX) * tiltAlpha;
        surface.tiltY += (surface.targetTiltY - surface.tiltY) * tiltAlpha;

        if (!surface.tiltEnabled || surface.settled.length === 0) return;

        const safeDt = Math.max(dt, 0.008);
        const angVel = (Math.abs(surface.tiltX - surface.prevTiltX) + Math.abs(surface.tiltY - surface.prevTiltY)) / safeDt;
        const tiltMag = Math.hypot(surface.tiltX, surface.tiltY);
        const absTiltY = Math.abs(surface.tiltY);
        const dampSlide = Math.exp(-10 * dt);
        const settled = surface.settled;

        // 反向遍历以便 O(1) 移除（或双指针写入）
        let writeIdx = 0;
        for (let i = 0; i < settled.length; i++) {
            const f = settled[i];
            const effectiveForce = tiltMag + angVel * 0.18 + (f.stackY > 0.4 ? 0.14 : 0);

            if (effectiveForce > f.grip) {
                f.slideVx += surface.tiltX * 520 * dt;
                f.offsetX += f.slideVx * dt;

                const wx = surface.left + f.offsetX;
                if (wx < surface.spanLeft - 1 || wx > surface.spanRight + 1) {
                    this.detachFlakeToShed(
                        surface,
                        f,
                        f.slideVx + surface.tiltX * 24,
                        12 + Math.random() * 20,
                        false,
                        0.12
                    );
                    continue;
                }

                // 前后俯仰较大或倾覆力明显大于静摩擦时，直接从卡片玻璃面剥离滑落
                if (absTiltY > 0.24 || effectiveForce > f.grip + 0.14) {
                    const peelProb = clamp(
                        (Math.max(0, absTiltY - 0.24) * 5.5 + Math.max(0, effectiveForce - f.grip - 0.14) * 7.5 + angVel * 1.4) * dt,
                        0,
                        0.85
                    );
                    if (Math.random() < peelProb) {
                        this.detachFlakeToShed(
                            surface,
                            f,
                            f.slideVx * 0.75 + surface.tiltX * 36 + (Math.random() - 0.5) * 16,
                            16 + Math.random() * 26,
                            false,
                            0.12
                        );
                        continue;
                    }
                }
            } else {
                f.slideVx *= dampSlide;
                if (Math.abs(f.slideVx) > 0.5) {
                    f.offsetX += f.slideVx * dt;
                    const wx = surface.left + f.offsetX;
                    if (wx < surface.spanLeft - 1 || wx > surface.spanRight + 1) {
                        this.detachFlakeToShed(surface, f, f.slideVx, 12 + Math.random() * 18, false, 0.12);
                        continue;
                    }
                }
            }

            settled[writeIdx++] = f;
        }
        settled.length = writeIdx;
    }

    private settleAndAgeFlakes(surface: SnowSurface, dt: number, isExiting: boolean): void {
        const settled = surface.settled;
        if (settled.length === 0) return;

        // 1. 支撑重力沉降与生命周期更新
        let writeIdx = 0;
        for (let i = 0; i < settled.length; i++) {
            const f = settled[i];
            f.settleT = Math.min(1, f.settleT + dt / SETTLE_DURATION);
            f.age += isExiting ? dt * 32 : dt;
            if (f.age >= f.maxAge) continue;

            if (isExiting && Math.random() < dt * 2.2) {
                this.detachFlakeToShed(
                    surface,
                    f,
                    (Math.random() - 0.5) * 18,
                    20 + Math.random() * 24,
                    surface.kind === 'search',
                    0.5
                );
                continue;
            }

            if (f.stackY > 0) {
                const wx = getFlakeWorldX(surface, f);
                let supportTop = 0;
                for (let j = 0; j < settled.length; j++) {
                    if (i === j) continue;
                    const other = settled[j];
                    if (other.stackY >= f.stackY - 0.05) continue;
                    const otherX = getFlakeWorldX(surface, other);
                    if (Math.abs(otherX - wx) < (other.radius + f.radius) * 0.78) {
                        const top = other.stackY + other.radius * 0.72;
                        if (top > supportTop) supportTop = top;
                    }
                }
                if (f.stackY > supportTop) {
                    f.stackY = Math.max(supportTop, f.stackY - SUPPORT_GRAVITY * dt);
                }
            }

            settled[writeIdx++] = f;
        }
        settled.length = writeIdx;
    }

    update(params: SurfaceUpdateParams): void {
        const { dt, motionFactor, speedBoost, windSpeedX, viewportWidth, viewportHeight, isExiting, isSearchFocused } = params;

        // 先应用未处理的滚动偏移，保持视觉与缓存零脱节
        if (this.pendingScrollDx !== 0 || this.pendingScrollDy !== 0) {
            for (let i = 0; i < this.surfaces.length; i++) {
                const s = this.surfaces[i];
                s.left -= this.pendingScrollDx;
                s.right -= this.pendingScrollDx;
                s.top -= this.pendingScrollDy;
                s.spanLeft -= this.pendingScrollDx;
                s.spanRight -= this.pendingScrollDx;
                s.prevSpanLeft -= this.pendingScrollDx;
                s.prevSpanRight -= this.pendingScrollDx;
                s.prevTop -= this.pendingScrollDy;
                if (s.kind === 'search' && this.pendingScrollDx !== 0) {
                    for (let j = 0; j < s.settled.length; j++) {
                        s.settled[j].offsetX -= this.pendingScrollDx;
                    }
                }
            }
            this.pendingScrollDx = 0;
            this.pendingScrollDy = 0;
        }

        if (this.needsDeferredSync) {
            this.needsDeferredSync = false;
            this.syncAllSurfaces();
        }

        const effectiveDt = dt * motionFactor;
        for (let i = 0; i < this.surfaces.length; i++) {
            const s = this.surfaces[i];
            if (s.kind === 'search') {
                this.updateSearchBarMotion(s, dt);
            } else {
                this.updateCardSlopePhysics(s, effectiveDt);
            }
            this.settleAndAgeFlakes(s, isExiting ? dt : effectiveDt, isExiting);
        }

        const searchSurface = this.surfaceMap.get('search');
        const searchBottom = searchSurface ? searchSurface.top + searchSurface.height + 6 : -1;

        // 原地双指针更新碎雪粒子
        let writeIdx = 0;
        for (let i = 0; i < this.shedParticles.length; i++) {
            const p = this.shedParticles[i];
            p.life += isExiting ? dt * 2.0 : dt;
            if (p.life >= p.maxLife) continue;

            if (p.settleDelay > 0) {
                p.settleDelay -= effectiveDt;
            }

            const prevY = p.y;
            p.vx += (windSpeedX - p.vx * 1.4) * effectiveDt;
            p.vy = Math.min(SHED_TERMINAL_VY * speedBoost, p.vy + p.gravity * effectiveDt * speedBoost);

            p.x += p.vx * effectiveDt;
            p.y += p.vy * effectiveDt;

            if (p.x < -32 || p.x > viewportWidth + 32 || p.y > viewportHeight + 32) {
                continue;
            }

            // 未聚焦状态下，从搜索框前方掉落的雪花越过搜索框下边界后平滑交接至中景层（z-[5]）
            if (!isSearchFocused && p.renderOnNear && searchBottom > 0 && p.y > searchBottom) {
                p.renderOnNear = false;
            }

            if (!isExiting && !isSearchFocused && p.settleDelay <= 0 && p.vy > 0) {
                if (this.tryLandFlake(p.x, prevY, p.y, p.radius, isSearchFocused, p.excludeSurfaceId)) {
                    continue;
                }
            }

            this.shedParticles[writeIdx++] = p;
        }
        this.shedParticles.length = writeIdx;
    }

    private renderSurfaceSnow(ctx: CanvasRenderingContext2D, surface: SnowSurface, midSprite: HTMLCanvasElement): void {
        const settled = surface.settled;
        if (settled.length === 0) return;

        const applyTiltVisual =
            surface.kind === 'card' &&
            surface.tiltEnabled &&
            surface.isHovered &&
            (Math.abs(surface.tiltX) > 0.02 || Math.abs(surface.tiltY) > 0.02);

        if (applyTiltVisual) {
            const cx = surface.left + surface.width * 0.5;
            const cy = surface.top + surface.height * 0.5;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(surface.tiltX * 0.014);
            ctx.scale(1.016, 1.016);
            ctx.translate(-cx, -cy - surface.tiltY * 1.4);
        }

        for (let i = 0; i < settled.length; i++) {
            const f = settled[i];
            const wx = getFlakeWorldX(surface, f);
            const clampedX = clamp(wx, surface.left, surface.right);
            const wy = getSurfaceTopAtX(surface, clampedX) - f.stackY - f.radius * 0.25;

            const settleProgress = smoothstep(f.settleT);
            const scaleX = 1 + settleProgress * 0.12;
            const scaleY = 1 - settleProgress * (1 - f.squashY);
            const meltScale = f.age > f.maxAge * 0.82
                ? clamp(1 - (f.age - f.maxAge * 0.82) / (f.maxAge * 0.18), 0, 1)
                : 1;
            if (meltScale <= 0.02) continue;

            const baseSize = f.radius * 2 * MID_SPRITE_SCALE * meltScale;
            const drawW = baseSize * scaleX;
            const drawH = baseSize * scaleY;

            ctx.globalAlpha = f.alpha * meltScale;
            ctx.drawImage(midSprite, wx - drawW * 0.5, wy - drawH * 0.5, drawW, drawH);
        }

        ctx.globalAlpha = 1;

        if (applyTiltVisual) {
            ctx.restore();
        }
    }

    private renderShedParticles(ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement, renderOnNear: boolean): void {
        const particles = this.shedParticles;
        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            if (p.renderOnNear !== renderOnNear) continue;

            const lifeRatio = p.life / p.maxLife;
            const fade = lifeRatio > 0.72 ? 1 - (lifeRatio - 0.72) / 0.28 : 1;
            const alpha = p.alpha * fade;
            if (alpha <= 0.02) continue;

            ctx.globalAlpha = alpha;
            const size = p.radius * 2 * MID_SPRITE_SCALE;
            const half = size * 0.5;
            ctx.drawImage(sprite, p.x - half, p.y - half, size, size);
        }
        ctx.globalAlpha = 1;
    }

    /** 在中景 Canvas（z-[5]）绘制所有卡片积雪与普通碎雪 */
    renderCardLayer(ctx: CanvasRenderingContext2D, midSprite: HTMLCanvasElement): void {
        for (let i = 0; i < this.surfaces.length; i++) {
            const s = this.surfaces[i];
            if (s.kind === 'card' && !s.isDragging) {
                this.renderSurfaceSnow(ctx, s, midSprite);
            }
        }
        this.renderShedParticles(ctx, midSprite, false);
    }

    /** 在近景 Canvas（z-[25]）先以满透明度绘制搜索框积雪与搜索框聚焦期间的碎雪 */
    renderSearchLayer(ctx: CanvasRenderingContext2D, midSprite: HTMLCanvasElement): void {
        for (let i = 0; i < this.surfaces.length; i++) {
            const s = this.surfaces[i];
            if (s.kind === 'search') {
                this.renderSurfaceSnow(ctx, s, midSprite);
            }
        }
        this.renderShedParticles(ctx, midSprite, true);
    }
}
