import { useState, useEffect, useRef, useCallback, useMemo, useId } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import TomatoIcon from '@/components/TomatoIcon';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { EASE_FLUENT, prefersReducedMotion } from '@/lib/motionPresets';
import {
  ambientSoundEngine,
  SOUND_SCENES,
  type ResolvedSoundScene,
  type SoundSceneId,
} from '@/lib/ambientSoundEngine';
import { getFocusStats, recordFocusSession, type FocusStats } from '@/lib/focusStats';
import { getSeasonAtmosphere } from '@/utils/solarTerms';

export type FocusPhase = 'focus' | 'shortBreak' | 'longBreak';

interface ZenFocusPodProps {
  isOpen: boolean;
  isMinimized: boolean;
  initialFocusMinutes?: number | null;
  resolvedAtmosphere: 'snow' | 'leaf' | 'cherry' | 'firefly' | 'off';
  onClose: () => void;
  onMinimize: () => void;
  onExpand: () => void;
  onActiveStateChange?: (state: { running: boolean; phase: FocusPhase }) => void;
}

const SOUND_ENABLED_KEY = 'tomato-focus-sound-enabled';
const SOUND_SCENE_KEY = 'tomato-focus-sound-scene';
const SOUND_VOLUME_KEY = 'tomato-focus-sound-volume';
const FOCUS_INTENT_KEY = 'tomato-focus-intent';
const FOCUS_PRESETS = [15, 25, 45, 60] as const;

const PHASE_LABELS: Record<FocusPhase, string> = {
  focus: '专注中',
  shortBreak: '短休片刻',
  longBreak: '深度小憩',
};

const PHASE_TABS: Array<{ id: FocusPhase; label: string }> = [
  { id: 'focus', label: '专注' },
  { id: 'shortBreak', label: '短休' },
  { id: 'longBreak', label: '长休' },
];

const BREAK_MINUTES: Record<'shortBreak' | 'longBreak', number> = {
  shortBreak: 5,
  longBreak: 15,
};

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function readStoredSoundEnabled(): boolean {
  try {
    return window.localStorage.getItem(SOUND_ENABLED_KEY) === 'true';
  } catch {
    return false;
  }
}

function readStoredSoundScene(): SoundSceneId {
  try {
    const val = window.localStorage.getItem(SOUND_SCENE_KEY);
    if (val === 'auto' || val === 'snow' || val === 'cherry' || val === 'firefly' || val === 'leaf') {
      return val;
    }
  } catch {
    // ignore
  }
  return 'auto';
}

function readStoredSoundVolume(): number {
  try {
    const raw = window.localStorage.getItem(SOUND_VOLUME_KEY);
    if (raw !== null) {
      const num = parseFloat(raw);
      if (Number.isFinite(num)) {
        return Math.max(0.05, Math.min(1, num));
      }
    }
  } catch {
    // ignore
  }
  return 0.65;
}

function readStoredIntent(): string {
  try {
    return window.localStorage.getItem(FOCUS_INTENT_KEY) || '';
  } catch {
    return '';
  }
}

