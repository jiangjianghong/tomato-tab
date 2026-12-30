import { useState, useEffect, useRef, useCallback, memo, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  CAT_ASSET_VERSION,
  CAT_CLIP_KEYS,
  CAT_RIG_PART_ORDER,
  CAT_SIZE_OPTIONS,
  CAT_SKINS,
  DEFAULT_CAT_SKIN_ID,
  getCatSizePx,
  getCatSkinById,
  getClipFramePosition,
  type CatClipKey,
  type CatRigPartKey,
  type CatSizeKey,
} from './catSkins';
import { CACHE_NAMES } from '@/lib/swConfig';
import './AnimatedCat.css';

export type CatState = 'walk' | 'run' | 'idle' | 'sit' | 'happy' | 'sleep';

interface AnimatedCatProps {
  isPaused?: boolean;
  isDimmed?: boolean;
  atmosphereKind?: 'snow' | 'leaf' | 'cherry' | 'firefly' | 'off';
  isHidden?: boolean;
  onHide?: () => void;
  petSignal?: number;
}

interface FxParticle {
  id: number;
  kind: 'heart' | 'sparkle' | 'zzz';
  offsetX: number;
}

interface TreatTarget {
  id: number;
  x: number;
}

interface DustParticle {
  id: number;
  x: number;
  dx: number;
}

const CAT_SKIN_KEY = 'tomato-cat-skin';
const CAT_SIZE_KEY = 'tomato-cat-size';

const DAILY_MESSAGES = [
  '喵呜~',
  '呼噜呼噜...',
  '摸头最舒服了 ✨',
  '铃铛叮当响 🔔',
  '陪你一起工作~',
  '喝口水歇一歇吧',
];

const SPOIL_MESSAGES = [
  '喵呜！最喜欢你啦 💕',
  '再多摸一会儿嘛~',
  '呼噜声开到最大啦 ✨',
];

const SEASON_MESSAGES: Record<'snow' | 'leaf' | 'cherry' | 'firefly', string[]> = {
  snow: ['下雪啦，窝在一起吧 ❄️', '爪子有点冰冰的~'],
  cherry: ['花瓣落在鼻子上了 🌸', '春风真软呀'],
  leaf: ['想追着落叶跑 🍂', '秋天适合打盹'],
  firefly: ['想抓那只小萤火虫 ✨', '夏夜好安静呀'],
};

const AWAY_MESSAGES = [
  '出去巡逻一会儿喵~',
  '去找点零食吃~',
  '去晒会儿太阳啦',
];

const QUICK_ACTIONS: Array<{ id: 'walk' | 'run' | 'sit' | 'sleep'; label: string; icon: string }> = [
  { id: 'walk', label: '散步', icon: 'fa-solid fa-paw' },
  { id: 'run', label: '小跑', icon: 'fa-solid fa-bolt' },
  { id: 'sit', label: '端坐', icon: 'fa-solid fa-cat' },
  { id: 'sleep', label: '打盹', icon: 'fa-solid fa-moon' },
];

/**
 * 偏好左右两侧舒适角落的随机落点（72% 概率避开屏幕正中搜索框/Dock）
 */
