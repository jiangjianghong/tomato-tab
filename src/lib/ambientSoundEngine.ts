/**
 * 零音频文件 Web Audio 四季声景合成引擎
 * - 全部声音实时由 Web Audio API 程序化生成（零外部 MP3 资源、完全离线可用）
 * - 支持四套与节气氛围联动的自然声景：围炉雪夜、春风铃音、夏夜微雨、秋林风声
 * - 内置 AnalyserNode 供专注舱驱动音频呼吸光环，停止时彻底断连并 suspend AudioContext
 */

export type SoundSceneId = 'auto' | 'snow' | 'cherry' | 'firefly' | 'leaf';
export type ResolvedSoundScene = Exclude<SoundSceneId, 'auto'>;

export interface SoundSceneMeta {
  id: SoundSceneId;
  label: string;
  subtitle: string;
  icon: string;
}

export const SOUND_SCENES: SoundSceneMeta[] = [
  { id: 'auto', label: '跟随氛围', subtitle: '自动联动当前季节特效', icon: 'fa-solid fa-wand-magic-sparkles' },
  { id: 'snow', label: '围炉雪夜', subtitle: '壁炉轻燃 · 窗外微雪', icon: 'fa-solid fa-snowflake' },
  { id: 'cherry', label: '春风铃音', subtitle: '和风拂面 · 玻璃风铃', icon: 'fa-solid fa-spa' },
  { id: 'firefly', label: '夏夜微雨', subtitle: '细雨绵绵 · 远林流萤', icon: 'fa-solid fa-cloud-rain' },
  { id: 'leaf', label: '秋林风声', subtitle: '落叶沙沙 · 山谷微风', icon: 'fa-solid fa-leaf' },
];

type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext;
};

interface ActiveSceneHandle {
  scene: ResolvedSoundScene;
  gain: GainNode;
  cleanup: () => void;
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as WindowWithWebkitAudio;
  return window.AudioContext || w.webkitAudioContext || null;
}

/**
 * 将 0..1 线性滑块值映射为更符合人耳感知的音量增益
 */
function volumeToGain(volume: number): number {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.65));
  return clamped * clamped * 0.55;
}

/**
 * 对 buffer 执行首尾交叉淡化，消除循环播放接缝处的咔哒声
 */
function applySeamlessLoopFade(data: Float32Array, fadeSamples: number): void {
  const len = data.length;
  const fade = Math.min(fadeSamples, Math.floor(len / 4));
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    // 等功率交叉淡化
    const wIn = Math.sin(t * Math.PI * 0.5);
    const wOut = Math.cos(t * Math.PI * 0.5);
    const head = data[i];
    const tail = data[len - fade + i];
    data[i] = head * wIn + tail * wOut;
    data[len - fade + i] = tail * wIn + head * wOut;
  }
}

