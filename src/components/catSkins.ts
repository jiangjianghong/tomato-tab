/**
 * 可扩展的桌面小猫混合渲染皮肤配置表（2D 骨骼拆层 + 透明 WebP 精灵图）
 * - 全部资源采用 WebP：7 层 2D 骨骼无损 WebP（像素级零接缝色差），精灵图高画质 WebP（q=92）
 * - 7 层 2D 骨骼（2× 超采样 320×320）：驱动 idle / walk（60fps 真实四足侧序步态）
 * - sit:  7×4 / 5×5 / 5×4 精灵图（连续抬头仰望）
 * - run:  5×3 精灵图（15 帧四足腾跃奔跑，运行时按需触发加载）
 * - sleep / happy: 1×1 端坐闭眼微笑
 */

export const CAT_ASSET_VERSION = '2';

export type CatSizeKey = 'sm' | 'md' | 'lg';

export type CatClipKey = 'sit' | 'run' | 'sleep';

export const CAT_CLIP_KEYS: readonly CatClipKey[] = ['sit', 'run', 'sleep'];

export type CatRigPartKey =
  | 'farBackLeg'
  | 'farFrontLeg'
  | 'tail'
  | 'body'
  | 'nearBackLeg'
  | 'nearFrontLeg'
  | 'blinkEyes';

export const CAT_RIG_PART_ORDER: readonly CatRigPartKey[] = [
  'farBackLeg',
  'farFrontLeg',
  'tail',
  'body',
  'nearBackLeg',
  'nearFrontLeg',
  'blinkEyes',
];

export interface CatClipConfig {
  path: string; // 相对 public/ 的路径
  cols: number;
  rows: number;
  frames: number;
  legSpans?: number[]; // 每帧四足跨度（px），驱动奔跑腾空弧线与落地压缩
  pushOffSeqIdx?: number; // 蓄力蹬地帧下标（用于触发微尘与蓄力压扁）
}

export interface CatRigConfig {
  layers: Record<CatRigPartKey, string>; // 相对 public/ 的路径
  pivotsPct: Record<Exclude<CatRigPartKey, 'blinkEyes'>, { x: number; y: number }>;
}

export interface CatSkinConfig {
  id: string;
  name: string;
  bottomPadRatio: number; // 透明底边留白比例，确保猫爪严丝合缝贴地
  clips: Record<CatClipKey, CatClipConfig>;
  rig: CatRigConfig;
}

// 统一 320×320 坐标系（scale = 1.75 -> targetCx = 160, targetBotY = 304）
const makeRigPivot = (refCx: number, refBotY: number) => (sx: number, sy: number) => ({
  x: Number((((160 - refCx * 1.75 + sx * 1.75) / 320) * 100).toFixed(2)),
  y: Number((((304 - refBotY * 1.75 + sy * 1.75) / 320) * 100).toFixed(2)),
});

const calicoPivot = makeRigPivot(83.5, 165.8);
const ragdollPivot = makeRigPivot(86.4, 162.5);
const siamesePivot = makeRigPivot(86.0, 164.3);
const blackPivot = makeRigPivot(86.2, 162.9);

