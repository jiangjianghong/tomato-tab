/**
 * Win 11 Acrylic & Mica 光学引擎（高性能版）
 * 仅在初始化时离屏生成浅色 / 深色透明微米级磨砂噪点贴图并写入 CSS 变量，
 * 零常驻 pointermove / Style Recalc 开销。
 */

let initialized = false;

function generateTransparentGrain(maxAlpha: number, brightMin: number, brightMax: number, seedInit: number): string {
  if (typeof document === 'undefined') return 'none';
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return 'none';

  const img = ctx.createImageData(size, size);
  const data = img.data;
  let seed = seedInit >>> 0;

  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < data.length; i += 4) {
    const isLightPixel = rand() > 0.48;
    const tone = isLightPixel
      ? Math.round(brightMin + rand() * (255 - brightMin))
      : Math.round(rand() * brightMax);
    data[i] = tone;
    data[i + 1] = tone;
    data[i + 2] = tone;
    data[i + 3] = Math.round(rand() * maxAlpha);
  }

  ctx.putImageData(img, 0, 0);
  return `url("${canvas.toDataURL('image/png')}")`;
}

export function initWin11Acrylic(): void {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;

  try {
    const rootStyle = document.documentElement.style;
    const lightGrain = generateTransparentGrain(12, 210, 48, 133742);
    const darkGrain = generateTransparentGrain(10, 220, 32, 918273);
    rootStyle.setProperty('--acrylic-noise-light', lightGrain);
    rootStyle.setProperty('--acrylic-noise-dark', darkGrain);
  } catch {
    // 忽略无 Canvas 环境异常，CSS 自动保持优雅降级
  }
}