class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserData = new Uint8Array(128);

  private pinkBuffer: AudioBuffer | null = null;
  private brownBuffer: AudioBuffer | null = null;
  private activeHandle: ActiveSceneHandle | null = null;
  private fadingHandles = new Set<ActiveSceneHandle>();

  private playing = false;
  private currentVolume = 0.65;
  private currentScene: ResolvedSoundScene = 'snow';
  private stopTimerId: number | null = null;

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return null;

    try {
      const ctx = new Ctor();
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0, ctx.currentTime);

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.86;

      masterGain.connect(analyser);
      analyser.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.analyser = analyser;
      this.analyserData = new Uint8Array(analyser.frequencyBinCount);
      return ctx;
    } catch {
      return null;
    }
  }

  private getPinkBuffer(ctx: AudioContext): AudioBuffer {
    if (this.pinkBuffer && this.pinkBuffer.sampleRate === ctx.sampleRate) {
      return this.pinkBuffer;
    }
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;

      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.07;
        b6 = white * 0.115926;
      }
      applySeamlessLoopFade(data, Math.floor(sampleRate * 0.25));
    }

    this.pinkBuffer = buffer;
    return buffer;
  }

  private getBrownBuffer(ctx: AudioContext): AudioBuffer {
    if (this.brownBuffer && this.brownBuffer.sampleRate === ctx.sampleRate) {
      return this.brownBuffer;
    }
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 2.4;
      }
      applySeamlessLoopFade(data, Math.floor(sampleRate * 0.25));
    }

    this.brownBuffer = buffer;
    return buffer;
  }

  private buildLoopSource(ctx: AudioContext, buffer: AudioBuffer): AudioBufferSourceNode {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    return src;
  }

  /**
   * 围炉雪夜：低通布朗噪波风底 + 暖炉低鸣 + 随机轻微火星噼啪声
   */
  private createSnowScene(ctx: AudioContext, target: AudioNode): ActiveSceneHandle {
    const sceneGain = ctx.createGain();
    sceneGain.gain.setValueAtTime(0, ctx.currentTime);
    sceneGain.connect(target);

    const nodesToStop: Array<AudioScheduledSourceNode> = [];
    const nodesToDisconnect: AudioNode[] = [sceneGain];
    const timers = new Set<number>();
    let disposed = false;

    const brown = this.getBrownBuffer(ctx);
    const pink = this.getPinkBuffer(ctx);

    // 1. 窗外微雪风底
    const windSrc = this.buildLoopSource(ctx, brown);
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.setValueAtTime(240, ctx.currentTime);
    windFilter.Q.setValueAtTime(1.1, ctx.currentTime);

    const windGain = ctx.createGain();
    windGain.gain.setValueAtTime(0.75, ctx.currentTime);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.08, ctx.currentTime);
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(85, ctx.currentTime);
    lfo.connect(lfoDepth);
    lfoDepth.connect(windFilter.frequency);

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(sceneGain);

    // 2. 壁炉暖低鸣
    const hearthSrc = this.buildLoopSource(ctx, brown);
    const hearthFilter = ctx.createBiquadFilter();
    hearthFilter.type = 'lowpass';
    hearthFilter.frequency.setValueAtTime(92, ctx.currentTime);
    const hearthGain = ctx.createGain();
    hearthGain.gain.setValueAtTime(0.55, ctx.currentTime);
    hearthSrc.connect(hearthFilter);
    hearthFilter.connect(hearthGain);
    hearthGain.connect(sceneGain);

    // 3. 随机轻微噼啪火星
    const scheduleCrackle = () => {
      if (disposed) return;
      const delay = 280 + Math.random() * 1070;
      const id = window.setTimeout(() => {
        timers.delete(id);
        if (disposed || !this.playing) return;

        const now = ctx.currentTime;
        const burstSrc = ctx.createBufferSource();
        burstSrc.buffer = pink;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1800 + Math.random() * 2400, now);
        bp.Q.setValueAtTime(3.2 + Math.random() * 3.5, now);

        const g = ctx.createGain();
        const peak = 0.08 + Math.random() * 0.14;
        const dur = 0.018 + Math.random() * 0.032;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(peak, now + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        burstSrc.connect(bp);
        bp.connect(g);
        g.connect(sceneGain);

        const offset = Math.random() * Math.max(0.5, pink.duration - 0.1);
        burstSrc.start(now, offset, dur + 0.02);
        burstSrc.onended = () => {
          burstSrc.disconnect();
          bp.disconnect();
          g.disconnect();
        };

        scheduleCrackle();
      }, delay);
      timers.add(id);
    };

    windSrc.start();
    hearthSrc.start();
    lfo.start();
    scheduleCrackle();

    nodesToStop.push(windSrc, hearthSrc, lfo);
    nodesToDisconnect.push(windFilter, windGain, lfoDepth, hearthFilter, hearthGain);

    return {
      scene: 'snow',
      gain: sceneGain,
      cleanup: () => {
        disposed = true;
        timers.forEach((id) => window.clearTimeout(id));
        timers.clear();
        nodesToStop.forEach((n) => {
          try {
            n.stop();
          } catch {
            // ignore already stopped
          }
          try {
            n.disconnect();
          } catch {
            // ignore
          }
        });
        nodesToDisconnect.forEach((n) => {
          try {
            n.disconnect();
          } catch {
            // ignore
          }
        });
      },
    };
  }

  /**
   * 春风铃音：轻柔带通粉红噪波春风 + 偶发五声音阶玻璃风铃
   */
  private createCherryScene(ctx: AudioContext, target: AudioNode): ActiveSceneHandle {
    const sceneGain = ctx.createGain();
    sceneGain.gain.setValueAtTime(0, ctx.currentTime);
    sceneGain.connect(target);

    const pink = this.getPinkBuffer(ctx);
    const timers = new Set<number>();
    let disposed = false;

    const breezeSrc = this.buildLoopSource(ctx, pink);
    const breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = 'bandpass';
    breezeFilter.frequency.setValueAtTime(520, ctx.currentTime);
    breezeFilter.Q.setValueAtTime(0.9, ctx.currentTime);

    const breezeGain = ctx.createGain();
    breezeGain.gain.setValueAtTime(0.62, ctx.currentTime);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.11, ctx.currentTime);
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.setValueAtTime(140, ctx.currentTime);
    lfo.connect(lfoDepth);
    lfoDepth.connect(breezeFilter.frequency);

    breezeSrc.connect(breezeFilter);
    breezeFilter.connect(breezeGain);
    breezeGain.connect(sceneGain);

    // 五声音阶 C5 D5 E5 G5 A5 C6
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

    const scheduleChime = () => {
      if (disposed) return;
      const delay = 3200 + Math.random() * 4300;
      const id = window.setTimeout(() => {
        timers.delete(id);
        if (disposed || !this.playing) return;

        const now = ctx.currentTime;
        const freq = scale[Math.floor(Math.random() * scale.length)];

        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        osc1.type = 'sine';
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(freq, now);
        osc2.frequency.setValueAtTime(freq * 2.756, now);

        const g1 = ctx.createGain();
        const g2 = ctx.createGain();
        g1.gain.setValueAtTime(0.0001, now);
        g1.gain.linearRampToValueAtTime(0.09, now + 0.015);
        g1.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);

        g2.gain.setValueAtTime(0.0001, now);
        g2.gain.linearRampToValueAtTime(0.025, now + 0.01);
        g2.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);

        osc1.connect(g1);
        osc2.connect(g2);
        g1.connect(sceneGain);
        g2.connect(sceneGain);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 2.7);
        osc2.stop(now + 1.2);
        osc1.onended = () => {
          osc1.disconnect();
          osc2.disconnect();
          g1.disconnect();
          g2.disconnect();
        };

        scheduleChime();
      }, delay);
      timers.add(id);
    };

    breezeSrc.start();
    lfo.start();
    scheduleChime();

    return {
      scene: 'cherry',
      gain: sceneGain,
      cleanup: () => {
        disposed = true;
        timers.forEach((id) => window.clearTimeout(id));
        timers.clear();
        [breezeSrc, lfo].forEach((n) => {
          try {
            n.stop();
          } catch {
            // ignore
          }
          try {
            n.disconnect();
          } catch {
            // ignore
          }
        });
        [breezeFilter, breezeGain, lfoDepth, sceneGain].forEach((n) => {
          try {
            n.disconnect();
          } catch {
            // ignore
          }
        });
      },
    };
  }

  /**
   * 夏夜微雨：双级滤波丝滑粉红噪波雨幕 + 远景轻柔虫鸣
   */
  private createFireflyScene(ctx: AudioContext, target: AudioNode): ActiveSceneHandle {
    const sceneGain = ctx.createGain();
    sceneGain.gain.setValueAtTime(0, ctx.currentTime);
    sceneGain.connect(target);

    const pink = this.getPinkBuffer(ctx);
    const brown = this.getBrownBuffer(ctx);
    const timers = new Set<number>();
    let disposed = false;

    const rainSrc = this.buildLoopSource(ctx, pink);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(320, ctx.currentTime);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, ctx.currentTime);
    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.85, ctx.currentTime);

    rainSrc.connect(hp);
    hp.connect(lp);
    lp.connect(rainGain);
    rainGain.connect(sceneGain);

    // 远景柔和底噪增添空间感
    const bedSrc = this.buildLoopSource(ctx, brown);
    const bedLp = ctx.createBiquadFilter();
    bedLp.type = 'lowpass';
    bedLp.frequency.setValueAtTime(180, ctx.currentTime);
    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.32, ctx.currentTime);
    bedSrc.connect(bedLp);
    bedLp.connect(bedGain);
    bedGain.connect(sceneGain);

    // 远景虫鸣（轻柔、偶发、AM 18Hz 颤音）
    const scheduleCricket = () => {
      if (disposed) return;
      const delay = 4000 + Math.random() * 5000;
      const id = window.setTimeout(() => {
        timers.delete(id);
        if (disposed || !this.playing) return;

        const now = ctx.currentTime;
        const dur = 1.6 + Math.random() * 1.4;
        const baseFreq = 3720 + Math.random() * 280;

        const carrier1 = ctx.createOscillator();
        const carrier2 = ctx.createOscillator();
        carrier1.type = 'sine';
        carrier2.type = 'sine';
        carrier1.frequency.setValueAtTime(baseFreq, now);
        carrier2.frequency.setValueAtTime(baseFreq + 6, now);

        const mod = ctx.createOscillator();
        mod.type = 'sine';
        mod.frequency.setValueAtTime(18, now);
        const modGain = ctx.createGain();
        modGain.gain.setValueAtTime(0.008, now);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.016, now + 0.35);
        env.gain.setValueAtTime(0.016, now + dur - 0.5);
        env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        const lpSoft = ctx.createBiquadFilter();
        lpSoft.type = 'bandpass';
        lpSoft.frequency.setValueAtTime(baseFreq, now);
        lpSoft.Q.setValueAtTime(4, now);

        mod.connect(modGain);
        modGain.connect(env.gain);

        carrier1.connect(lpSoft);
        carrier2.connect(lpSoft);
        lpSoft.connect(env);
        env.connect(sceneGain);

        carrier1.start(now);
        carrier2.start(now);
        mod.start(now);
        carrier1.stop(now + dur + 0.05);
        carrier2.stop(now + dur + 0.05);
        mod.stop(now + dur + 0.05);
        carrier1.onended = () => {
          carrier1.disconnect();
          carrier2.disconnect();
          mod.disconnect();
          modGain.disconnect();
          lpSoft.disconnect();
          env.disconnect();
        };

        scheduleCricket();
      }, delay);
      timers.add(id);
    };

    rainSrc.start();
    bedSrc.start();
    scheduleCricket();

    return {
      scene: 'firefly',
      gain: sceneGain,
      cleanup: () => {
        disposed = true;
        timers.forEach((id) => window.clearTimeout(id));
        timers.clear();
        [rainSrc, bedSrc].forEach((n) => {
          try {
            n.stop();
          } catch {
            // ignore
          }
          try {
            n.disconnect();
          } catch {
            // ignore
          }
        });
        [hp, lp, rainGain, bedLp, bedGain, sceneGain].forEach((n) => {
          try {
            n.disconnect();
          } catch {
            // ignore
          }
        });
      },
    };
  }

  /**
   * 秋林风声：双层异步 LFO 扫描带通粉红噪波 + 低频林间底噪
   */
  private createLeafScene(ctx: AudioContext, target: AudioNode): ActiveSceneHandle {
    const sceneGain = ctx.createGain();
    sceneGain.gain.setValueAtTime(0, ctx.currentTime);
    sceneGain.connect(target);

    const pink = this.getPinkBuffer(ctx);
    const brown = this.getBrownBuffer(ctx);

    // 1. 低中频山谷风声
    const src1 = this.buildLoopSource(ctx, pink);
    const bp1 = ctx.createBiquadFilter();
    bp1.type = 'bandpass';
    bp1.frequency.setValueAtTime(360, ctx.currentTime);
    bp1.Q.setValueAtTime(0.85, ctx.currentTime);
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.72, ctx.currentTime);

    const lfo1 = ctx.createOscillator();
    lfo1.type = 'sine';
    lfo1.frequency.setValueAtTime(0.07, ctx.currentTime);
    const depth1 = ctx.createGain();
    depth1.gain.setValueAtTime(120, ctx.currentTime);
    lfo1.connect(depth1);
    depth1.connect(bp1.frequency);

    src1.connect(bp1);
    bp1.connect(g1);
    g1.connect(sceneGain);

    // 2. 高频落叶沙沙声
    const src2 = this.buildLoopSource(ctx, pink);
    const bp2 = ctx.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.frequency.setValueAtTime(1350, ctx.currentTime);
    bp2.Q.setValueAtTime(1.1, ctx.currentTime);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.32, ctx.currentTime);

    const lfo2 = ctx.createOscillator();
    lfo2.type = 'sine';
    lfo2.frequency.setValueAtTime(0.13, ctx.currentTime);
    const depth2 = ctx.createGain();
    depth2.gain.setValueAtTime(380, ctx.currentTime);
    lfo2.connect(depth2);
    depth2.connect(bp2.frequency);

    src2.connect(bp2);
    bp2.connect(g2);
    g2.connect(sceneGain);

    // 3. 暖低频林间底噪
    const bedSrc = this.buildLoopSource(ctx, brown);
    const bedLp = ctx.createBiquadFilter();
    bedLp.type = 'lowpass';
    bedLp.frequency.setValueAtTime(140, ctx.currentTime);
    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0.35, ctx.currentTime);
    bedSrc.connect(bedLp);
    bedLp.connect(bedGain);
    bedGain.connect(sceneGain);

    src1.start();
    src2.start();
    bedSrc.start();
    lfo1.start();
    lfo2.start();

    return {
      scene: 'leaf',
      gain: sceneGain,
      cleanup: () => {
        [src1, src2, bedSrc, lfo1, lfo2].forEach((n) => {
          try {
            n.stop();
          } catch {
            // ignore
          }
          try {
            n.disconnect();
          } catch {
            // ignore
          }
        });
        [bp1, g1, depth1, bp2, g2, depth2, bedLp, bedGain, sceneGain].forEach((n) => {
          try {
            n.disconnect();
          } catch {
            // ignore
          }
        });
      },
    };
  }

  private createSceneHandle(
    ctx: AudioContext,
    target: AudioNode,
    scene: ResolvedSoundScene
  ): ActiveSceneHandle {
    switch (scene) {
      case 'snow':
        return this.createSnowScene(ctx, target);
      case 'cherry':
        return this.createCherryScene(ctx, target);
      case 'firefly':
        return this.createFireflyScene(ctx, target);
      case 'leaf':
        return this.createLeafScene(ctx, target);
    }
  }

  private fadeOutHandle(handle: ActiveSceneHandle, fadeSec: number): void {
    const ctx = this.ctx;
    if (!ctx) {
      handle.cleanup();
      return;
    }
    this.fadingHandles.add(handle);
    const now = ctx.currentTime;
    try {
      handle.gain.gain.cancelScheduledValues(now);
      handle.gain.gain.setValueAtTime(handle.gain.gain.value, now);
      handle.gain.gain.linearRampToValueAtTime(0, now + fadeSec);
    } catch {
      // ignore
    }
    window.setTimeout(() => {
      handle.cleanup();
      this.fadingHandles.delete(handle);
    }, Math.ceil(fadeSec * 1000) + 60);
  }

  async start(scene: ResolvedSoundScene, volume: number): Promise<boolean> {
    if (this.stopTimerId !== null) {
      window.clearTimeout(this.stopTimerId);
      this.stopTimerId = null;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return false;

    this.currentVolume = volume;
    this.currentScene = scene;

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
    } catch {
      return false;
    }

    const now = ctx.currentTime;
    this.playing = true;

    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(volumeToGain(volume), now + 0.45);

    if (this.activeHandle && this.activeHandle.scene === scene) {
      this.activeHandle.gain.gain.cancelScheduledValues(now);
      this.activeHandle.gain.gain.setValueAtTime(this.activeHandle.gain.gain.value, now);
      this.activeHandle.gain.gain.linearRampToValueAtTime(1, now + 0.45);
      return true;
    }

    if (this.activeHandle) {
      this.fadeOutHandle(this.activeHandle, 0.45);
      this.activeHandle = null;
    }

    const handle = this.createSceneHandle(ctx, this.masterGain, scene);
    handle.gain.gain.setValueAtTime(0, now);
    handle.gain.gain.linearRampToValueAtTime(1, now + 0.45);
    this.activeHandle = handle;
    return true;
  }

  switchScene(scene: ResolvedSoundScene): void {
    this.currentScene = scene;
    if (!this.playing || !this.ctx || !this.masterGain) return;
    if (this.activeHandle && this.activeHandle.scene === scene) return;

    const now = this.ctx.currentTime;
    if (this.activeHandle) {
      this.fadeOutHandle(this.activeHandle, 0.45);
    }

    const handle = this.createSceneHandle(this.ctx, this.masterGain, scene);
    handle.gain.gain.setValueAtTime(0, now);
    handle.gain.gain.linearRampToValueAtTime(1, now + 0.45);
    this.activeHandle = handle;
  }

  setVolume(volume: number): void {
    this.currentVolume = volume;
    if (!this.ctx || !this.masterGain || !this.playing) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(volumeToGain(volume), now, 0.06);
  }

  stop(): void {
    this.playing = false;
    if (this.stopTimerId !== null) {
      window.clearTimeout(this.stopTimerId);
      this.stopTimerId = null;
    }

    const ctx = this.ctx;
    const masterGain = this.masterGain;
    if (!ctx || !masterGain) return;

    const now = ctx.currentTime;
    try {
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(masterGain.gain.value, now);
      masterGain.gain.linearRampToValueAtTime(0, now + 0.28);
    } catch {
      // ignore
    }

    const handleToClean = this.activeHandle;
    this.activeHandle = null;

    this.stopTimerId = window.setTimeout(() => {
      this.stopTimerId = null;
      if (handleToClean) {
        handleToClean.cleanup();
      }
      this.fadingHandles.forEach((h) => h.cleanup());
      this.fadingHandles.clear();
      if (!this.playing && this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    }, 320);
  }

  playCompletionChime(kind: 'focus' | 'break', volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const trigger = () => {
      const notes =
        kind === 'focus'
          ? [523.25, 659.25, 783.99, 1046.5] // C5 E5 G5 C6
          : [783.99, 1046.5]; // G5 C6
      const now = ctx.currentTime;
      const peak = Math.max(0.06, Math.min(0.28, volume * 0.26));

      notes.forEach((freq, i) => {
        const start = now + i * 0.22;
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        osc.type = 'sine';
        overtone.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        overtone.frequency.setValueAtTime(freq * 2, start);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(peak, start + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 2.4);

        const go = ctx.createGain();
        go.gain.setValueAtTime(0.0001, start);
        go.gain.linearRampToValueAtTime(peak * 0.22, start + 0.015);
        go.gain.exponentialRampToValueAtTime(0.0001, start + 1.1);

        osc.connect(g);
        overtone.connect(go);
        g.connect(ctx.destination);
        go.connect(ctx.destination);

        osc.start(start);
        overtone.start(start);
        osc.stop(start + 2.5);
        overtone.stop(start + 1.2);
        osc.onended = () => {
          osc.disconnect();
          overtone.disconnect();
          g.disconnect();
          go.disconnect();
        };
      });
    };

    if (ctx.state === 'suspended') {
      ctx.resume().then(trigger).catch(() => {});
    } else {
      trigger();
    }
  }

  isPlaying(): boolean {
    return this.playing;
  }

  getCurrentScene(): ResolvedSoundScene {
    return this.currentScene;
  }

  getCurrentVolume(): number {
    return this.currentVolume;
  }

  /**
   * 实时获取低中频平均能量（归一化到 0..1），未播放时返回 0
   */
  getEnergyLevel(): number {
    if (!this.playing || !this.analyser) return 0;
    this.analyser.getByteFrequencyData(this.analyserData);
    const binCount = Math.min(28, this.analyserData.length);
    if (binCount <= 0) return 0;

    let sum = 0;
    for (let i = 0; i < binCount; i++) {
      sum += this.analyserData[i];
    }
    return Math.min(1, sum / (binCount * 255));
  }
}

export const ambientSoundEngine = new AmbientSoundEngine();