export const CAT_SKINS: CatSkinConfig[] = [
  {
    id: 'calico',
    name: '三花猫',
    bottomPadRatio: 8 / 160, // 0.05
    clips: {
      sit: {
        path: 'cat/calico_sit.webp',
        cols: 7,
        rows: 4,
        frames: 26,
      },
      run: {
        path: 'cat/calico_run.webp',
        cols: 5,
        rows: 3,
        frames: 15,
        legSpans: [147, 143, 141, 127, 122, 115, 104, 91, 83, 77, 112, 128, 136, 141, 146],
        pushOffSeqIdx: 9, // 原 F18 蜷缩蓄力蹬地帧
      },
      sleep: {
        path: 'cat/calico_sleep.webp',
        cols: 1,
        rows: 1,
        frames: 1,
      },
    },
    rig: {
      layers: {
        farBackLeg: 'cat/rig/far_back_leg.webp',
        farFrontLeg: 'cat/rig/far_front_leg.webp',
        tail: 'cat/rig/tail.webp',
        body: 'cat/rig/body.webp',
        nearBackLeg: 'cat/rig/near_back_leg.webp',
        nearFrontLeg: 'cat/rig/near_front_leg.webp',
        blinkEyes: 'cat/rig/blink_eyes.webp',
      },
      pivotsPct: {
        farBackLeg: calicoPivot(104, 128),
        farFrontLeg: calicoPivot(53, 128),
        tail: calicoPivot(129, 101),
        body: { x: 50, y: 56.25 },
        nearBackLeg: calicoPivot(129, 128),
        nearFrontLeg: calicoPivot(74, 128),
      },
    },
  },
  {
    id: 'ragdoll',
    name: '布偶猫',
    bottomPadRatio: 8 / 160, // 0.05
    clips: {
      sit: {
        path: 'cat/ragdoll/ragdoll_sit.webp',
        cols: 5,
        rows: 5,
        frames: 25,
      },
      run: {
        path: 'cat/ragdoll/ragdoll_run.webp',
        cols: 5,
        rows: 3,
        frames: 15,
        legSpans: [143, 140, 138, 126, 121, 97, 84, 83, 78, 83, 98, 124, 133, 137, 145],
        pushOffSeqIdx: 8, // 原 F14 蜷缩蓄力蹬地帧
      },
      sleep: {
        path: 'cat/ragdoll/ragdoll_sleep.webp',
        cols: 1,
        rows: 1,
        frames: 1,
      },
    },
    rig: {
      layers: {
        farBackLeg: 'cat/ragdoll/rig/far_back_leg.webp',
        farFrontLeg: 'cat/ragdoll/rig/far_front_leg.webp',
        tail: 'cat/ragdoll/rig/tail.webp',
        body: 'cat/ragdoll/rig/body.webp',
        nearBackLeg: 'cat/ragdoll/rig/near_back_leg.webp',
        nearFrontLeg: 'cat/ragdoll/rig/near_front_leg.webp',
        blinkEyes: 'cat/ragdoll/rig/blink_eyes.webp',
      },
      pivotsPct: {
        farBackLeg: ragdollPivot(96, 128),
        farFrontLeg: ragdollPivot(52, 128),
        tail: ragdollPivot(122, 96),
        body: { x: 50, y: 56.25 },
        nearBackLeg: ragdollPivot(125, 127),
        nearFrontLeg: ragdollPivot(72, 127),
      },
    },
  },
  {
    id: 'siamese',
    name: '暹罗猫',
    bottomPadRatio: 8 / 160, // 0.05
    clips: {
      sit: {
        path: 'cat/siamese/siamese_sit.webp',
        cols: 5,
        rows: 5,
        frames: 25,
      },
      run: {
        path: 'cat/siamese/siamese_run.webp',
        cols: 5,
        rows: 3,
        frames: 15,
        legSpans: [147, 147, 144, 131, 112, 101, 89, 85, 84, 84, 108, 124, 136, 145, 148],
        pushOffSeqIdx: 8, // 原 F15 蜷缩蓄力蹬地帧
      },
      sleep: {
        path: 'cat/siamese/siamese_sleep.webp',
        cols: 1,
        rows: 1,
        frames: 1,
      },
    },
    rig: {
      layers: {
        farBackLeg: 'cat/siamese/rig/far_back_leg.webp',
        farFrontLeg: 'cat/siamese/rig/far_front_leg.webp',
        tail: 'cat/siamese/rig/tail.webp',
        body: 'cat/siamese/rig/body.webp',
        nearBackLeg: 'cat/siamese/rig/near_back_leg.webp',
        nearFrontLeg: 'cat/siamese/rig/near_front_leg.webp',
        blinkEyes: 'cat/siamese/rig/blink_eyes.webp',
      },
      pivotsPct: {
        farBackLeg: siamesePivot(99, 128),
        farFrontLeg: siamesePivot(53, 128),
        tail: siamesePivot(123, 89),
        body: { x: 50, y: 56.25 },
        nearBackLeg: siamesePivot(128, 127),
        nearFrontLeg: siamesePivot(72, 127),
      },
    },
  },
  {
    id: 'black',
    name: '煤球',
    bottomPadRatio: 8 / 160, // 0.05
    clips: {
      sit: {
        path: 'cat/black/black_sit.webp',
        cols: 5,
        rows: 4,
        frames: 20,
      },
      run: {
        path: 'cat/black/black_run.webp',
        cols: 5,
        rows: 3,
        frames: 15,
        legSpans: [147, 138, 144, 141, 132, 121, 95, 78, 74, 84, 120, 133, 137, 142, 147],
        pushOffSeqIdx: 8, // 原 F15 蜷缩蓄力蹬地帧
      },
      sleep: {
        path: 'cat/black/black_sleep.webp',
        cols: 1,
        rows: 1,
        frames: 1,
      },
    },
    rig: {
      layers: {
        farBackLeg: 'cat/black/rig/far_back_leg.webp',
        farFrontLeg: 'cat/black/rig/far_front_leg.webp',
        tail: 'cat/black/rig/tail.webp',
        body: 'cat/black/rig/body.webp',
        nearBackLeg: 'cat/black/rig/near_back_leg.webp',
        nearFrontLeg: 'cat/black/rig/near_front_leg.webp',
        blinkEyes: 'cat/black/rig/blink_eyes.webp',
      },
      pivotsPct: {
        farBackLeg: blackPivot(101, 128),
        farFrontLeg: blackPivot(55, 128),
        tail: blackPivot(124, 90),
        body: { x: 50, y: 56.25 },
        nearBackLeg: blackPivot(128, 127),
        nearFrontLeg: blackPivot(75, 127),
      },
    },
  },
];

export const DEFAULT_CAT_SKIN_ID = 'calico';

export const CAT_SIZE_OPTIONS: Array<{ key: CatSizeKey; label: string; px: number }> = [
  { key: 'sm', label: '小巧', px: 96 },
  { key: 'md', label: '标准', px: 120 },
  { key: 'lg', label: '大只', px: 148 },
];

export function getCatSkinById(id: string | null | undefined): CatSkinConfig {
  return CAT_SKINS.find((skin) => skin.id === id) ?? CAT_SKINS[0];
}

export function getCatSizePx(sizeKey: CatSizeKey): number {
  return CAT_SIZE_OPTIONS.find((opt) => opt.key === sizeKey)?.px ?? 120;
}

/**
 * 计算 CSS background-position 百分比（搭配 background-size: (cols*100)% (rows*100)%）
 */
export function getClipFramePosition(
  frameIndex: number,
  cols: number,
  rows: number
): string {
  const safeIdx = Math.max(0, frameIndex);
  const col = safeIdx % cols;
  const row = Math.floor(safeIdx / cols);
  const xPct = cols > 1 ? (col / (cols - 1)) * 100 : 0;
  const yPct = rows > 1 ? (row / (rows - 1)) * 100 : 0;
  return `${xPct.toFixed(4)}% ${yPct.toFixed(4)}%`;
}