export default function ZenFocusPod({
  isOpen,
  isMinimized,
  initialFocusMinutes,
  resolvedAtmosphere,
  onClose,
  onMinimize,
  onExpand,
  onActiveStateChange,
}: ZenFocusPodProps) {
  const { isMobile } = useResponsiveLayout();
  const gradientId = useId().replace(/:/g, '');
  const glowFilterId = useId().replace(/:/g, '');

  const [phase, setPhase] = useState<FocusPhase>('focus');
  const [focusMinutes, setFocusMinutes] = useState<number>(25);
  const [remainingSec, setRemainingSec] = useState<number>(25 * 60);
  const [running, setRunning] = useState<boolean>(false);
  const [intentText, setIntentText] = useState<string>(readStoredIntent);
  const [focusStats, setFocusStats] = useState<FocusStats>(getFocusStats);

  // 音频控制状态（可随时开关）
  const [soundEnabled, setSoundEnabled] = useState<boolean>(readStoredSoundEnabled);
  const [soundScene, setSoundScene] = useState<SoundSceneId>(readStoredSoundScene);
  const [soundVolume, setSoundVolume] = useState<number>(readStoredSoundVolume);

  const endTimeRef = useRef<number | null>(null);
  const baseTitleRef = useRef<string>('');
  const haloRef = useRef<HTMLDivElement>(null);
  const soundBarRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const lastAppliedMinutesRef = useRef<number | null>(null);
  const phaseRef = useRef<FocusPhase>(phase);
  const focusMinutesRef = useRef<number>(focusMinutes);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  const soundVolumeRef = useRef<number>(soundVolume);

  phaseRef.current = phase;
  focusMinutesRef.current = focusMinutes;
  soundEnabledRef.current = soundEnabled;
  soundVolumeRef.current = soundVolume;

  // 解析自动声景到具体的季节场景
  const resolvedScene = useMemo<ResolvedSoundScene>(() => {
    if (soundScene !== 'auto') return soundScene;
    if (resolvedAtmosphere === 'off') return getSeasonAtmosphere();
    return resolvedAtmosphere;
  }, [soundScene, resolvedAtmosphere]);

  const resolvedSceneRef = useRef<ResolvedSoundScene>(resolvedScene);
  resolvedSceneRef.current = resolvedScene;

  const totalSecForPhase = useMemo(() => {
    if (phase === 'focus') return focusMinutes * 60;
    return BREAK_MINUTES[phase] * 60;
  }, [phase, focusMinutes]);

  const progress = useMemo(() => {
    if (totalSecForPhase <= 0) return 0;
    return Math.max(0, Math.min(1, 1 - remainingSec / totalSecForPhase));
  }, [remainingSec, totalSecForPhase]);

  // 持久化音频设置与意图文字
  useEffect(() => {
    try {
      window.localStorage.setItem(SOUND_ENABLED_KEY, soundEnabled ? 'true' : 'false');
    } catch {
      // ignore
    }
  }, [soundEnabled]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SOUND_SCENE_KEY, soundScene);
    } catch {
      // ignore
    }
  }, [soundScene]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SOUND_VOLUME_KEY, soundVolume.toFixed(2));
    } catch {
      // ignore
    }
  }, [soundVolume]);

  useEffect(() => {
    try {
      window.localStorage.setItem(FOCUS_INTENT_KEY, intentText);
    } catch {
      // ignore
    }
  }, [intentText]);

  // 响应外部 /focus <分钟数> 传参
  useEffect(() => {
    if (!isOpen) {
      lastAppliedMinutesRef.current = null;
      return;
    }
    if (
      typeof initialFocusMinutes === 'number' &&
      Number.isFinite(initialFocusMinutes) &&
      initialFocusMinutes !== lastAppliedMinutesRef.current
    ) {
      const clamped = Math.max(1, Math.min(120, Math.round(initialFocusMinutes)));
      lastAppliedMinutesRef.current = clamped;
      setPhase('focus');
      setFocusMinutes(clamped);
      setRemainingSec(clamped * 60);
      setRunning(false);
      endTimeRef.current = null;
    }
  }, [isOpen, initialFocusMinutes]);

  // 打开时刷新当日专注战绩
  useEffect(() => {
    if (isOpen) {
      setFocusStats(getFocusStats());
    }
  }, [isOpen]);

  // 通知父级当前运行态
  useEffect(() => {
    onActiveStateChange?.({ running, phase });
  }, [running, phase, onActiveStateChange]);

  // 环境氛围切换或手动切换声景时平滑交叉过渡
  useEffect(() => {
    if (ambientSoundEngine.isPlaying()) {
      ambientSoundEngine.switchScene(resolvedScene);
    }
  }, [resolvedScene]);

  // 彻底关闭退出专注舱时强制停止音频
  useEffect(() => {
    if (!isOpen) {
      ambientSoundEngine.stop();
    }
  }, [isOpen]);

  // 组件卸载时彻底停止音频并恢复标题
  useEffect(() => {
    return () => {
      ambientSoundEngine.stop();
      if (baseTitleRef.current) {
        document.title = baseTitleRef.current;
      }
    };
  }, []);

  // 阶段完成庆祝与自动切换
  const handlePhaseComplete = useCallback(() => {
    setRunning(false);
    endTimeRef.current = null;

    const currentPhase = phaseRef.current;
    if (currentPhase === 'focus') {
      const updated = recordFocusSession(focusMinutesRef.current);
      setFocusStats(updated);

      if (soundEnabledRef.current) {
        ambientSoundEngine.playCompletionChime('focus', soundVolumeRef.current);
      }

      import('./effects/TomatoRain')
        .then((m) => m.createTomatoRain())
        .catch(() => {});

      toast.success(`完成一轮 ${focusMinutesRef.current} 分钟专注，休息一下吧`);
      setPhase('shortBreak');
      setRemainingSec(BREAK_MINUTES.shortBreak * 60);
    } else {
      if (soundEnabledRef.current) {
        ambientSoundEngine.playCompletionChime('break', soundVolumeRef.current);
      }
      toast.success('休息结束，准备好开始下一轮了吗？');
      setPhase('focus');
      setRemainingSec(focusMinutesRef.current * 60);
    }
  }, []);

  // 基于时间戳的精确倒计时循环（防止后台节流漂移）
  useEffect(() => {
    if (!running) return;
    if (endTimeRef.current === null) {
      endTimeRef.current = Date.now() + remainingSec * 1000;
    }

    const tick = () => {
      if (endTimeRef.current === null) return;
      const diffSec = Math.max(0, (endTimeRef.current - Date.now()) / 1000);
      setRemainingSec(diffSec);
      if (diffSec <= 0.05) {
        handlePhaseComplete();
      }
    };

    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 仅在 running 切换时建立定时器，剩余时间由 endTimeRef 精确计算
  }, [running, handlePhaseComplete]);

  // 同步浏览器标签页标题
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (running && isOpen) {
      if (!baseTitleRef.current) {
        baseTitleRef.current = document.title;
      }
      document.title = `[${formatClock(remainingSec)}] ${PHASE_LABELS[phase]} · ${baseTitleRef.current}`;
    } else if (baseTitleRef.current) {
      document.title = baseTitleRef.current;
      baseTitleRef.current = '';
    }
  }, [running, isOpen, remainingSec, phase]);

  // 音频驱动呼吸光环 + 动态 4 柱声波微动效（零 React 重渲染）
  useEffect(() => {
    if (!isOpen || isMinimized || prefersReducedMotion()) return;

    let rafId = 0;
    const startTime = performance.now();

    const animate = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      const energy = ambientSoundEngine.getEnergyLevel();
      const isAudioLive = ambientSoundEngine.isPlaying();

      const halo = haloRef.current;
      if (halo) {
        if (isAudioLive) {
          const pulse = 1 + Math.sin(elapsed * 1.15) * 0.03 + energy * 0.24;
          const opacity = Math.min(0.92, 0.34 + energy * 0.56);
          halo.style.transform = `scale(${pulse.toFixed(3)})`;
          halo.style.opacity = opacity.toFixed(3);
        } else if (running) {
          const breath = 1 + Math.sin(elapsed * 0.9) * 0.045;
          const opacity = 0.26 + (Math.sin(elapsed * 0.9) * 0.5 + 0.5) * 0.16;
          halo.style.transform = `scale(${breath.toFixed(3)})`;
          halo.style.opacity = opacity.toFixed(3);
        } else {
          halo.style.transform = 'scale(1)';
          halo.style.opacity = '0.22';
        }
      }

      const bars = soundBarRefs.current;
      for (let i = 0; i < bars.length; i++) {
        const bar = bars[i];
        if (!bar) continue;
        if (isAudioLive) {
          const wave = Math.sin(elapsed * (3.8 + i * 0.9) + i * 1.2) * 0.5 + 0.5;
          const scaleY = 0.28 + Math.min(1, wave * 0.45 + energy * 1.35) * 0.72;
          bar.style.transform = `scaleY(${scaleY.toFixed(3)})`;
        } else {
          bar.style.transform = 'scaleY(0.25)';
        }
      }

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [isOpen, isMinimized, running]);

  // 切换音频开关（严格在用户手势中调用 start/stop）
  const handleToggleSound = useCallback(async () => {
    if (soundEnabled && ambientSoundEngine.isPlaying()) {
      setSoundEnabled(false);
      ambientSoundEngine.stop();
      return;
    }

    if (soundEnabled && !ambientSoundEngine.isPlaying()) {
      setSoundEnabled(false);
      ambientSoundEngine.stop();
      return;
    }

    setSoundEnabled(true);
    const ok = await ambientSoundEngine.start(resolvedSceneRef.current, soundVolumeRef.current);
    if (!ok) {
      setSoundEnabled(false);
      toast.error('当前浏览器暂不支持环境声合成');
    }
  }, [soundEnabled]);

  const handleSelectScene = useCallback(
    async (sceneId: SoundSceneId) => {
      setSoundScene(sceneId);
      const nextResolved: ResolvedSoundScene =
        sceneId === 'auto'
          ? resolvedAtmosphere === 'off'
            ? getSeasonAtmosphere()
            : resolvedAtmosphere
          : sceneId;

      if (soundEnabled) {
        if (ambientSoundEngine.isPlaying()) {
          ambientSoundEngine.switchScene(nextResolved);
        } else {
          await ambientSoundEngine.start(nextResolved, soundVolumeRef.current);
        }
      } else {
        // 点击场景芯片时若当前静音，顺手开启播放以提供即时听觉反馈
        setSoundEnabled(true);
        await ambientSoundEngine.start(nextResolved, soundVolumeRef.current);
      }
    },
    [resolvedAtmosphere, soundEnabled]
  );

  const handleVolumeChange = useCallback((value: number) => {
    const clamped = Math.max(0.05, Math.min(1, value));
    setSoundVolume(clamped);
    ambientSoundEngine.setVolume(clamped);
  }, []);

  const handleStartPause = useCallback(async () => {
    if (running) {
      if (endTimeRef.current !== null) {
        setRemainingSec(Math.max(0, (endTimeRef.current - Date.now()) / 1000));
      }
      endTimeRef.current = null;
      setRunning(false);
      return;
    }

    const baseSec = remainingSec > 0.5 ? remainingSec : totalSecForPhase;
    setRemainingSec(baseSec);
    endTimeRef.current = Date.now() + baseSec * 1000;
    setRunning(true);

    // 若用户开启了环境声偏好但尚未启动，趁着点击手势顺势启动声景
    if (soundEnabled && !ambientSoundEngine.isPlaying()) {
      await ambientSoundEngine.start(resolvedSceneRef.current, soundVolumeRef.current);
    }
  }, [running, remainingSec, totalSecForPhase, soundEnabled]);

  const handleReset = useCallback(() => {
    setRunning(false);
    endTimeRef.current = null;
    setRemainingSec(totalSecForPhase);
  }, [totalSecForPhase]);

  const handleSkip = useCallback(() => {
    handlePhaseComplete();
  }, [handlePhaseComplete]);

  const handleSelectPhase = useCallback(
    (next: FocusPhase) => {
      if (next === phase) return;
      setRunning(false);
      endTimeRef.current = null;
      setPhase(next);
      setRemainingSec(next === 'focus' ? focusMinutes * 60 : BREAK_MINUTES[next] * 60);
    },
    [phase, focusMinutes]
  );

  const handleSelectPreset = useCallback(
    (mins: number) => {
      if (running) return;
      setPhase('focus');
      setFocusMinutes(mins);
      setRemainingSec(mins * 60);
      endTimeRef.current = null;
    },
    [running]
  );

  const handleFullClose = useCallback(() => {
    setRunning(false);
    endTimeRef.current = null;
    ambientSoundEngine.stop();
    onClose();
  }, [onClose]);

  // 全屏展开态键盘快捷键：Space 开始/暂停，M 开关音频，Esc 收起或关闭
  useEffect(() => {
    if (!isOpen || isMinimized) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement as HTMLElement | null;
      const isEditing =
        active?.tagName === 'INPUT' ||
        active?.tagName === 'TEXTAREA' ||
        Boolean(active?.isContentEditable);

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (isEditing) {
          active?.blur();
          return;
        }
        if (running) {
          onMinimize();
        } else {
          handleFullClose();
        }
        return;
      }

      if (isEditing) return;

      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        handleStartPause();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        handleToggleSound();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, isMinimized, running, onMinimize, handleFullClose, handleStartPause, handleToggleSound]);

  // SVG 圆环几何参数
  const dialSize = isMobile ? 248 : 296;
  const strokeWidth = isMobile ? 6 : 7;
  const ringRadius = (dialSize - strokeWidth * 2 - 18) / 2;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = ringCircumference * (1 - progress);
  const tipAngleRad = (progress * 360 - 90) * (Math.PI / 180);
  const tipX = dialSize / 2 + Math.cos(tipAngleRad) * ringRadius;
  const tipY = dialSize / 2 + Math.sin(tipAngleRad) * ringRadius;

  const isBreak = phase !== 'focus';
  const activeSceneMeta = SOUND_SCENES.find((s) => s.id === soundScene) || SOUND_SCENES[0];
  const resolvedSceneMeta = SOUND_SCENES.find((s) => s.id === resolvedScene) || SOUND_SCENES[1];

  return (
    <AnimatePresence>
      {isOpen && isMinimized && (
        <motion.div
          key="zen-focus-capsule"
          data-focus-capsule="true"
          data-interactive="true"
          initial={{ opacity: 0, y: -20, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -16, scale: 0.94 }}
          transition={{ duration: 0.24, ease: EASE_FLUENT }}
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[45] pointer-events-auto"
        >
          <div
            data-acrylic-specular
            className="relative acrylic-tinted rounded-full pl-3 pr-1.5 py-1.5 flex items-center gap-2 text-white shadow-xl"
            style={{
              '--acrylic-tint-rgb': '18, 24, 38',
              '--acrylic-tint-alpha': 0.56,
            } as React.CSSProperties}
          >
            <button
              type="button"
              onClick={onExpand}
              className="relative z-[3] flex items-center gap-2 pr-1 cursor-pointer group"
              title="展开专注舱"
            >
              <TomatoIcon size={18} variant={running ? 'squeeze' : 'static'} />
              <span className="font-mono text-sm font-semibold tabular-nums tracking-tight">
                {formatClock(remainingSec)}
              </span>
              <span className="hidden sm:inline text-[11px] text-white/70 group-hover:text-white transition-colors">
                {PHASE_LABELS[phase]}
              </span>
            </button>

            <div className="relative z-[3] w-px h-4 bg-white/15" />

            <button
              type="button"
              onClick={handleStartPause}
              className="relative z-[3] w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer"
              title={running ? '暂停' : '继续'}
              aria-label={running ? '暂停专注' : '继续专注'}
            >
              <i className={`fa-solid ${running ? 'fa-pause' : 'fa-play'} text-[10px]`} />
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              className={`relative z-[3] w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                soundEnabled
                  ? 'bg-emerald-400/25 text-emerald-200 hover:bg-emerald-400/35'
                  : 'bg-white/10 text-white/60 hover:bg-white/20 hover:text-white'
              }`}
              title={soundEnabled ? '关闭环境声 (M)' : '开启环境声 (M)'}
              aria-label={soundEnabled ? '关闭环境声' : '开启环境声'}
            >
              <i className={`fa-solid ${soundEnabled ? 'fa-volume-high' : 'fa-volume-xmark'} text-[11px]`} />
            </button>

            <button
              type="button"
              onClick={onExpand}
              className="relative z-[3] w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/75 hover:text-white transition-colors cursor-pointer"
              title="展开全屏专注舱"
              aria-label="展开全屏专注舱"
            >
              <i className="fa-solid fa-up-right-and-down-left-from-center text-[10px]" />
            </button>

            <button
              type="button"
              onClick={handleFullClose}
              className="relative z-[3] w-7 h-7 rounded-full bg-white/10 hover:bg-rose-500/40 flex items-center justify-center text-white/70 hover:text-white transition-colors cursor-pointer"
              title="关闭专注舱"
              aria-label="关闭专注舱"
            >
              <i className="fa-solid fa-xmark text-[11px]" />
            </button>
          </div>
        </motion.div>
      )}

      {isOpen && !isMinimized && (
        <motion.div
          key="zen-focus-fullscreen"
          data-focus-pod="true"
          data-interactive="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.34, ease: EASE_FLUENT }}
          className="fixed inset-0 z-[55] flex flex-col items-center justify-between px-4 py-5 sm:px-8 sm:py-7 overflow-y-auto"
          style={{
            background:
              'radial-gradient(ellipse 85% 80% at center, rgba(10, 15, 28, 0.24) 0%, rgba(6, 10, 20, 0.52) 65%, rgba(4, 7, 15, 0.72) 100%)',
          }}
        >
          {/* 顶部栏：今日专注战绩 + 收起/退出按钮 */}
          <div className="w-full max-w-4xl flex items-center justify-between gap-3 z-10">
            <div
              className="acrylic-tinted rounded-full px-3.5 py-1.5 flex items-center gap-2 text-xs text-white/90 select-none"
              style={{
                '--acrylic-tint-rgb': '18, 24, 38',
                '--acrylic-tint-alpha': 0.44,
              } as React.CSSProperties}
            >
              <TomatoIcon size={16} variant="static" />
              <span className="relative z-[3] tabular-nums">
                今日已完成 <strong className="font-semibold text-white">{focusStats.todaySessions}</strong> 轮 ·{' '}
                <strong className="font-semibold text-white">{focusStats.todayMinutes}</strong> 分钟
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onMinimize}
                className="acrylic-tinted relative h-9 px-3.5 rounded-full flex items-center gap-1.5 text-xs text-white/85 hover:text-white transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                style={{
                  '--acrylic-tint-rgb': '18, 24, 38',
                  '--acrylic-tint-alpha': 0.44,
                } as React.CSSProperties}
                title="收起为悬浮胶囊"
                aria-label="收起为悬浮胶囊"
              >
                <i className="fa-solid fa-down-left-and-up-right-to-center relative z-[3] text-[11px]" />
                <span className="relative z-[3] hidden sm:inline">收起</span>
              </button>

              <button
                type="button"
                onClick={handleFullClose}
                className="acrylic-tinted relative w-9 h-9 rounded-full flex items-center justify-center text-white/85 hover:text-white transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                style={{
                  '--acrylic-tint-rgb': '18, 24, 38',
                  '--acrylic-tint-alpha': 0.44,
                } as React.CSSProperties}
                title="退出专注舱 (Esc)"
                aria-label="退出专注舱"
              >
                <i className="fa-solid fa-xmark relative z-[3] text-sm" />
              </button>
            </div>
          </div>

          {/* 中央核心表盘与操控区 */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.36, ease: EASE_FLUENT }}
            className="flex flex-col items-center gap-5 sm:gap-6 my-auto py-4 z-10 w-full max-w-xl"
          >
            {/* 阶段切换胶囊 */}
            <div
              className="acrylic-tinted rounded-full p-1 flex items-center gap-1"
              style={{
                '--acrylic-tint-rgb': '18, 24, 38',
                '--acrylic-tint-alpha': 0.42,
              } as React.CSSProperties}
            >
              {PHASE_TABS.map((tab) => {
                const active = phase === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSelectPhase(tab.id)}
                    className={`relative z-[3] px-4 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer select-none ${
                      active
                        ? 'bg-white/22 text-white shadow-sm'
                        : 'text-white/65 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* 液态玻璃呼吸表盘 */}
            <div
              className="relative flex items-center justify-center"
              style={{ width: dialSize, height: dialSize }}
            >
              {/* 音频/冥想呼吸光环 */}
              <div
                ref={haloRef}
                aria-hidden="true"
                className="absolute inset-0 rounded-full pointer-events-none"
                style={{
                  background: isBreak
                    ? 'radial-gradient(circle, rgba(52, 211, 153, 0.32) 0%, rgba(56, 189, 248, 0.16) 52%, transparent 74%)'
                    : 'radial-gradient(circle, rgba(var(--monet-accent-rgb, 255, 107, 107), 0.36) 0%, rgba(var(--monet-secondary-rgb, 251, 146, 60), 0.16) 52%, transparent 74%)',
                  opacity: 0.22,
                  willChange: 'transform, opacity',
                }}
              />

              {/* 圆形磨砂表盘本体 */}
              <div
                data-acrylic-specular
                className="relative acrylic-tinted rounded-full flex flex-col items-center justify-center text-center px-6"
                style={{
                  width: dialSize - 22,
                  height: dialSize - 22,
                  '--acrylic-tint-rgb': '15, 23, 42',
                  '--acrylic-tint-alpha': 0.34,
                } as React.CSSProperties}
              >
                <div className="relative z-[3] flex items-center gap-1.5 mb-2">
                  <TomatoIcon size={isMobile ? 20 : 22} variant={running ? 'squeeze' : 'static'} />
                  <span className="text-xs font-medium tracking-wider text-white/80 uppercase">
                    {PHASE_LABELS[phase]}
                  </span>
                </div>

                <div
                  className={`relative z-[3] font-mono font-semibold text-white tracking-tight tabular-nums leading-none select-none ${
                    isMobile ? 'text-[52px]' : 'text-[66px]'
                  }`}
                  style={{ textShadow: '0 4px 20px rgba(0, 0, 0, 0.28)' }}
                >
                  {formatClock(remainingSec)}
                </div>

                <input
                  type="text"
                  value={intentText}
                  onChange={(e) => setIntentText(e.target.value)}
                  maxLength={40}
                  placeholder="此刻专注于..."
                  aria-label="当前专注意图"
                  className="relative z-[3] mt-3 w-40 sm:w-44 bg-transparent text-center text-xs text-white/90 placeholder-white/45 border-b border-white/15 focus:border-white/55 focus:outline-none pb-1 transition-colors"
                />
              </div>

              {/* SVG 进度圆环 */}
              <svg
                width={dialSize}
                height={dialSize}
                className="absolute inset-0 pointer-events-none"
                style={{ overflow: 'visible' }}
              >
                <defs>
                  <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
                    {isBreak ? (
                      <>
                        <stop offset="0%" stopColor="#34d399" />
                        <stop offset="100%" stopColor="#38bdf8" />
                      </>
                    ) : (
                      <>
                        <stop offset="0%" stopColor="rgb(var(--monet-accent-rgb, 255, 107, 107))" />
                        <stop offset="100%" stopColor="rgb(var(--monet-secondary-rgb, 251, 146, 60))" />
                      </>
                    )}
                  </linearGradient>
                  <filter id={glowFilterId} x="-25%" y="-25%" width="150%" height="150%">
                    <feGaussianBlur stdDeviation="3" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* 底轨 */}
                <circle
                  cx={dialSize / 2}
                  cy={dialSize / 2}
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.14)"
                  strokeWidth={strokeWidth}
                />

                {/* 进度弧 */}
                <circle
                  cx={dialSize / 2}
                  cy={dialSize / 2}
                  r={ringRadius}
                  fill="none"
                  stroke={`url(#${gradientId})`}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={strokeDashoffset}
                  transform={`rotate(-90 ${dialSize / 2} ${dialSize / 2})`}
                  filter={`url(#${glowFilterId})`}
                  style={{ transition: 'stroke-dashoffset 0.25s linear' }}
                />

                {/* 环末发光指示点 */}
                {progress > 0.005 && (
                  <circle
                    cx={tipX}
                    cy={tipY}
                    r={strokeWidth * 0.72}
                    fill="#ffffff"
                    filter={`url(#${glowFilterId})`}
                  />
                )}
              </svg>
            </div>

            {/* 专注时长预设（仅专注模式且未运行时可点） */}
            {phase === 'focus' && (
              <div className="flex items-center gap-2">
                {FOCUS_PRESETS.map((mins) => {
                  const active = focusMinutes === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      disabled={running}
                      onClick={() => handleSelectPreset(mins)}
                      className={`px-3 py-1 rounded-full text-xs font-mono tabular-nums border transition-all ${
                        active
                          ? 'border-white/55 bg-white/22 text-white font-semibold'
                          : 'border-white/15 bg-white/8 text-white/70 hover:text-white hover:bg-white/15'
                      } disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer`}
                    >
                      {mins}m
                    </button>
                  );
                })}
              </div>
            )}

            {/* 主操控按钮组 */}
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={handleReset}
                className="acrylic-tinted relative w-11 h-11 rounded-full flex items-center justify-center text-white/80 hover:text-white transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                style={{
                  '--acrylic-tint-rgb': '18, 24, 38',
                  '--acrylic-tint-alpha': 0.42,
                } as React.CSSProperties}
                title="重置计时"
                aria-label="重置计时"
              >
                <i className="fa-solid fa-rotate-left relative z-[3] text-sm" />
              </button>

              <button
                type="button"
                onClick={handleStartPause}
                className="h-12 px-8 rounded-full font-semibold text-sm text-white shadow-lg flex items-center gap-2.5 transition-transform hover:scale-[1.03] active:scale-[0.97] cursor-pointer"
                style={{
                  background: isBreak
                    ? 'linear-gradient(135deg, #10b981, #0ea5e9)'
                    : 'linear-gradient(135deg, rgb(var(--monet-accent-rgb, 244, 63, 94)), rgb(var(--monet-secondary-rgb, 249, 115, 22)))',
                  boxShadow: isBreak
                    ? '0 10px 28px -8px rgba(16, 185, 129, 0.55)'
                    : '0 10px 28px -8px rgba(var(--monet-accent-rgb, 244, 63, 94), 0.55)',
                }}
              >
                <i className={`fa-solid ${running ? 'fa-pause' : 'fa-play'} text-xs`} />
                <span>{running ? '暂停' : remainingSec < totalSecForPhase ? '继续专注' : phase === 'focus' ? '开始专注' : '开始休息'}</span>
              </button>

              <button
                type="button"
                onClick={handleSkip}
                className="acrylic-tinted relative w-11 h-11 rounded-full flex items-center justify-center text-white/80 hover:text-white transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                style={{
                  '--acrylic-tint-rgb': '18, 24, 38',
                  '--acrylic-tint-alpha': 0.42,
                } as React.CSSProperties}
                title="跳过本轮"
                aria-label="跳过本轮"
              >
                <i className="fa-solid fa-forward-step relative z-[3] text-sm" />
              </button>
            </div>
          </motion.div>

          {/* 底部四季声景控制台（玻璃坞） */}
          <div className="w-full max-w-2xl z-10 flex flex-col items-center gap-2">
            <div
              className="acrylic-tinted relative w-full rounded-2xl px-4 py-3 flex flex-col gap-3"
              style={{
                '--acrylic-tint-rgb': '18, 24, 38',
                '--acrylic-tint-alpha': 0.46,
              } as React.CSSProperties}
            >
              <div className="relative z-[3] flex items-center justify-between gap-3 flex-wrap">
                {/* 醒目的环境声开关按钮 */}
                <button
                  type="button"
                  onClick={handleToggleSound}
                  className={`h-8 px-3.5 rounded-full flex items-center gap-2 text-xs font-medium transition-all cursor-pointer border ${
                    soundEnabled
                      ? 'bg-emerald-400/22 border-emerald-300/45 text-emerald-100'
                      : 'bg-white/10 border-white/15 text-white/75 hover:bg-white/18 hover:text-white'
                  }`}
                  aria-pressed={soundEnabled}
                  title="切换四季环境声 (M)"
                >
                  <i className={`fa-solid ${soundEnabled ? 'fa-volume-high' : 'fa-volume-xmark'} text-[11px]`} />
                  <span>{soundEnabled ? '环境声 开' : '环境声 关'}</span>
                  <span className="flex items-end gap-[2px] h-3 ml-0.5" aria-hidden="true">
                    {[0, 1, 2, 3].map((idx) => (
                      <span
                        key={idx}
                        ref={(el) => {
                          soundBarRefs.current[idx] = el;
                        }}
                        className={`w-[2px] h-full rounded-full origin-bottom ${
                          soundEnabled ? 'bg-emerald-200' : 'bg-white/35'
                        }`}
                        style={{ transform: 'scaleY(0.25)' }}
                      />
                    ))}
                  </span>
                </button>

                {/* 当前声景说明 */}
                <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-white/65">
                  <i className={`${resolvedSceneMeta.icon} text-white/75`} />
                  <span>
                    {soundScene === 'auto'
                      ? `${activeSceneMeta.label} · ${resolvedSceneMeta.label}`
                      : resolvedSceneMeta.subtitle}
                  </span>
                </div>

                {/* 音量调节 */}
                <div className="flex items-center gap-2 min-w-[116px]">
                  <i className="fa-solid fa-sliders text-[10px] text-white/55" />
                  <input
                    type="range"
                    min={0.05}
                    max={1}
                    step={0.05}
                    value={soundVolume}
                    onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                    aria-label="环境声音量"
                    className={`w-24 h-4 cursor-pointer accent-white ${soundEnabled ? 'opacity-100' : 'opacity-45'}`}
                    style={{
                      '--range-fill': `linear-gradient(to right, rgba(255,255,255,0.85) ${Math.round(soundVolume * 100)}%, rgba(255,255,255,0.22) ${Math.round(soundVolume * 100)}%)`,
                    } as React.CSSProperties}
                  />
                </div>
              </div>

              {/* 5 个声景切换芯片 */}
              <div className="relative z-[3] flex items-center gap-1.5 overflow-x-auto scrollbar-hide pb-0.5">
                {SOUND_SCENES.map((scene) => {
                  const selected = soundScene === scene.id;
                  return (
                    <button
                      key={scene.id}
                      type="button"
                      onClick={() => handleSelectScene(scene.id)}
                      className={`flex-shrink-0 px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 border transition-all cursor-pointer whitespace-nowrap ${
                        selected
                          ? soundEnabled
                            ? 'bg-white/22 border-white/45 text-white font-medium shadow-sm'
                            : 'bg-white/16 border-white/28 text-white/90 font-medium'
                          : 'bg-white/6 border-white/10 text-white/68 hover:bg-white/14 hover:text-white'
                      }`}
                    >
                      <i className={`${scene.icon} text-[11px]`} />
                      <span>{scene.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="text-[11px] text-white/45 hidden sm:flex items-center gap-3 select-none">
              <span>Space 开始 / 暂停</span>
              <span>·</span>
              <span>M 环境声开关</span>
              <span>·</span>
              <span>Esc {running ? '收起胶囊' : '退出'}</span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