function pickPreferredX(minX: number, maxX: number, currentX: number, minDist = 180): number {
  const span = Math.max(120, maxX - minX);
  const vw = maxX + minX;
  for (let attempt = 0; attempt < 6; attempt++) {
    let x: number;
    if (Math.random() < 0.72) {
      const goLeft = Math.random() < 0.5;
      const zoneMin = goLeft ? minX : Math.max(minX, vw * 0.66);
      const zoneMax = goLeft ? Math.min(maxX, vw * 0.34) : maxX;
      x = zoneMax > zoneMin ? zoneMin + Math.random() * (zoneMax - zoneMin) : minX + Math.random() * span;
    } else {
      x = minX + Math.random() * span;
    }
    if (Math.abs(x - currentX) >= minDist) {
      return clamp(x, minX, maxX);
    }
  }
  return currentX > vw * 0.5
    ? clamp(currentX - (220 + Math.random() * 180), minX, maxX)
    : clamp(currentX + (220 + Math.random() * 180), minX, maxX);
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function readStoredSkinId(): string {
  try {
    const val = window.localStorage.getItem(CAT_SKIN_KEY);
    if (val && CAT_SKINS.some((s) => s.id === val)) {
      return val;
    }
  } catch {
    // ignore
  }
  return DEFAULT_CAT_SKIN_ID;
}

function readStoredSize(): CatSizeKey {
  try {
    const val = window.localStorage.getItem(CAT_SIZE_KEY);
    if (val === 'sm' || val === 'md' || val === 'lg') {
      return val;
    }
  } catch {
    // ignore
  }
  return 'md';
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function scheduleIdleTask(
  fn: () => void,
  timeoutMs: number
): { kind: 'idle' | 'timer'; id: number } {
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  };
  if (typeof win.requestIdleCallback === 'function') {
    return { kind: 'idle', id: win.requestIdleCallback(fn, { timeout: timeoutMs }) };
  }
  return { kind: 'timer', id: window.setTimeout(fn, Math.min(350, timeoutMs)) };
}

// 首次访问时 SW 尚未接管页面，利用浏览器刚落盘的 HTTP 缓存零流量回填至 Cache Storage
function backfillCatCache(url: string): void {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  if (navigator.serviceWorker?.controller) return;
  scheduleIdleTask(() => {
    void (async () => {
      try {
        const cache = await window.caches.open(CACHE_NAMES.CAT);
        const existing = await cache.match(url);
        if (existing) return;
        const res = await fetch(url, { cache: 'force-cache', credentials: 'same-origin' });
        if (res && res.status === 200 && (res.headers.get('content-type') || '').startsWith('image/')) {
          await cache.put(url, res);
        }
      } catch {
        // ignore
      }
    })();
  }, 1500);
}

/**
 * 真实猫科侧序四拍步态单腿曲线（Lateral Sequence Walk: LH → LF → RH → RF）
 * - 使用 phase - offset（保证 u = 0 为抬脚瞬间），strictly swing = 0.25, stance = 0.75
 * - 任何时刻严格只有 1 条腿往前迈、另外 3 条腿稳稳支撑（绝无顺拐或双腿悬空）
 * - 支撑相按 asin(xNorm) 反求角度，保证踩地猫爪相对地面严格匀速后推、零打滑
 */
const WALK_SWING = 0.25;
const WALK_X_BACK = -Math.sin((24 * Math.PI) / 180); // -0.4067
const WALK_X_FWD = Math.sin((26 * Math.PI) / 180); // +0.4384
const WALK_STANCE_RATIO = 1 - WALK_SWING; // 0.75
// 120px 体型下 legLen ≈ 23.6px；单周期真实零滑步位移 ≈ 0.296 * sizePx
const WALK_STRIDE_RATIO = 0.296;

function calcLegPose(phase: number): { angleDeg: number; scaleY: number } {
  const u = ((phase % 1) + 1) % 1;
  let xNorm: number;
  let scaleY: number;
  if (u < WALK_SWING) {
    const t = u / WALK_SWING;
    const e = 0.5 - 0.5 * Math.cos(Math.PI * t);
    xNorm = WALK_X_BACK + e * (WALK_X_FWD - WALK_X_BACK);
    scaleY = 1 - Math.sin(Math.PI * t) * 0.16; // 屈膝轻盈抬爪
  } else {
    const t = (u - WALK_SWING) / WALK_STANCE_RATIO;
    xNorm = WALK_X_FWD - t * (WALK_X_FWD - WALK_X_BACK); // 地面严格匀速后推
    const rad = Math.asin(xNorm);
    scaleY = Math.min(1.09, 1 / Math.max(0.89, Math.cos(rad))); // 补偿投影防悬空
  }
  return {
    angleDeg: (Math.asin(xNorm) * 180) / Math.PI,
    scaleY,
  };
}

export const AnimatedCat = memo(function AnimatedCatComponent({
  isPaused = false,
  isDimmed = false,
  atmosphereKind = 'off',
  isHidden = false,
  onHide,
  petSignal = 0,
}: AnimatedCatProps) {
  const [skinId, setSkinId] = useState<string>(readStoredSkinId);
  const [sizeKey, setSizeKey] = useState<CatSizeKey>(readStoredSize);
  const [loadedSkinId, setLoadedSkinId] = useState<string | null>(null);
  const [delayDone, setDelayDone] = useState(false);
  const [isAway, setIsAway] = useState(false);
  const [catState, setCatState] = useState<CatState>('walk');
  const [bubble, setBubble] = useState<string | null>(null);
  const [fxList, setFxList] = useState<FxParticle[]>([]);
  const [dustList, setDustList] = useState<DustParticle[]>([]);
  const [treat, setTreat] = useState<TreatTarget | null>(null);
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);

  const skin = useMemo(() => getCatSkinById(skinId), [skinId]);
  const sizePx = useMemo(() => getCatSizePx(sizeKey), [sizeKey]);
  const bottomOffsetPx = useMemo(
    () => -Math.round(sizePx * skin.bottomPadRatio),
    [sizePx, skin.bottomPadRatio]
  );

  const clipUrls = useMemo(() => {
    const base = import.meta.env.BASE_URL;
    return CAT_CLIP_KEYS.reduce(
      (acc, key) => {
        acc[key] = `${base}${skin.clips[key].path.replace(/^\//, '')}?v=${CAT_ASSET_VERSION}`;
        return acc;
      },
      {} as Record<CatClipKey, string>
    );
  }, [skin]);

  const rigUrls = useMemo(() => {
    const base = import.meta.env.BASE_URL;
    return CAT_RIG_PART_ORDER.reduce(
      (acc, key) => {
        acc[key] = `${base}${skin.rig.layers[key].replace(/^\//, '')}?v=${CAT_ASSET_VERSION}`;
        return acc;
      },
      {} as Record<CatRigPartKey, string>
    );
  }, [skin]);

  const anchorRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const layerRefs = useRef<Partial<Record<CatClipKey, HTMLDivElement | null>>>({});

  // 2D 骨骼图层 DOM Refs
  const rigRootRef = useRef<HTMLDivElement>(null);
  const rigFarBackRef = useRef<HTMLImageElement>(null);
  const rigFarFrontRef = useRef<HTMLImageElement>(null);
  const rigTailRef = useRef<HTMLImageElement>(null);
  const rigBodyGroupRef = useRef<HTMLDivElement>(null);
  const rigNearBackRef = useRef<HTMLImageElement>(null);
  const rigNearFrontRef = useRef<HTMLImageElement>(null);
  const rigBlinkRef = useRef<HTMLImageElement>(null);

  const bubbleTimerRef = useRef<number | null>(null);
  const awayTimerRef = useRef<number | null>(null);
  const fxIdRef = useRef(0);
  const dustIdRef = useRef(0);
  const treatIdRef = useRef(0);
  const petComboRef = useRef({ count: 0, lastTs: 0 });
  const lastPetSignalRef = useRef(0);
  const lastModeRef = useRef<'rig' | CatClipKey | null>(null);
  const lastFrameKeyRef = useRef<string>('');
  const loadedClipsRef = useRef<Partial<Record<CatClipKey, boolean>>>({});
  const loadingClipsRef = useRef<Partial<Record<CatClipKey, Promise<boolean>>>>({});
  const decodedImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const clipUrlsRef = useRef(clipUrls);

  // 物理与混合动画状态机 Refs（零逐帧 React 重渲染）
  const simRef = useRef({
    x: typeof window !== 'undefined' ? window.innerWidth + 90 : 1200,
    vx: 0,
    facing: 1, // 1: 朝左（原画朝向）, -1: 朝右（水平镜像）
    turnCooldown: 0,
    targetX: typeof window !== 'undefined' ? window.innerWidth * 0.72 : 800,
    cruiseFactor: 1,
    state: 'walk' as CatState,
    stateTimer: 0,
    idleTotalTime: 0,
    happyTimer: 0,
    framePhase: 0, // walk 态为 0..1 的骨骼四拍归一化相位；run 态为帧索引
    walkBlend: 0, // 0=站立, 1=满幅度步态，消除起步/停步瞬移
    idleTime: 0,
    sitIdx: 0,
    sitDisplayedIdx: 0,
    sitTargetIdx: 0,
    sitHoldTimer: 5.5,
    sitSmileCooldown: 14,
    sitSmileTimer: 0,
    sitEnterTime: 0,
    stayTimer: 62, // 在页面中陪伴 45~85s 后自然走离屏幕休息
    exiting: false,
    lastRunPushSeq: -1,
    seasonChatterCooldown: 28,
    blinkTimer: 5.4,
    blinkElapsed: -1,
    zzzTimer: 1.8,
    strokeAccum: 0,
    lastStrokeX: 0,
    lastStrokeY: 0,
    strokeCooldown: 0,
    chaseCooldown: 0,
    mouseX: typeof window !== 'undefined' ? window.innerWidth / 2 : 500,
    mouseY: typeof window !== 'undefined' ? window.innerHeight / 2 : 300,
    lastMouseMoveTs: 0,
    hasMouseMoved: false,
    manualSleep: false,
    treatX: null as number | null,
    treatActive: false,
    arrivedAction: 'sit' as 'idle' | 'sit',
  });

  const isPausedRef = useRef(isPaused || isDimmed);
  const atmosphereRef = useRef(atmosphereKind);
  const menuOpenRef = useRef(false);
  const skinRef = useRef(skin);
  const sizePxRef = useRef(sizePx);

  useEffect(() => {
    isPausedRef.current = isPaused || isDimmed;
  }, [isPaused, isDimmed]);

  useEffect(() => {
    atmosphereRef.current = atmosphereKind;
  }, [atmosphereKind]);

  useEffect(() => {
    menuOpenRef.current = Boolean(menuPos);
  }, [menuPos]);

  useEffect(() => {
    skinRef.current = skin;
    clipUrlsRef.current = clipUrls;
    loadedClipsRef.current = {};
    loadingClipsRef.current = {};
    decodedImagesRef.current.clear();
    lastModeRef.current = null;
    lastFrameKeyRef.current = '';
  }, [skin, clipUrls]);

  useEffect(() => {
    const decodedImages = decodedImagesRef.current;
    return () => {
      decodedImages.clear();
      loadingClipsRef.current = {};
    };
  }, []);

  useEffect(() => {
    sizePxRef.current = sizePx;
  }, [sizePx]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CAT_SKIN_KEY, skinId);
    } catch {
      // ignore
    }
  }, [skinId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CAT_SIZE_KEY, sizeKey);
    } catch {
      // ignore
    }
  }, [sizeKey]);

  // 加载并保活已解码位图，避免离场卸载 DOM 期间被 GC 回收重复解码
  const loadSkinImage = useCallback((url: string, targetSkinId: string): Promise<boolean> => {
    if (decodedImagesRef.current.has(url)) {
      return Promise.resolve(true);
    }
    const shouldBackfill =
      typeof navigator !== 'undefined' && !navigator.serviceWorker?.controller;
    return new Promise<boolean>((resolve) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        const finish = () => {
          if (skinRef.current.id === targetSkinId) {
            decodedImagesRef.current.set(url, img);
          }
          if (shouldBackfill) {
            backfillCatCache(url);
          }
          resolve(true);
        };
        if (typeof img.decode === 'function') {
          img.decode().catch(() => undefined).finally(finish);
        } else {
          finish();
        }
      };
      img.onerror = () => resolve(false);
      img.src = url;
    });
  }, []);

  // 去重按需加载指定精灵图（完成后自动挂载 backgroundImage）
  const ensureClipLoaded = useCallback(
    (clipKey: CatClipKey): Promise<boolean> => {
      if (loadedClipsRef.current[clipKey]) {
        return Promise.resolve(true);
      }
      const existing = loadingClipsRef.current[clipKey];
      if (existing) {
        return existing;
      }
      const targetSkinId = skinRef.current.id;
      const url = clipUrlsRef.current[clipKey];
      const task = loadSkinImage(url, targetSkinId).then((ok) => {
        if (skinRef.current.id === targetSkinId) {
          delete loadingClipsRef.current[clipKey];
          if (ok) {
            loadedClipsRef.current[clipKey] = true;
            const el = layerRefs.current[clipKey];
            if (el && !el.style.backgroundImage) {
              el.style.backgroundImage = `url("${url}")`;
            }
          }
        }
        return ok;
      });
      loadingClipsRef.current[clipKey] = task;
      return task;
    },
    [loadSkinImage]
  );

  // 三阶段按需加载：1) 7 层无损 WebP 骨骼即时入场 2) 空闲预热高频 sleep/sit 3) 低频 run 延后至触发时下载
  useEffect(() => {
    if (isHidden) return;
    let cancelled = false;
    let idleHandle: number | null = null;
    let fallbackTimer: number | null = null;
    let bgIdleHandle: number | null = null;
    let bgTimer: number | null = null;
    const currentSkinId = skin.id;

    const startWarmupClips = async () => {
      const order: CatClipKey[] = ['sleep', 'sit'];
      for (const clipKey of order) {
        if (cancelled) return;
        await ensureClipLoaded(clipKey);
      }
    };

    const startLoading = () => {
      if (cancelled) return;
      const rigUrlsList = CAT_RIG_PART_ORDER.map((key) => rigUrls[key]);
      Promise.all(rigUrlsList.map((url) => loadSkinImage(url, currentSkinId))).then((results) => {
        if (cancelled || !results.every(Boolean)) return;
        setLoadedSkinId(currentSkinId);
        const bg = scheduleIdleTask(() => {
          void startWarmupClips();
        }, 1200);
        if (bg.kind === 'idle') bgIdleHandle = bg.id;
        else bgTimer = bg.id;
      });
    };

    const init = scheduleIdleTask(startLoading, 600);
    if (init.kind === 'idle') idleHandle = init.id;
    else fallbackTimer = init.id;

    return () => {
      cancelled = true;
      const win = window as Window & { cancelIdleCallback?: (id: number) => void };
      if (idleHandle !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleHandle);
      }
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
      }
      if (bgIdleHandle !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(bgIdleHandle);
      }
      if (bgTimer !== null) {
        window.clearTimeout(bgTimer);
      }
    };
  }, [isHidden, skin.id, rigUrls, loadSkinImage, ensureClipLoaded]);

  // 随机从左侧或右侧屏幕外悠闲散步入场
  const enterFromEdge = useCallback(() => {
    const sim = simRef.current;
    const vw = window.innerWidth;
    const curSize = sizePxRef.current;
    const fromRight = Math.random() < 0.55;
    const minX = Math.max(Math.max(76, Math.round(curSize * 0.62)), vw * 0.08);
    const maxX = Math.min(vw - Math.max(76, Math.round(curSize * 0.62)), vw * 0.92);
    const goLeftZone = fromRight ? Math.random() < 0.25 : Math.random() < 0.75;
    const targetX = goLeftZone
      ? clamp(vw * (0.14 + Math.random() * 0.18), minX, maxX)
      : clamp(vw * (0.68 + Math.random() * 0.18), minX, maxX);

    sim.x = fromRight ? vw + curSize : -curSize;
    sim.vx = 0;
    sim.targetX = targetX;
    sim.facing = targetX < sim.x ? 1 : -1;
    sim.cruiseFactor = 1.0;
    sim.exiting = false;
    sim.stayTimer = 45 + Math.random() * 40; // 45~85s 后再离开休息
    sim.idleTotalTime = 0;
    sim.manualSleep = false;
    sim.arrivedAction = 'sit';
    sim.state = 'walk';
    sim.framePhase = 0;
    sim.walkBlend = 1;
    setCatState('walk');
    setIsAway(false);
    setDelayDone(true);
  }, []);

  // 距页面打开约 2.5s 后首次散步入场（自动扣除错峰挂载已耗时，避免双重延迟）
  useEffect(() => {
    if (isHidden) return;
    const elapsed = typeof performance !== 'undefined' ? performance.now() : 0;
    const remainMs = Math.max(350, Math.round(2500 - elapsed));
    const timer = window.setTimeout(() => {
      enterFromEdge();
    }, remainMs);
    return () => {
      window.clearTimeout(timer);
      if (awayTimerRef.current !== null) {
        window.clearTimeout(awayTimerRef.current);
      }
    };
  }, [isHidden, enterFromEdge]);

  const scheduleReturn = useCallback(() => {
    if (awayTimerRef.current !== null) {
      window.clearTimeout(awayTimerRef.current);
    }
    const waitMs = (30 + Math.random() * 45) * 1000; // 离开屏幕休息 30~75s
    setIsAway(true);
    awayTimerRef.current = window.setTimeout(() => {
      awayTimerRef.current = null;
      enterFromEdge();
    }, waitMs);
  }, [enterFromEdge]);

  const spriteReady = loadedSkinId === skin.id;
  const isVisible = spriteReady && delayDone && !isAway && !isHidden;

  const setSimState = useCallback((next: CatState) => {
    const sim = simRef.current;
    if (sim.state !== next) {
      if (next === 'run') {
        void ensureClipLoaded('run');
      }
      sim.state = next;
      sim.framePhase = 0;
      sim.sitIdx = 0;
      sim.sitDisplayedIdx = 0;
      sim.sitTargetIdx = 0;
      sim.sitHoldTimer = 5.0 + Math.random() * 3.5;
      sim.sitSmileTimer = 0;
      sim.sitEnterTime = 0;
      sim.lastRunPushSeq = -1;
      sim.blinkElapsed = -1;
      if (next === 'idle' || next === 'sit' || next === 'happy' || next === 'sleep') {
        sim.vx = 0;
      }
      setCatState(next);
    }
  }, [ensureClipLoaded]);

  const showBubble = useCallback((text: string, durationMs = 2600) => {
    if (bubbleTimerRef.current !== null) {
      window.clearTimeout(bubbleTimerRef.current);
    }
    setBubble(text);
    bubbleTimerRef.current = window.setTimeout(() => {
      setBubble(null);
      bubbleTimerRef.current = null;
    }, durationMs);
  }, []);

  const spawnFx = useCallback((kind: 'heart' | 'sparkle' | 'zzz', count = 1) => {
    const newItems: FxParticle[] = [];
    for (let i = 0; i < count; i++) {
      fxIdRef.current += 1;
      const offsetX =
        kind === 'zzz' ? (Math.random() - 0.3) * 16 : (Math.random() - 0.5) * 52;
      newItems.push({ id: fxIdRef.current, kind, offsetX });
    }
    setFxList((prev) => [...prev.slice(-14), ...newItems]);
    const lifeMs = kind === 'zzz' ? 2300 : 1350;
    const ids = new Set(newItems.map((n) => n.id));
    window.setTimeout(() => {
      setFxList((prev) => prev.filter((item) => !ids.has(item.id)));
    }, lifeMs);
  }, []);

  const spawnDust = useCallback((x: number, facing: number) => {
    dustIdRef.current += 1;
    const id = dustIdRef.current;
    // facing=1 朝左时灰尘向右后方飘散；facing=-1 朝右时向左后方飘散
    const offset = facing === 1 ? 22 : -22;
    const dx = facing === 1 ? 22 + Math.random() * 14 : -(22 + Math.random() * 14);
    setDustList((prev) => [...prev.slice(-6), { id, x: x + offset, dx }]);
    window.setTimeout(() => {
      setDustList((prev) => prev.filter((d) => d.id !== id));
    }, 600);
  }, []);

  const triggerHappy = useCallback(
    (message?: string, heartCount = 4, durationSec = 2.4) => {
      const sim = simRef.current;
      sim.manualSleep = false;
      sim.idleTotalTime = 0;
      sim.happyTimer = durationSec;
      sim.vx = 0;
      setSimState('happy');
      spawnFx('heart', heartCount);
      spawnFx('sparkle', 2);

      if (message) {
        showBubble(message);
      } else {
        const pool =
          atmosphereRef.current !== 'off' && Math.random() < 0.45
            ? SEASON_MESSAGES[atmosphereRef.current]
            : DAILY_MESSAGES;
        showBubble(pickRandom(pool));
      }
    },
    [setSimState, spawnFx, showBubble]
  );

  useEffect(() => {
    return () => {
      if (bubbleTimerRef.current !== null) {
        window.clearTimeout(bubbleTimerRef.current);
      }
    };
  }, []);

  // 响应外部 /cat 指令召唤或远程摸摸（若在屏幕外休息则立刻召回）
  useEffect(() => {
    if (petSignal === lastPetSignalRef.current) return;
    lastPetSignalRef.current = petSignal;
    const needsEnter = !delayDone || isAway;
    if (awayTimerRef.current !== null) {
      window.clearTimeout(awayTimerRef.current);
      awayTimerRef.current = null;
    }
    const timer = window.setTimeout(() => {
      if (needsEnter) {
        enterFromEdge();
      }
      if (!isHidden) {
        simRef.current.exiting = false;
        simRef.current.stayTimer = Math.max(simRef.current.stayTimer, 55);
        if (!needsEnter) {
          triggerHappy('喵~ 你叫我呀！', 5);
        } else {
          showBubble('喵~ 我回来啦！');
        }
      }
    }, needsEnter ? 60 : 100);
    return () => window.clearTimeout(timer);
  }, [petSignal, delayDone, isAway, isHidden, enterFromEdge, triggerHappy, showBubble]);

  // 监听全局鼠标位置（仅在可见时绑定）
  useEffect(() => {
    if (!isVisible) return;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const sim = simRef.current;
      sim.mouseX = e.clientX;
      sim.mouseY = e.clientY;
      sim.lastMouseMoveTs = performance.now();
      sim.hasMouseMoved = true;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [isVisible]);

  // 关闭右键菜单
  useEffect(() => {
    if (!menuPos) return;
    const close = () => setMenuPos(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('.cat-menu')) {
        close();
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', close);
    };
  }, [menuPos]);

  // 核心 60fps 混合动画驱动：walk/idle 走 2D 骨骼实时驱动，sit/run/sleep/happy 走高帧率精灵图
  useEffect(() => {
    if (!isVisible) return;

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;

    const setModeVisibility = (mode: 'rig' | CatClipKey) => {
      if (lastModeRef.current === mode) return;
      lastModeRef.current = mode;
      const rigEl = rigRootRef.current;
      if (rigEl) {
        rigEl.style.visibility = mode === 'rig' ? 'visible' : 'hidden';
      }
      for (const k of CAT_CLIP_KEYS) {
        const el = layerRefs.current[k];
        if (el) {
          el.style.visibility = mode === k ? 'visible' : 'hidden';
        }
      }
    };

    const applyClipFrame = (clipKey: CatClipKey, frameIndex: number) => {
      // 若该精灵图尚未加载解码完成，触发按需加载并暂回退保持骨骼帧展示，绝不闪白
      if (!loadedClipsRef.current[clipKey]) {
        void ensureClipLoaded(clipKey);
        applyRigPose({
          mode: simRef.current.state === 'run' ? 'walk' : 'idle',
          walkPhase: simRef.current.framePhase,
          idleTime: simRef.current.idleTime,
          blinkOpacity: 0,
          sizeScale: sizePxRef.current / 120,
        });
        return;
      }
      const cfg = skinRef.current;
      const clip = cfg.clips[clipKey];
      const safeIdx = ((Math.floor(frameIndex) % clip.frames) + clip.frames) % clip.frames;
      setModeVisibility(clipKey);

      const key = `${clipKey}:${safeIdx}`;
      if (lastFrameKeyRef.current === key) return;
      lastFrameKeyRef.current = key;

      const activeEl = layerRefs.current[clipKey];
      if (activeEl) {
        if (!activeEl.style.backgroundImage) {
          activeEl.style.backgroundImage = `url("${clipUrlsRef.current[clipKey]}")`;
        }
        activeEl.style.backgroundPosition = getClipFramePosition(safeIdx, clip.cols, clip.rows);
      }
    };

    const applyRigPose = (opts: {
      mode: 'walk' | 'idle';
      walkPhase: number;
      idleTime: number;
      blinkOpacity: number;
      sizeScale: number;
    }) => {
      setModeVisibility('rig');
      const rigEl = rigRootRef.current;
      const fb = rigFarBackRef.current;
      const ff = rigFarFrontRef.current;
      const tl = rigTailRef.current;
      const bg = rigBodyGroupRef.current;
      const nb = rigNearBackRef.current;
      const nf = rigNearFrontRef.current;
      const bl = rigBlinkRef.current;
      if (!rigEl || !fb || !ff || !tl || !bg || !nb || !nf || !bl) return;

      if (opts.mode === 'walk') {
        const ph = opts.walkPhase;
        const w = simRef.current.walkBlend;
        // 严格猫科侧序四拍（LH→LF→RH→RF）：因为 u=0 是抬脚瞬间，所以使用 ph - offset！
        const pNB = calcLegPose(ph - 0.0); // 左后 (nearBack):  ph=0.00 抬起
        const pNF = calcLegPose(ph - 0.25); // 左前 (nearFront): ph=0.25 抬起（紧随左后落地避让）
        const pFB = calcLegPose(ph - 0.5); // 右后 (farBack):   ph=0.50 抬起
        const pFF = calcLegPose(ph - 0.75); // 右前 (farFront):  ph=0.75 抬起（紧随右后落地避让）

        const bobY = -Math.pow(Math.sin((ph - 0.13) * Math.PI * 2), 2) * 1.4 * opts.sizeScale * w;
        const tailAng = Math.sin(ph * Math.PI * 2) * 8.5 * w;
        const bodyTilt = Math.sin(ph * Math.PI * 4) * 0.85 * w;

        const lerp = (a: number, b: number) => a + (b - a) * w;
        rigEl.style.transform = `translate3d(0, ${bobY.toFixed(2)}px, 0)`;
        fb.style.transform = `rotate(${lerp(0, pFB.angleDeg).toFixed(2)}deg) scaleY(${lerp(1, pFB.scaleY).toFixed(3)})`;
        ff.style.transform = `rotate(${lerp(0, pFF.angleDeg).toFixed(2)}deg) scaleY(${lerp(1, pFF.scaleY).toFixed(3)})`;
        tl.style.transform = `rotate(${tailAng.toFixed(2)}deg)`;
        bg.style.transform = `rotate(${bodyTilt.toFixed(2)}deg)`;
        nb.style.transform = `rotate(${lerp(0, pNB.angleDeg).toFixed(2)}deg) scaleY(${lerp(1, pNB.scaleY).toFixed(3)})`;
        nf.style.transform = `rotate(${lerp(0, pNF.angleDeg).toFixed(2)}deg) scaleY(${lerp(1, pNF.scaleY).toFixed(3)})`;
      } else {
        // idle：四足稳稳站立，尾巴柔和慢摆 + 轻盈呼吸起伏
        const tailAng = Math.sin(opts.idleTime * 1.15) * 5.2;
        const breathe = Math.sin(opts.idleTime * 1.25);
        const bobY = breathe * 0.45 * opts.sizeScale;
        const bodySy = 1 - breathe * 0.009;

        rigEl.style.transform = 'translate3d(0, 0, 0)';
        fb.style.transform = 'rotate(0deg) scaleY(1)';
        ff.style.transform = 'rotate(0deg) scaleY(1)';
        tl.style.transform = `translate3d(0, ${bobY.toFixed(2)}px, 0) rotate(${tailAng.toFixed(2)}deg)`;
        bg.style.transform = `translate3d(0, ${bobY.toFixed(2)}px, 0) scaleY(${bodySy.toFixed(4)})`;
        nb.style.transform = 'rotate(0deg) scaleY(1)';
        nf.style.transform = 'rotate(0deg) scaleY(1)';
      }
      bl.style.opacity = opts.blinkOpacity.toFixed(2);
    };

    const setFacingImmediate = (nextFacing: number) => {
      const sim = simRef.current;
      if (sim.facing !== nextFacing) {
        sim.facing = nextFacing;
        sim.turnCooldown = 1.5;
      }
    };

    // 初始化首帧（统一由已解码的 7 层 2D 骨骼即时渲染）
    applyRigPose({
      mode: simRef.current.state === 'walk' ? 'walk' : 'idle',
      walkPhase: 0,
      idleTime: 0,
      blinkOpacity: 0,
      sizeScale: sizePxRef.current / 120,
    });

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.05);
      lastTime = now;

      const anchor = anchorRef.current;
      const flipEl = flipRef.current;
      const shadowEl = shadowRef.current;
      if (!anchor || !flipEl || !shadowEl) {
        rafId = requestAnimationFrame(step);
        return;
      }

      if (isPausedRef.current) {
        rafId = requestAnimationFrame(step);
        return;
      }

      const sim = simRef.current;
      const cfg = skinRef.current;
      const curSize = sizePxRef.current;
      const sizeScale = curSize / 120;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pad = Math.max(76, Math.round(curSize * 0.62));
      const minX = Math.max(pad, vw * 0.08);
      const maxX = Math.min(vw - pad, vw * 0.92);

      // 真实步幅耦合：walk 按 legLen * (sin26°+sin24°) / 0.75；run 按腾跃周期 1.05 * sizePx
      const walkStridePx = curSize * WALK_STRIDE_RATIO;
      const runStridePx = curSize * 1.05;

      const getRunLen = (): number => cfg.clips.run.frames;
      const getRunSeqIdx = (phase: number): number => {
        const len = getRunLen();
        return ((Math.floor(phase) % len) + len) % len;
      };

      // 基于实测四足跨度计算奔跑物理腾空弧线 + 蓄力压扁 + 蹬地拉伸
      const applyRunArcPhysics = (seqIdx: number) => {
        const runEl = layerRefs.current.run;
        if (!runEl) return;
        const spans = cfg.clips.run.legSpans;
        const pushIdx = cfg.clips.run.pushOffSeqIdx ?? -1;
        const span = spans ? spans[seqIdx % spans.length] : 115;
        const airT = smoothstep(115, 146, span);
        const liftY = -airT * 7.2 * sizeScale;

        let sx = 1;
        let sy = 1;
        if (seqIdx === pushIdx) {
          // 蜷缩蓄力蹬地压扁 + 触发微尘
          sx = 1.045;
          sy = 0.955;
          if (sim.lastRunPushSeq !== seqIdx) {
            sim.lastRunPushSeq = seqIdx;
            spawnDust(sim.x, sim.facing);
          }
        } else {
          if (seqIdx !== pushIdx) {
            sim.lastRunPushSeq = -1;
          }
          if (seqIdx === (pushIdx + 1) % getRunLen()) {
            // 蹬开腾空爆发拉伸
            sx = 0.975;
            sy = 1.028;
          } else if (airT > 0.4) {
            sx = 1.015;
            sy = 0.985;
          }
        }

        runEl.style.transformOrigin = 'center bottom';
        runEl.style.transform = `translate3d(0, ${liftY.toFixed(2)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
        shadowScaleX = 0.94 - airT * 0.22; // 0.94 -> 0.72
        shadowOpacity = 0.9 - airT * 0.38; // 0.90 -> 0.52
      };

      const clearRunTransform = () => {
        const runEl = layerRefs.current.run;
        if (runEl && runEl.style.transform) {
          runEl.style.transform = '';
        }
      };

      // 灵动丝滑的端坐头追踪：
      // - 鼠标活跃或刚停下 (< 4.5s) 时，按猫眼到光标的真实仰角连续平滑映射到 0..25
      // - 鼠标在另一侧超过死区时温柔转身面向光标，绝不背对乱抬
      // - 使用指数阻尼 + 帧切换滞回防抖，顺滑如真猫颈部运动
      const stepSmartSit = (allowGaze: boolean): { clip: CatClipKey; frame: number } => {
        const maxIdx = cfg.clips.sit.frames - 1;
        sim.sitEnterTime += dt;

        const trackingMouse =
          allowGaze &&
          sim.hasMouseMoved &&
          mouseIdleSec < 4.5;

        // 偶尔在未追踪且平视端坐时轻眯眼微笑 0.32s
        if (sim.sitSmileTimer > 0) {
          sim.sitSmileTimer = Math.max(0, sim.sitSmileTimer - dt);
          return { clip: 'sleep', frame: 0 };
        }
        if (!trackingMouse && sim.sitDisplayedIdx <= 2) {
          sim.sitSmileCooldown -= dt;
          if (sim.sitSmileCooldown <= 0) {
            sim.sitSmileTimer = 0.32;
            sim.sitSmileCooldown = 12 + Math.random() * 8;
            return { clip: 'sleep', frame: 0 };
          }
        }

        if (trackingMouse) {
          // 鼠标在另一侧较远处时，柔和转身面向鼠标（带 1.2s 冷却与 110px 死区防止左右抽动）
          if (sim.turnCooldown <= 0 && Math.abs(dxMouse) > 110) {
            const desiredFacing = dxMouse < 0 ? 1 : -1;
            if (sim.facing !== desiredFacing) {
              sim.facing = desiredFacing;
              sim.turnCooldown = 1.2;
            }
          }

          // 猫眼近似世界坐标（位于当前猫水平锚点前上方）
          const eyeX = sim.x + (sim.facing === 1 ? -curSize * 0.14 : curSize * 0.14);
          const eyeY = vh - curSize * 0.56;
          const dxEye = sim.mouseX - eyeX;
          const dyEye = eyeY - sim.mouseY; // 鼠标在眼睛上方为正

          // 计算真实仰角（水平分母下限 60px，避免鼠标正从头顶掠过时突变）
          const pitchDeg = (Math.atan2(dyEye, Math.max(Math.abs(dxEye), 60)) * 180) / Math.PI;
          const rawT = clamp((pitchDeg - 4) / 48, 0, 1); // 4° 平视 -> 52° 满格仰望
          const easedT = rawT * 0.8 + smoothstep(0, 1, rawT) * 0.2;
          sim.sitTargetIdx = easedT * maxIdx;
          sim.sitHoldTimer = 2.8;
        } else if (sim.sitHoldTimer > 0) {
          sim.sitHoldTimer = Math.max(0, sim.sitHoldTimer - dt);
        } else {
          // 鼠标静止后进入慵懒自主观景节奏
          const hasSeason = atmosphereRef.current !== 'off';
          if (sim.sitTargetIdx < 5) {
            const lookUpChance = hasSeason ? 0.55 : 0.32;
            if (Math.random() < lookUpChance) {
              sim.sitTargetIdx = maxIdx - Math.floor(Math.random() * 5);
              sim.sitHoldTimer = 2.8 + Math.random() * 2.2;
              if (hasSeason && sim.seasonChatterCooldown <= 0 && Math.random() < 0.25) {
                sim.seasonChatterCooldown = 45 + Math.random() * 25;
                showBubble(pickRandom(SEASON_MESSAGES[atmosphereRef.current as 'snow' | 'leaf' | 'cherry' | 'firefly']));
              }
            } else {
              sim.sitTargetIdx = 0;
              sim.sitHoldTimer = 5.0 + Math.random() * 4.0;
            }
          } else {
            sim.sitTargetIdx = 0;
            sim.sitHoldTimer = 5.5 + Math.random() * 4.5;
          }
        }

        // 指数阻尼平滑追踪：追踪鼠标时响应灵动柔顺，自主观景时更加慵懒缓慢
        const rate = trackingMouse ? 7.5 : 2.6;
        const alpha = 1 - Math.exp(-rate * dt);
        sim.sitIdx = clamp(sim.sitIdx + (sim.sitTargetIdx - sim.sitIdx) * alpha, 0, maxIdx);

        // 滞回防抖：离已显示帧超过 0.58 格才切下一帧，彻底消除临界点抖动
        const rounded = clamp(Math.round(sim.sitIdx), 0, maxIdx);
        if (Math.abs(sim.sitIdx - sim.sitDisplayedIdx) >= 0.58) {
          sim.sitDisplayedIdx = rounded;
        }
        return { clip: 'sit', frame: sim.sitDisplayedIdx };
      };

      // 自然柔和眨眼 opacity（0..1，约 0.22s 完整闭-开，间隔 4.8~8.5s 更舒缓）
      const stepRigBlinkOpacity = (): number => {
        if (sim.blinkElapsed >= 0) {
          sim.blinkElapsed += dt;
          const dur = 0.22;
          if (sim.blinkElapsed >= dur) {
            sim.blinkElapsed = -1;
            sim.blinkTimer = 4.8 + Math.random() * 3.7;
            return 0;
          }
          const t = sim.blinkElapsed / dur;
          return t < 0.35 ? t / 0.35 : t > 0.65 ? (1 - t) / 0.35 : 1;
        }
        sim.blinkTimer -= dt;
        if (sim.blinkTimer <= 0) {
          sim.blinkElapsed = 0;
        }
        return 0;
      };

      if (sim.strokeCooldown > 0) sim.strokeCooldown = Math.max(0, sim.strokeCooldown - dt);
      if (sim.chaseCooldown > 0) sim.chaseCooldown = Math.max(0, sim.chaseCooldown - dt);
      if (sim.turnCooldown > 0) sim.turnCooldown = Math.max(0, sim.turnCooldown - dt);
      if (sim.seasonChatterCooldown > 0) sim.seasonChatterCooldown = Math.max(0, sim.seasonChatterCooldown - dt);
      if (!sim.exiting && !sim.manualSleep && !sim.treatActive && !menuOpenRef.current) {
        sim.stayTimer -= dt;
      }

      const dxMouse = sim.mouseX - sim.x;
      const distMouse = Math.abs(dxMouse);
      const mouseNearBottom = sim.hasMouseMoved && sim.mouseY > vh - 150;
      const mouseIdleSec = sim.hasMouseMoved ? (now - sim.lastMouseMoveTs) / 1000 : 999;

      let targetVx = 0;
      let canMove = false;
      let shadowScaleX = 1;
      let shadowOpacity = 1;
      let renderMode: 'rig-walk' | 'rig-idle' | 'clip' = 'clip';
      let activeClip: CatClipKey = 'sit';
      let activeFrame = 0;

      // 右键菜单打开时安静端坐（零滑行）
      if (menuOpenRef.current) {
        if (sim.state === 'walk' || sim.state === 'run') {
          setSimState('sit');
        }
        sim.vx = 0;
        clearRunTransform();
        const res = stepSmartSit(false);
        activeClip = res.clip;
        activeFrame = res.frame;
        shadowScaleX = 0.78;
      } else if (sim.treatActive && sim.treatX !== null) {
        // 追逐小鱼干：远距腾跃奔跑，靠近 <= 105px 平滑收步为四足 walk，<= 22px 停稳开吃
        const target = clamp(sim.treatX, minX, maxX);
        const diff = target - sim.x;
        const absDiff = Math.abs(diff);

        if (absDiff <= 22) {
          sim.treatActive = false;
          sim.treatX = null;
          sim.vx = 0;
          clearRunTransform();
          setTreat(null);
          triggerHappy('啊呜！真香呀 🐟', 6, 2.6);
          activeClip = 'sleep';
          activeFrame = 0;
          shadowScaleX = 0.82;
        } else {
          canMove = true;
          const dir = diff > 0 ? 1 : -1;
          sim.facing = dir < 0 ? 1 : -1;
          const shouldWalk = absDiff <= 105;
          const desiredState: CatState = shouldWalk ? 'walk' : 'run';
          if (sim.state !== desiredState) {
            setSimState(desiredState);
          }
          targetVx = dir * (shouldWalk ? 48 * sizeScale : 164 * sizeScale);
          const effectiveSpeed = Math.max(Math.abs(sim.vx), Math.abs(targetVx) * 0.45);
          if (shouldWalk) {
            clearRunTransform();
            sim.framePhase = (sim.framePhase + (effectiveSpeed * dt) / walkStridePx) % 1;
            shadowScaleX = 0.94 + Math.cos(sim.framePhase * Math.PI * 2) * 0.025;
            shadowOpacity = 0.92;
            renderMode = 'rig-walk';
          } else {
            const len = getRunLen();
            sim.framePhase = (sim.framePhase + ((effectiveSpeed * dt) / runStridePx) * len) % len;
            const seqIdx = getRunSeqIdx(sim.framePhase);
            activeClip = 'run';
            activeFrame = seqIdx;
            applyRunArcPhysics(seqIdx);
          }
        }
      } else if (sim.state === 'happy') {
        sim.vx = 0;
        clearRunTransform();
        sim.happyTimer -= dt;
        activeClip = 'sleep';
        activeFrame = 0;
        shadowScaleX = 0.82;
        if (sim.happyTimer <= 0) {
          sim.stateTimer = 7 + Math.random() * 5;
          setSimState('sit');
        }
      } else if (sim.state === 'sleep') {
        sim.vx = 0;
        clearRunTransform();
        activeClip = 'sleep';
        activeFrame = 0;
        shadowScaleX = 0.84;
        shadowOpacity = 0.9;
        sim.zzzTimer -= dt;
        if (sim.zzzTimer <= 0) {
          spawnFx('zzz', 1);
          sim.zzzTimer = 2.1 + Math.random() * 0.9;
        }
        if (!sim.manualSleep && mouseNearBottom && distMouse < 150 && mouseIdleSec < 0.35) {
          sim.idleTotalTime = 0;
          sim.stateTimer = 4.5 + Math.random() * 2;
          setSimState('idle');
          showBubble('唔… 伸个懒腰~');
        }
      } else if (sim.exiting) {
        // 正在优雅散步离开屏幕去后台歇一会儿
        const diff = sim.targetX - sim.x;
        if (Math.abs(diff) <= 12) {
          sim.exiting = false;
          sim.vx = 0;
          scheduleReturn();
          rafId = requestAnimationFrame(step);
          return;
        }
        canMove = true;
        const dir = diff > 0 ? 1 : -1;
        sim.facing = dir < 0 ? 1 : -1;
        targetVx = dir * 48 * sizeScale;
        const effectiveSpeed = Math.max(Math.abs(sim.vx), Math.abs(targetVx) * 0.45);
        clearRunTransform();
        sim.framePhase = (sim.framePhase + (effectiveSpeed * dt) / walkStridePx) % 1;
        shadowScaleX = 0.94 + Math.cos(sim.framePhase * Math.PI * 2) * 0.025;
        shadowOpacity = 0.92;
        renderMode = 'rig-walk';
      } else if (sim.state === 'walk' || sim.state === 'run') {
        sim.idleTotalTime = 0;
        const diff = sim.targetX - sim.x;
        const absDiff = Math.abs(diff);

        // 奔跑接近目标 < 110px 时平滑切换到 60fps 四足 walk 收步刹车
        if (sim.state === 'run' && absDiff < 110) {
          clearRunTransform();
          sim.cruiseFactor = 1.05;
          setSimState('walk');
        }

        if (absDiff <= 8) {
          sim.x = sim.targetX;
          sim.vx = 0;
          clearRunTransform();
          sim.stateTimer =
            sim.arrivedAction === 'sit' ? 14 + Math.random() * 12 : 8 + Math.random() * 7;
          setSimState(sim.arrivedAction);
          if (sim.arrivedAction === 'idle') {
            renderMode = 'rig-idle';
            shadowScaleX = 0.94;
          } else {
            activeClip = 'sit';
            activeFrame = 0;
            shadowScaleX = 0.78;
          }
        } else {
          const dir = diff > 0 ? 1 : -1;
          sim.facing = dir < 0 ? 1 : -1;

          // 允许刚入场时从屏幕外走进来（只在实际已在场内并向外走时才防越界）
          const enteringFromLeft = sim.x < minX && dir > 0;
          const enteringFromRight = sim.x > maxX && dir < 0;
          if (!enteringFromLeft && sim.x <= minX && dir < 0) {
            sim.x = minX;
            sim.vx = 0;
            clearRunTransform();
            sim.facing = -1;
            sim.stateTimer = 14 + Math.random() * 10;
            setSimState('sit');
            activeClip = 'sit';
            activeFrame = 0;
            shadowScaleX = 0.78;
          } else if (!enteringFromRight && sim.x >= maxX && dir > 0) {
            sim.x = maxX;
            sim.vx = 0;
            clearRunTransform();
            sim.facing = 1;
            sim.stateTimer = 14 + Math.random() * 10;
            setSimState('sit');
            activeClip = 'sit';
            activeFrame = 0;
            shadowScaleX = 0.78;
          } else {
            canMove = true;
            const baseSpeed = sim.state === 'run' ? 156 : 46;
            targetVx = dir * baseSpeed * sim.cruiseFactor * sizeScale;
            const effectiveSpeed = Math.max(Math.abs(sim.vx), Math.abs(targetVx) * 0.45);
            if (sim.state === 'run') {
              const len = getRunLen();
              sim.framePhase = (sim.framePhase + ((effectiveSpeed * dt) / runStridePx) * len) % len;
              const seqIdx = getRunSeqIdx(sim.framePhase);
              activeClip = 'run';
              activeFrame = seqIdx;
              applyRunArcPhysics(seqIdx);
            } else {
              clearRunTransform();
              sim.framePhase = (sim.framePhase + (effectiveSpeed * dt) / walkStridePx) % 1;
              shadowScaleX = 0.94 + Math.cos(sim.framePhase * Math.PI * 2) * 0.025;
              shadowOpacity = 0.92;
              renderMode = 'rig-walk';
            }
          }
        }
      } else {
        // idle（60fps 慢摇尾呼吸眨眼）/ sit（沉稳自主仰望+呼吸+偶尔微笑）：绝对零滑行
        sim.vx = 0;
        clearRunTransform();
        if (sim.state === 'sit') {
          const res = stepSmartSit(true);
          activeClip = res.clip;
          activeFrame = res.frame;
          shadowScaleX = 0.78;
        } else {
          sim.idleTime += dt;
          shadowScaleX = 0.94;
          renderMode = 'rig-idle';
        }

        // 到点自然走离屏幕休息，不一直赖在页面中
        if (sim.stayTimer <= 0) {
          const exitLeft = sim.x < vw * 0.5;
          sim.exiting = true;
          sim.targetX = exitLeft ? -curSize - 24 : vw + curSize + 24;
          sim.facing = exitLeft ? 1 : -1;
          setSimState('walk');
          if (Math.random() < 0.45) {
            showBubble(pickRandom(AWAY_MESSAGES));
          }
        } else {
          // 极克制的鼠标底部陪坐（冷却 30s，只用悠闲散步走过来，不惊吓狂奔）
          const sitReady = sim.state !== 'sit' || sim.sitEnterTime > 10;
          if (
            sitReady &&
            mouseNearBottom &&
            mouseIdleSec < 0.8 &&
            distMouse >= 240 &&
            distMouse <= 480 &&
            sim.chaseCooldown <= 0
          ) {
            sim.chaseCooldown = 30;
            sim.idleTotalTime = 0;
            const offset = dxMouse > 0 ? -56 : 56;
            sim.targetX = clamp(sim.mouseX + offset, minX, maxX);
            sim.cruiseFactor = 1.02;
            sim.arrivedAction = 'sit';
            sim.facing = sim.targetX < sim.x ? 1 : -1;
            setSimState('walk');
          } else {
            if (
              sim.state === 'idle' &&
              sim.hasMouseMoved &&
              sim.turnCooldown <= 0 &&
              distMouse < 220 &&
              Math.abs(dxMouse) > 80 &&
              mouseIdleSec < 2.2
            ) {
              setFacingImmediate(dxMouse < 0 ? 1 : -1);
            }

            sim.stateTimer -= dt;
            sim.idleTotalTime += dt;

            // 慵懒自然作息：45s 先坐下歇息，75s 再打盹入睡
            if (sim.idleTotalTime >= 45 && sim.state === 'idle') {
              sim.stateTimer = 24;
              setSimState('sit');
            } else if (sim.idleTotalTime >= 75 && sim.state === 'sit') {
              sim.zzzTimer = 0.8;
              setSimState('sleep');
              showBubble('有点困了呢… zZz');
            } else if (sim.stateTimer <= 0) {
              const roll = Math.random();
              if (sim.state === 'idle' && roll < 0.6) {
                sim.stateTimer = 14 + Math.random() * 12;
                setSimState('sit');
              } else {
                const nextTarget = pickPreferredX(minX, maxX, sim.x, 180);
                const distToTarget = Math.abs(nextTarget - sim.x);
                // 88% 悠闲散步，仅 12% 长距离轻轻小跑
                const shouldRun = distToTarget >= 360 && roll > 0.88;
                sim.targetX = nextTarget;
                sim.cruiseFactor = shouldRun ? 0.96 : 0.96 + Math.random() * 0.14;
                sim.arrivedAction = Math.random() < 0.76 ? 'sit' : 'idle';
                sim.facing = nextTarget < sim.x ? 1 : -1;
                setSimState(shouldRun ? 'run' : 'walk');
              }
            }
          }
        }
      }

      // 仅在移动态积分水平位移；入场/离场时不夹死在 minX..maxX
      if (canMove) {
        const velAlpha = 1 - Math.exp(-9 * dt);
        sim.vx += (targetVx - sim.vx) * velAlpha;
        if (Math.abs(sim.vx) > 0.5) {
          const nextX = sim.x + sim.vx * dt;
          sim.x = sim.exiting
            ? nextX
            : clamp(nextX, Math.min(sim.x, minX - 24), Math.max(sim.x, maxX + 120));
        }
      } else {
        sim.vx = 0;
      }

      if (renderMode === 'rig-walk') {
        sim.walkBlend = Math.min(1, sim.walkBlend + dt / 0.18);
        applyRigPose({
          mode: 'walk',
          walkPhase: sim.framePhase,
          idleTime: sim.idleTime,
          blinkOpacity: stepRigBlinkOpacity(),
          sizeScale,
        });
      } else if (renderMode === 'rig-idle') {
        sim.walkBlend = Math.max(0, sim.walkBlend - dt / 0.18);
        applyRigPose({
          mode: 'idle',
          walkPhase: 0,
          idleTime: sim.idleTime,
          blinkOpacity: stepRigBlinkOpacity(),
          sizeScale,
        });
      } else {
        sim.walkBlend = 0;
        applyClipFrame(activeClip, activeFrame);
      }

      anchor.style.transform = `translate3d(${sim.x.toFixed(1)}px, 0, 0)`;
      flipEl.style.transform = `scaleX(${sim.facing})`;
      shadowEl.style.transform = `scaleX(${shadowScaleX.toFixed(3)})`;
      shadowEl.style.opacity = shadowOpacity.toFixed(2);

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isVisible, setSimState, spawnFx, spawnDust, showBubble, triggerHappy, scheduleReturn, ensureClipLoaded]);

  // 单击摸摸头（3 秒内连点 ≥ 3 次触发撒娇彩蛋）
  const handleCatClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (menuPos) {
        setMenuPos(null);
        return;
      }
      const now = performance.now();
      const combo = petComboRef.current;
      if (now - combo.lastTs < 3000) {
        combo.count += 1;
      } else {
        combo.count = 1;
      }
      combo.lastTs = now;

      if (combo.count >= 3) {
        combo.count = 0;
        triggerHappy(pickRandom(SPOIL_MESSAGES), 7, 2.8);
      } else {
        triggerHappy();
      }
      simRef.current.exiting = false;
      simRef.current.stayTimer = Math.max(simRef.current.stayTimer, 45);
    },
    [menuPos, triggerHappy]
  );

  // 悬停轻抚触发呼噜
  const handleCatPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const sim = simRef.current;
      if (sim.strokeCooldown > 0 || sim.state === 'happy' || sim.state === 'sleep' || sim.treatActive) {
        sim.lastStrokeX = e.clientX;
        sim.lastStrokeY = e.clientY;
        return;
      }
      if (sim.lastStrokeX !== 0 || sim.lastStrokeY !== 0) {
        const d = Math.hypot(e.clientX - sim.lastStrokeX, e.clientY - sim.lastStrokeY);
        if (d < 64) {
          sim.strokeAccum += d;
        }
      }
      sim.lastStrokeX = e.clientX;
      sim.lastStrokeY = e.clientY;

      if (sim.strokeAccum >= 110) {
        sim.strokeAccum = 0;
        sim.strokeCooldown = 5.5;
        triggerHappy('呼噜~ 好舒服', 3);
      }
    },
    [triggerHappy]
  );

  const handleCatPointerLeave = useCallback(() => {
    simRef.current.strokeAccum = 0;
    simRef.current.lastStrokeX = 0;
    simRef.current.lastStrokeY = 0;
  }, []);

  // 右键打开迷你互动菜单（顺带按需预热奔跑精灵图）
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    void ensureClipLoaded('run');
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const menuW = 204;
    const menuH = CAT_SKINS.length > 1 ? 372 : 312;
    const x = clamp(e.clientX - menuW / 2, 12, vw - menuW - 12);
    const y = clamp(e.clientY - menuH - 16, 12, vh - menuH - 16);
    setMenuPos({ x, y });
  }, [ensureClipLoaded]);

  // 投喂小鱼干：落在前方地面，小猫立刻奔跑过来接住
  const handleFeedFish = useCallback(() => {
    setMenuPos(null);
    void ensureClipLoaded('run');
    const sim = simRef.current;
    const vw = window.innerWidth;
    const minX = Math.max(88, vw * 0.1);
    const maxX = Math.min(vw - 88, vw * 0.9);
    const preferredOffset = (Math.random() < 0.5 ? -1 : 1) * (240 + Math.random() * 140);
    let dropX = clamp(sim.x + preferredOffset, minX, maxX);
    if (Math.abs(dropX - sim.x) < 160) {
      dropX = sim.x > vw * 0.5 ? clamp(sim.x - 280, minX, maxX) : clamp(sim.x + 280, minX, maxX);
    }

    treatIdRef.current += 1;
    setTreat({ id: treatIdRef.current, x: dropX });
    sim.manualSleep = false;
    sim.exiting = false;
    sim.stayTimer = Math.max(sim.stayTimer, 45);
    sim.idleTotalTime = 0;
    sim.treatX = dropX;
    sim.treatActive = true;
    showBubble('咦！有小鱼干！', 1600);
  }, [showBubble, ensureClipLoaded]);

  // 右键点播动作
  const handleQuickAction = useCallback(
    (action: 'walk' | 'run' | 'sit' | 'sleep') => {
      setMenuPos(null);
      if (action === 'run') {
        void ensureClipLoaded('run');
      }
      const sim = simRef.current;
      const vw = window.innerWidth;
      const minX = Math.max(88, vw * 0.1);
      const maxX = Math.min(vw - 88, vw * 0.9);

      sim.treatActive = false;
      sim.treatX = null;
      setTreat(null);
      sim.idleTotalTime = 0;

      if (action === 'sleep') {
        sim.manualSleep = true;
        sim.vx = 0;
        sim.zzzTimer = 0.5;
        setSimState('sleep');
        showBubble('晚安喵… zZz');
        return;
      }

      sim.exiting = false;
      sim.stayTimer = Math.max(sim.stayTimer, 45);
      sim.manualSleep = false;
      if (action === 'sit') {
        sim.vx = 0;
        sim.stateTimer = 18;
        setSimState('sit');
        showBubble('乖乖坐好啦~');
        return;
      }

      const minDist = action === 'run' ? 280 : 190;
      const nextTarget = pickPreferredX(minX, maxX, sim.x, minDist);
      sim.targetX = nextTarget;
      sim.cruiseFactor = action === 'run' ? 1.02 : 1.05;
      sim.arrivedAction = 'sit';
      sim.facing = nextTarget < sim.x ? 1 : -1;
      setSimState(action);
      if (action === 'run') {
        showBubble('冲鸭~');
      }
    },
    [setSimState, showBubble, ensureClipLoaded]
  );

  const handleOpenAbout = useCallback(() => {
    setMenuPos(null);
    window.open('/me/index.html', '_blank');
  }, []);

  const handleSendOut = useCallback(() => {
    setMenuPos(null);
    const sim = simRef.current;
    const vw = window.innerWidth;
    const curSize = sizePxRef.current;
    const exitLeft = sim.x < vw * 0.5;
    sim.treatActive = false;
    sim.treatX = null;
    setTreat(null);
    sim.manualSleep = false;
    sim.exiting = true;
    sim.targetX = exitLeft ? -curSize - 24 : vw + curSize + 24;
    sim.facing = exitLeft ? 1 : -1;
    setSimState('walk');
    showBubble(pickRandom(AWAY_MESSAGES));
  }, [setSimState, showBubble]);

  const handleHideCat = useCallback(() => {
    setMenuPos(null);
    onHide?.();
  }, [onHide]);

  if (!isVisible) {
    return null;
  }

  const pivots = skin.rig.pivotsPct;

  return (
    <>
      <div
        className="cat-container"
        data-paused={isPaused || isDimmed ? 'true' : undefined}
        style={{ opacity: isDimmed ? 0 : 1 }}
      >
        {/* 奔跑蹬地小微尘粒子 */}
        {dustList.map((d) => (
          <span
            key={d.id}
            className="cat-dust"
            style={
              {
                left: `${d.x.toFixed(1)}px`,
                '--dx': `${d.dx.toFixed(1)}px`,
              } as React.CSSProperties
            }
            aria-hidden="true"
          />
        ))}

        {/* 投喂到地面的小鱼干 */}
        {treat && (
          <div
            key={treat.id}
            className="cat-treat-drop"
            style={{ left: `${treat.x.toFixed(1)}px` }}
            aria-hidden="true"
          >
            🐟
          </div>
        )}

        <div ref={anchorRef} className="cat-anchor">
          {/* 落地柔焦椭圆阴影 */}
          <div
            ref={shadowRef}
            className="cat-ground-shadow"
            style={{
              width: `${Math.round(sizePx * 0.6)}px`,
              marginLeft: `${-Math.round(sizePx * 0.3)}px`,
            }}
          />

          {/* 对话微气泡（正向不随朝向镜像） */}
          {bubble && (
            <div
              className="cat-speech-bubble acrylic-tooltip text-white/95"
              style={{ bottom: `${Math.round(sizePx * 0.9)}px` }}
            >
              {bubble}
            </div>
          )}

          {/* 飘浮粒子层（爱心 / 星光 / zZz） */}
          {fxList.length > 0 && (
            <div className="cat-fx-layer" style={{ bottom: `${Math.round(sizePx * 0.76)}px` }}>
              {fxList.map((fx) => {
                if (fx.kind === 'heart') {
                  return (
                    <span
                      key={fx.id}
                      className="cat-heart"
                      style={{ '--hx': `${fx.offsetX.toFixed(1)}px` } as React.CSSProperties}
                    >
                      ♥
                    </span>
                  );
                }
                if (fx.kind === 'sparkle') {
                  return (
                    <span
                      key={fx.id}
                      className="cat-sparkle"
                      style={{ '--hx': `${fx.offsetX.toFixed(1)}px` } as React.CSSProperties}
                    >
                      ✦
                    </span>
                  );
                }
                return (
                  <span
                    key={fx.id}
                    className="cat-zzz"
                    style={{ left: `${(10 + fx.offsetX).toFixed(1)}px` }}
                  >
                    Z
                  </span>
                );
              })}
            </div>
          )}

          {/* 交互本体：混合 2D 骨骼（walk/idle 60fps）+ 精灵图（sit/run/sleep/happy） */}
          <div
            className="cat-hitbox"
            data-interactive="true"
            data-cat-interactive="true"
            onClick={handleCatClick}
            onPointerMove={handleCatPointerMove}
            onPointerLeave={handleCatPointerLeave}
            onContextMenu={handleContextMenu}
            style={{
              width: `${sizePx}px`,
              height: `${sizePx}px`,
              marginLeft: `${-sizePx / 2}px`,
              bottom: `${bottomOffsetPx}px`,
              pointerEvents: isDimmed ? 'none' : 'auto',
            }}
            title={`点我摸摸头 · 右键互动（${skin.name}）`}
          >
            <div ref={flipRef} className="cat-sprite-flip">
              <div className="cat-sprite-motion" data-state={catState}>
                {/* 7 层 2D 骨骼（60fps 四足交替迈步 + 摇尾呼吸眨眼） */}
                <div ref={rigRootRef} className="cat-rig-layer" aria-hidden="true">
                  <img
                    ref={rigFarBackRef}
                    src={rigUrls.farBackLeg}
                    alt=""
                    draggable={false}
                    decoding="async"
                    className="cat-rig-part"
                    style={{ transformOrigin: `${pivots.farBackLeg.x}% ${pivots.farBackLeg.y}%` }}
                  />
                  <img
                    ref={rigFarFrontRef}
                    src={rigUrls.farFrontLeg}
                    alt=""
                    draggable={false}
                    decoding="async"
                    className="cat-rig-part"
                    style={{ transformOrigin: `${pivots.farFrontLeg.x}% ${pivots.farFrontLeg.y}%` }}
                  />
                  <img
                    ref={rigTailRef}
                    src={rigUrls.tail}
                    alt=""
                    draggable={false}
                    decoding="async"
                    className="cat-rig-part"
                    style={{ transformOrigin: `${pivots.tail.x}% ${pivots.tail.y}%` }}
                  />
                  <div
                    ref={rigBodyGroupRef}
                    className="cat-rig-part"
                    style={{ transformOrigin: `${pivots.body.x}% ${pivots.body.y}%` }}
                  >
                    <img
                      src={rigUrls.body}
                      alt=""
                      draggable={false}
                      decoding="async"
                      className="cat-rig-part"
                    />
                    <img
                      ref={rigBlinkRef}
                      src={rigUrls.blinkEyes}
                      alt=""
                      draggable={false}
                      decoding="async"
                      className="cat-rig-part cat-rig-blink"
                    />
                  </div>
                  <img
                    ref={rigNearBackRef}
                    src={rigUrls.nearBackLeg}
                    alt=""
                    draggable={false}
                    decoding="async"
                    className="cat-rig-part"
                    style={{ transformOrigin: `${pivots.nearBackLeg.x}% ${pivots.nearBackLeg.y}%` }}
                  />
                  <img
                    ref={rigNearFrontRef}
                    src={rigUrls.nearFrontLeg}
                    alt=""
                    draggable={false}
                    decoding="async"
                    className="cat-rig-part"
                    style={{ transformOrigin: `${pivots.nearFrontLeg.x}% ${pivots.nearFrontLeg.y}%` }}
                  />
                </div>

                {/* 3 层闲时预热精灵图（sit / run / sleep；由预加载器解码完成后按需挂载 backgroundImage） */}
                {CAT_CLIP_KEYS.map((clipKey) => {
                  const clip = skin.clips[clipKey];
                  return (
                    <div
                      key={`${skin.id}-${clipKey}`}
                      ref={(el) => {
                        layerRefs.current[clipKey] = el;
                      }}
                      className="cat-sprite-layer"
                      style={{
                        backgroundSize: `${clip.cols * 100}% ${clip.rows * 100}%`,
                        backgroundPosition: getClipFramePosition(0, clip.cols, clip.rows),
                      }}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 右键迷你宠物菜单 */}
      {menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="cat-menu acrylic-elevated text-slate-800 dark:text-slate-100 text-xs shadow-2xl"
            data-interactive="true"
            data-cat-interactive="true"
            style={{ left: menuPos.x, top: menuPos.y }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div className="px-2 pt-1.5 pb-2 border-b border-slate-900/[0.07] dark:border-white/[0.08]">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5 px-0.5">
                {skin.name} · 点播动作
              </div>
              <div className="grid grid-cols-4 gap-1">
                {QUICK_ACTIONS.map((act) => {
                  const active = catState === act.id;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => handleQuickAction(act.id)}
                      className={`py-1.5 rounded-lg flex flex-col items-center gap-0.5 text-[11px] transition-colors cursor-pointer ${
                        active
                          ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300 font-medium'
                          : 'hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      <i className={`${act.icon} text-[11px]`} />
                      <span>{act.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="px-2 py-2 border-b border-slate-900/[0.07] dark:border-white/[0.08]">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5 px-0.5">
                体型大小
              </div>
              <div className="grid grid-cols-3 gap-1">
                {CAT_SIZE_OPTIONS.map((opt) => {
                  const active = sizeKey === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setSizeKey(opt.key)}
                      className={`py-1 rounded-lg text-[11px] transition-colors cursor-pointer ${
                        active
                          ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300 font-medium'
                          : 'hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {CAT_SKINS.length > 1 && (
              <div className="px-2 py-2 border-b border-slate-900/[0.07] dark:border-white/[0.08]">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5 px-0.5">
                  切换猫咪
                </div>
                <div className="flex flex-wrap gap-1">
                  {CAT_SKINS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setSkinId(s.id);
                        showBubble(`${s.name}报到喵~`);
                      }}
                      className={`px-2 py-1 rounded-lg text-[11px] cursor-pointer ${
                        skinId === s.id
                          ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300 font-medium'
                          : 'hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-1 flex flex-col gap-0.5">
              <button
                type="button"
                onClick={handleFeedFish}
                className="w-full px-2.5 py-2 rounded-lg text-left flex items-center gap-2 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <span>🐟</span>
                <span>投喂小鱼干（追逐）</span>
              </button>

              <button
                type="button"
                onClick={handleOpenAbout}
                className="w-full px-2.5 py-2 rounded-lg text-left flex items-center gap-2 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <i className="fa-solid fa-user-astronaut text-teal-500 w-3.5 text-center" />
                <span>关于作者 (/me)</span>
              </button>

              <button
                type="button"
                onClick={handleSendOut}
                className="w-full px-2.5 py-2 rounded-lg text-left flex items-center gap-2 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <i className="fa-solid fa-door-open text-amber-500 w-3.5 text-center" />
                <span>去溜达会儿（稍后回来）</span>
              </button>

              <button
                type="button"
                onClick={handleHideCat}
                className="w-full px-2.5 py-2 rounded-lg text-left flex items-center gap-2 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
              >
                <i className="fa-regular fa-eye-slash w-3.5 text-center" />
                <span>暂时藏起来</span>
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
});
