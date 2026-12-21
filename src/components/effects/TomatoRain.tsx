import { prefersReducedMotion, startParticleLoop } from '@/lib/motionPresets';

/**
 * 番茄雨彩蛋特效（GPU translate3d + 帧率无关物理循环，支持减弱动效）
 */
export const createTomatoRain = () => {
  if (typeof document === 'undefined' || prefersReducedMotion()) {
    return;
  }

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.inset = '0';
  container.style.pointerEvents = 'none';
  container.style.zIndex = '9999';
  container.style.overflow = 'hidden';
  document.body.appendChild(container);

  const uid = Math.random().toString(36).slice(2, 8);
  const gradId = `tomato-rain-grad-${uid}`;
  const tomatoSvg = `
    <svg width="100%" height="100%" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="${gradId}" x1="50%" y1="0%" x2="50%" y2="100%">
          <stop stop-color="#FF6B6B" offset="0%"/>
          <stop stop-color="#EE5253" offset="100%"/>
        </linearGradient>
      </defs>
      <path d="M16,5 C23,5 29,10 29,19 C29,27 23,30 16,30 C9,30 3,27 3,19 C3,10 9,5 16,5 Z" fill="url(#${gradId})" stroke="#C0392B" stroke-width="0.5"/>
      <path d="M16,5 C16,5 12,1 9,3 C9,3 13,8 14,9 C14,9 15,3 16,4 C17,3 18,9 18,9 C19,8 23,3 23,3 C20,1 16,5 16,5 Z" fill="#2ECC71" stroke="#27AE60" stroke-width="0.5"/>
      <ellipse cx="12" cy="12" rx="3" ry="1.5" fill="rgba(255,255,255,0.3)" transform="rotate(-45 12 12)"/>
    </svg>
  `;

  interface RainTomato {
    el: HTMLDivElement;
    x: number;
    y: number;
    vy: number;
    gravity: number;
    rotation: number;
    rotSpeed: number;
    delay: number;
    swayAmp: number;
    swayFreq: number;
    swayPhase: number;
    active: boolean;
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const tomatoCount = 56;
  const items: RainTomato[] = [];

  for (let i = 0; i < tomatoCount; i++) {
    const el = document.createElement('div');
    el.innerHTML = tomatoSvg;
    const size = Math.random() * 15 + 16;
    el.style.position = 'absolute';
    el.style.left = '0px';
    el.style.top = '0px';
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    el.style.willChange = 'transform, opacity';
    el.style.opacity = '0';

    const startX = Math.random() * vw;
    const startY = -48;
    const rotation = Math.random() * 360;
    el.style.transform = `translate3d(${startX}px, ${startY}px, 0) rotate(${rotation}deg)`;
    container.appendChild(el);

    items.push({
      el,
      x: startX,
      y: startY,
      vy: 140 + Math.random() * 180,
      gravity: 160 + Math.random() * 140,
      rotation,
      rotSpeed: (Math.random() > 0.5 ? 1 : -1) * (90 + Math.random() * 150),
      delay: Math.random() * 2.4,
      swayAmp: 12 + Math.random() * 18,
      swayFreq: 1.5 + Math.random() * 1.5,
      swayPhase: Math.random() * Math.PI * 2,
      active: true,
    });
  }

  startParticleLoop((dt, elapsedSec) => {
    let alive = 0;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item.active) continue;

      if (elapsedSec < item.delay) {
        alive++;
        continue;
      }

      const localTime = elapsedSec - item.delay;
      item.vy += item.gravity * dt;
      item.y += item.vy * dt;
      item.rotation += item.rotSpeed * dt;

      const swayX = Math.sin(localTime * item.swayFreq + item.swayPhase) * item.swayAmp;
      const fadeIn = Math.min(1, localTime / 0.2);
      const fadeOut = item.y > vh - 120 ? Math.max(0, 1 - (item.y - (vh - 120)) / 180) : 1;
      const opacity = Math.min(fadeIn, fadeOut);

      if (item.y < vh + 70 && opacity > 0.01) {
        item.el.style.transform = `translate3d(${(item.x + swayX).toFixed(1)}px, ${item.y.toFixed(1)}px, 0) rotate(${item.rotation.toFixed(1)}deg)`;
        item.el.style.opacity = opacity.toFixed(3);
        alive++;
      } else {
        item.active = false;
        item.el.style.opacity = '0';
      }
    }

    if (alive === 0) {
      container.parentNode?.removeChild(container);
      return false;
    }
    return true;
  });
};
