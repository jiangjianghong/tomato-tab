import { useState, useEffect, useRef, useCallback, memo } from 'react';
import { createPortal } from 'react-dom';
import './AnimatedCat.css';

export type CatState = 'walk' | 'idle' | 'curious' | 'happy' | 'sleep';
export type CatCoat = 'black' | 'orange' | 'cream' | 'grey' | 'monet';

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
  kind: 'heart' | 'zzz' | 'fish';
  offsetX: number;
}

const COAT_STORAGE_KEY = 'tomato-cat-coat';
const COAT_OPTIONS: Array<{ id: CatCoat; label: string; swatch: string }> = [
  { id: 'black', label: '小黑', swatch: '#181b24' },
  { id: 'orange', label: '大橘', swatch: '#e68a3e' },
  { id: 'cream', label: '奶油', swatch: '#f3ede4' },
  { id: 'grey', label: '蓝猫', swatch: '#64748b' },
  { id: 'monet', label: '莫奈', swatch: 'rgb(var(--monet-accent-rgb, 139, 92, 246))' },
];

const DAILY_MESSAGES = [
  '喵呜~',
  '呼噜呼噜...',
  '摸头最舒服了 ✨',
  '今天也要加油哦',
  '陪你一起工作~',
  '喝口水歇一歇吧',
];

const SEASON_MESSAGES: Record<'snow' | 'leaf' | 'cherry' | 'firefly', string[]> = {
  snow: ['下雪啦，窝在一起吧 ❄️', '爪子有点冰冰的~'],
  cherry: ['花瓣落在鼻子上了 🌸', '春风真软呀'],
  leaf: ['想追着落叶跑 🍂', '秋天适合打盹'],
  firefly: ['抓住一只小萤火虫 ✨', '夏夜好安静呀'],
};

function readStoredCoat(): CatCoat {
  try {
    const val = window.localStorage.getItem(COAT_STORAGE_KEY);
    if (val === 'black' || val === 'orange' || val === 'cream' || val === 'grey' || val === 'monet') {
      return val;
    }
  } catch {
    // ignore
  }
  return 'black';
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export const AnimatedCat = memo(function AnimatedCatComponent({
  isPaused = false,
  isDimmed = false,
  atmosphereKind = 'off',
  isHidden = false,
  onHide,
  petSignal = 0,
}: AnimatedCatProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [coat, setCoat] = useState<CatCoat>(readStoredCoat);
  const [catState, setCatState] = useState<CatState>('walk');
  const [isBlinking, setIsBlinking] = useState(false);
  const [bubble, setBubble] = useState<string | null>(null);
  const [fxList, setFxList] = useState<FxParticle[]>([]);
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);

  const anchorRef = useRef<HTMLDivElement>(null);
  const catBodyRef = useRef<HTMLDivElement>(null);
  const bubbleTimerRef = useRef<number | null>(null);
  const fxIdRef = useRef(0);
  const lastPetSignalRef = useRef(petSignal);

  // 物理与状态机 Refs（避免逐帧 React 重渲染）
  const simRef = useRef({
    x: typeof window !== 'undefined' ? window.innerWidth + 80 : 1200,
    facing: 1, // 1: 朝左（原始轮廓）, -1: 朝右（水平镜像）
    targetX: typeof window !== 'undefined' ? window.innerWidth * 0.72 : 800,
    speed: 44,
    state: 'walk' as CatState,
    stateTimer: 0,
    idleTotalTime: 0,
    happyTimer: 0,
    zzzTimer: 2.0,
    blinkTimer: 3.2,
    blinkActiveTimer: 0,
    eyeX: 0,
    eyeY: 0,
    strokeAccum: 0,
    lastStrokeX: 0,
    lastStrokeY: 0,
    strokeCooldown: 0,
    mouseX: typeof window !== 'undefined' ? window.innerWidth / 2 : 500,
    mouseY: typeof window !== 'undefined' ? window.innerHeight / 2 : 300,
    lastMouseMoveTs: 0,
    hasMouseMoved: false,
    manualSleep: false,
  });

  const isPausedRef = useRef(isPaused || isDimmed);
  const atmosphereRef = useRef(atmosphereKind);
  const menuOpenRef = useRef(false);

  useEffect(() => {
    isPausedRef.current = isPaused || isDimmed;
  }, [isPaused, isDimmed]);

  useEffect(() => {
    atmosphereRef.current = atmosphereKind;
  }, [atmosphereKind]);

  useEffect(() => {
    menuOpenRef.current = Boolean(menuPos);
  }, [menuPos]);

  const setSimState = useCallback((next: CatState) => {
    if (simRef.current.state !== next) {
      simRef.current.state = next;
      setCatState(next);
    }
  }, []);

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

  const spawnFx = useCallback((kind: 'heart' | 'zzz' | 'fish', count = 1) => {
    const newItems: FxParticle[] = [];
    for (let i = 0; i < count; i++) {
      fxIdRef.current += 1;
      const offsetX =
        kind === 'heart'
          ? (Math.random() - 0.5) * 44
          : kind === 'zzz'
            ? (Math.random() - 0.3) * 14
            : 0;
      newItems.push({ id: fxIdRef.current, kind, offsetX });
    }
    setFxList((prev) => [...prev.slice(-12), ...newItems]);
    const lifeMs = kind === 'zzz' ? 2300 : kind === 'fish' ? 1050 : 1350;
    const ids = new Set(newItems.map((n) => n.id));
    window.setTimeout(() => {
      setFxList((prev) => prev.filter((item) => !ids.has(item.id)));
    }, lifeMs);
  }, []);

  const triggerHappy = useCallback(
    (message?: string, heartCount = 4) => {
      const sim = simRef.current;
      sim.manualSleep = false;
      sim.idleTotalTime = 0;
      sim.happyTimer = 2.6;
      setSimState('happy');
      spawnFx('heart', heartCount);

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

  // 首次延迟 3.5s 优雅入场
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const sim = simRef.current;
      sim.x = window.innerWidth + 80;
      sim.targetX = window.innerWidth * (0.64 + Math.random() * 0.18);
      sim.facing = 1;
      sim.state = 'walk';
      setCatState('walk');
      setIsVisible(true);
    }, 3500);

    return () => window.clearTimeout(timer);
  }, []);

  // 持久化毛色
  useEffect(() => {
    try {
      window.localStorage.setItem(COAT_STORAGE_KEY, coat);
    } catch {
      // ignore
    }
  }, [coat]);

  // 清理气泡定时器
  useEffect(() => {
    return () => {
      if (bubbleTimerRef.current !== null) {
        window.clearTimeout(bubbleTimerRef.current);
      }
    };
  }, []);

  // 响应外部 /cat 指令召唤或远程摸摸
  useEffect(() => {
    if (petSignal === lastPetSignalRef.current) return;
    lastPetSignalRef.current = petSignal;
    const needsShow = !isVisible;
    if (needsShow) {
      const sim = simRef.current;
      sim.x = window.innerWidth + 60;
      sim.targetX = window.innerWidth * 0.72;
      sim.facing = 1;
    }
    const timer = window.setTimeout(() => {
      if (needsShow) {
        setIsVisible(true);
      }
      if (!isHidden) {
        triggerHappy('喵~ 你叫我呀！', 5);
      }
    }, needsShow ? 40 : 120);
    return () => window.clearTimeout(timer);
  }, [petSignal, isHidden, isVisible, triggerHappy]);

  // 监听全局鼠标位置（用于眼球追踪与近距感知）
  useEffect(() => {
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
  }, []);

  // 关闭右键菜单（点击外部或 Esc）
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

  // 核心 RAF 行为状态机 + 实时眼球追踪
  useEffect(() => {
    if (!isVisible || isHidden) return;

    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.05);
      lastTime = now;

      const anchor = anchorRef.current;
      const body = catBodyRef.current;
      if (!anchor || !body) {
        rafId = requestAnimationFrame(step);
        return;
      }

      if (isPausedRef.current) {
        rafId = requestAnimationFrame(step);
        return;
      }

      const sim = simRef.current;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const minX = Math.max(72, vw * 0.1);
      const maxX = Math.min(vw - 72, vw * 0.9);

      if (sim.strokeCooldown > 0) {
        sim.strokeCooldown = Math.max(0, sim.strokeCooldown - dt);
      }

      // 与鼠标的距离
      const catFaceX = sim.x;
      const catFaceY = vh - 46;
      const dxMouse = sim.mouseX - catFaceX;
      const dyMouse = sim.mouseY - catFaceY;
      const distMouse = Math.hypot(dxMouse, dyMouse);
      const mouseIdleSec = sim.hasMouseMoved ? (now - sim.lastMouseMoveTs) / 1000 : 999;

      // 眨眼状态机
      sim.blinkTimer -= dt;
      if (sim.blinkTimer <= 0 && sim.blinkActiveTimer <= 0) {
        sim.blinkActiveTimer = 0.13;
        setIsBlinking(true);
        sim.blinkTimer = 2.6 + Math.random() * 3.8;
      } else if (sim.blinkActiveTimer > 0) {
        sim.blinkActiveTimer -= dt;
        if (sim.blinkActiveTimer <= 0) {
          setIsBlinking(false);
        }
      }

      // 菜单打开时安安静静坐着陪用户挑
      if (menuOpenRef.current) {
        if (sim.state === 'walk') {
          setSimState('idle');
        }
      } else if (sim.state === 'happy') {
        sim.happyTimer -= dt;
        if (sim.happyTimer <= 0) {
          sim.stateTimer = 4 + Math.random() * 4;
          setSimState('idle');
        }
      } else if (sim.state === 'sleep') {
        sim.zzzTimer -= dt;
        if (sim.zzzTimer <= 0) {
          spawnFx('zzz', 1);
          sim.zzzTimer = 2.1 + Math.random() * 0.8;
        }
        // 非手动强睡时，鼠标靠很近且有动作则温柔醒来
        if (!sim.manualSleep && distMouse < 140 && mouseIdleSec < 0.4) {
          sim.idleTotalTime = 0;
          sim.stateTimer = 4.5;
          setSimState('curious');
          showBubble('唔…睡醒啦');
        }
      } else {
        // 近距鼠标好奇感知
        const isMouseNear = sim.hasMouseMoved && distMouse < 220 && mouseIdleSec < 2.2;
        if (isMouseNear) {
          sim.idleTotalTime = 0;
          if (Math.abs(dxMouse) > 52) {
            sim.facing = dxMouse < 0 ? 1 : -1;
          }
          if (sim.state !== 'curious') {
            setSimState('curious');
          }
        } else if (sim.state === 'curious') {
          sim.stateTimer = 3.5 + Math.random() * 3.5;
          setSimState('idle');
        } else if (sim.state === 'walk') {
          sim.idleTotalTime = 0;
          const diff = sim.targetX - sim.x;
          if (Math.abs(diff) <= 4) {
            sim.x = sim.targetX;
            sim.stateTimer = 4 + Math.random() * 5;
            setSimState('idle');
          } else {
            const dir = diff > 0 ? 1 : -1;
            sim.facing = dir < 0 ? 1 : -1;
            sim.x += dir * sim.speed * dt;
            if (sim.x <= minX && dir < 0) {
              sim.x = minX;
              sim.facing = -1;
              sim.stateTimer = 3.5 + Math.random() * 3;
              setSimState('idle');
            } else if (sim.x >= maxX && dir > 0) {
              sim.x = maxX;
              sim.facing = 1;
              sim.stateTimer = 3.5 + Math.random() * 3;
              setSimState('idle');
            }
          }
        } else if (sim.state === 'idle') {
          sim.stateTimer -= dt;
          sim.idleTotalTime += dt;

          // 静默 35 秒自动蜷缩打盹
          if (sim.idleTotalTime >= 35) {
            sim.zzzTimer = 0.8;
            setSimState('sleep');
          } else if (sim.stateTimer <= 0) {
            // 随机选择新目标散步，避免反复原地踏步
            let nextTarget = minX + Math.random() * Math.max(80, maxX - minX);
            if (Math.abs(nextTarget - sim.x) < 120) {
              nextTarget =
                sim.x > vw * 0.5
                  ? clamp(sim.x - (180 + Math.random() * 180), minX, maxX)
                  : clamp(sim.x + (180 + Math.random() * 180), minX, maxX);
            }
            sim.targetX = nextTarget;
            sim.speed = 36 + Math.random() * 20;
            sim.facing = nextTarget < sim.x ? 1 : -1;
            setSimState('walk');
          }
        }
      }

      // 计算眼球追踪目标向量（镜像朝右时对 X 取反）
      let targetEyeX = 0;
      let targetEyeY = 0;
      if (sim.hasMouseMoved && mouseIdleSec < 5) {
        const len = Math.hypot(dxMouse, dyMouse);
        if (len > 1) {
          const maxR = 5.5;
          const strength = Math.min(1, len / 180);
          const worldEx = (dxMouse / len) * maxR * strength;
          const worldEy = (dyMouse / len) * maxR * strength;
          targetEyeX = sim.facing === -1 ? -worldEx : worldEx;
          targetEyeY = worldEy;
        }
      } else if (atmosphereRef.current !== 'off') {
        // 无鼠标动作且有季节氛围时，仰望天空左右轻扫看雪花/樱花/萤火虫
        const t = now / 1000;
        targetEyeX = Math.sin(t * 0.65) * 3.8;
        targetEyeY = -3.6 + Math.cos(t * 0.45) * 1.1;
      }

      const eyeAlpha = 1 - Math.exp(-10 * dt);
      sim.eyeX += (targetEyeX - sim.eyeX) * eyeAlpha;
      sim.eyeY += (targetEyeY - sim.eyeY) * eyeAlpha;

      anchor.style.transform = `translate3d(${sim.x.toFixed(1)}px, 0, 0)`;
      body.style.transform = `scale(0.42) scaleX(${sim.facing})`;
      body.style.setProperty('--eye-x', `${sim.eyeX.toFixed(2)}px`);
      body.style.setProperty('--eye-y', `${sim.eyeY.toFixed(2)}px`);

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isVisible, isHidden, setSimState, spawnFx, showBubble]);

  // 单击摸摸头
  const handleCatClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (menuPos) {
        setMenuPos(null);
        return;
      }
      triggerHappy();
    },
    [menuPos, triggerHappy]
  );

  // 悬停轻抚累计移动触发呼噜
  const handleCatPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const sim = simRef.current;
      if (sim.strokeCooldown > 0 || sim.state === 'happy' || sim.state === 'sleep') {
        sim.lastStrokeX = e.clientX;
        sim.lastStrokeY = e.clientY;
        return;
      }
      if (sim.lastStrokeX !== 0 || sim.lastStrokeY !== 0) {
        const d = Math.hypot(e.clientX - sim.lastStrokeX, e.clientY - sim.lastStrokeY);
        if (d < 60) {
          sim.strokeAccum += d;
        }
      }
      sim.lastStrokeX = e.clientX;
      sim.lastStrokeY = e.clientY;

      if (sim.strokeAccum >= 120) {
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

  // 右键打开迷你宠物菜单
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const menuW = 192;
    const menuH = 248;
    const x = clamp(e.clientX - menuW / 2, 12, vw - menuW - 12);
    const y = clamp(e.clientY - menuH - 16, 12, vh - menuH - 16);
    setMenuPos({ x, y });
  }, []);

  const handleSelectCoat = useCallback(
    (nextCoat: CatCoat) => {
      setCoat(nextCoat);
      showBubble('新造型怎么样？');
      spawnFx('heart', 2);
    },
    [showBubble, spawnFx]
  );

  const handleFeedFish = useCallback(() => {
    setMenuPos(null);
    spawnFx('fish', 1);
    window.setTimeout(() => {
      triggerHappy('谢谢小鱼干！🐟', 5);
    }, 360);
  }, [spawnFx, triggerHappy]);

  const handleToggleSleep = useCallback(() => {
    setMenuPos(null);
    const sim = simRef.current;
    if (sim.state === 'sleep') {
      sim.manualSleep = false;
      sim.idleTotalTime = 0;
      sim.stateTimer = 4.5;
      setSimState('idle');
      showBubble('伸个懒腰，醒啦~');
    } else {
      sim.manualSleep = true;
      sim.zzzTimer = 0.6;
      setSimState('sleep');
      showBubble('晚安喵… zZz');
    }
  }, [setSimState, showBubble]);

  const handleOpenAbout = useCallback(() => {
    setMenuPos(null);
    window.open('/me/index.html', '_blank');
  }, []);

  const handleHideCat = useCallback(() => {
    setMenuPos(null);
    onHide?.();
  }, [onHide]);

  if (!isVisible || isHidden) {
    return null;
  }

  return (
    <>
      <div
        className="cat-container"
        data-paused={isPaused || isDimmed ? 'true' : undefined}
        style={{ opacity: isDimmed ? 0 : 1 }}
      >
        <div ref={anchorRef} className="cat-anchor">
          {/* 对话微气泡（位于正向锚点内，不随小猫水平镜像） */}
          {bubble && (
            <div className="cat-speech-bubble acrylic-tooltip text-white/95">
              {bubble}
            </div>
          )}

          {/* 飘浮粒子层（爱心 / zZz / 小鱼干） */}
          {fxList.length > 0 && (
            <div className="cat-fx-layer">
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
                if (fx.kind === 'zzz') {
                  return (
                    <span
                      key={fx.id}
                      className="cat-zzz"
                      style={{ left: `${(8 + fx.offsetX).toFixed(1)}px` }}
                    >
                      Z
                    </span>
                  );
                }
                return (
                  <span key={fx.id} className="cat-fish">
                    🐟
                  </span>
                );
              })}
            </div>
          )}

          {/* 小猫本体 */}
          <div
            ref={catBodyRef}
            className="cat"
            data-coat={coat}
            data-state={catState}
            data-blinking={isBlinking ? 'true' : undefined}
            data-interactive="true"
            data-cat-interactive="true"
            onClick={handleCatClick}
            onPointerMove={handleCatPointerMove}
            onPointerLeave={handleCatPointerLeave}
            onContextMenu={handleContextMenu}
            style={{ pointerEvents: isDimmed ? 'none' : 'auto' }}
            title="点我摸摸头 · 右键打开小菜单"
          >
            <div className="paw" />
            <div className="paw" />
            <div className="shake">
              <div className="tail" />
              <div className="main">
                <div className="head" />
                <div className="body">
                  <div className="leg" />
                </div>
                <div className="face">
                  <div className="mustache_cont">
                    <div className="mustache" />
                    <div className="mustache" />
                  </div>
                  <div className="mustache_cont">
                    <div className="mustache" />
                    <div className="mustache" />
                  </div>
                  <div className="nose" />
                  <div className="eye left">
                    <div className="cat-pupil" />
                  </div>
                  <div className="eye right">
                    <div className="cat-pupil" />
                  </div>
                  <div className="cat-blush left" />
                  <div className="cat-blush right" />
                  <div className="brow_cont left">
                    <div className="brow" />
                    <div className="brow" />
                  </div>
                  <div className="brow_cont right">
                    <div className="brow" />
                    <div className="brow" />
                  </div>
                  <div className="ear_l">
                    <div className="inner" />
                  </div>
                  <div className="ear_r">
                    <div className="outer" />
                    <div className="inner" />
                  </div>
                </div>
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
            <div className="px-2.5 pt-1.5 pb-2 border-b border-slate-900/[0.07] dark:border-white/[0.08]">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2">
                切换毛色
              </div>
              <div className="flex items-center justify-between gap-1.5">
                {COAT_OPTIONS.map((opt) => {
                  const active = coat === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectCoat(opt.id)}
                      className={`w-6 h-6 rounded-full border transition-transform hover:scale-110 cursor-pointer ${
                        active
                          ? 'ring-2 ring-blue-500 ring-offset-1 ring-offset-white dark:ring-offset-slate-900 border-white'
                          : 'border-slate-900/15 dark:border-white/25'
                      }`}
                      style={{ background: opt.swatch }}
                      title={opt.label}
                      aria-label={`毛色：${opt.label}`}
                    />
                  );
                })}
              </div>
            </div>

            <div className="pt-1 flex flex-col gap-0.5">
              <button
                type="button"
                onClick={handleFeedFish}
                className="w-full px-2.5 py-2 rounded-lg text-left flex items-center gap-2 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <span>🐟</span>
                <span>投喂小鱼干</span>
              </button>

              <button
                type="button"
                onClick={handleToggleSleep}
                className="w-full px-2.5 py-2 rounded-lg text-left flex items-center gap-2 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <i className={`fa-solid ${catState === 'sleep' ? 'fa-sun text-amber-500' : 'fa-moon text-indigo-400'} w-3.5 text-center`} />
                <span>{catState === 'sleep' ? '叫醒它' : '打个盹'}</span>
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
