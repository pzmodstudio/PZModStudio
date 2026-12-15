import { localStore } from './localStore';
import './clickRipple.css';

export const parseClickRipple = (raw: string | null): boolean => raw !== 'false';

export const clickRippleStore = localStore<boolean>('pz.clickRipple', parseClickRipple, (v) => v);

export const HOLD_AFTER_MS = 200;
const OUT_MS = 1000;

export const rippleAllowed = (on: boolean, root: { getAttribute: (name: string) => string | null }): boolean =>
  on && root.getAttribute('data-motion') !== 'reduced' && root.getAttribute('data-effects') !== 'reduced';

export const organicShape = (random: () => number = Math.random): string => {
  const r = () => Math.round(44 + random() * 12);
  return `${r()}% ${r()}% ${r()}% ${r()}% / ${r()}% ${r()}% ${r()}% ${r()}%`;
};

export const showRipple = (x: number, y: number, kind: 'main' | 'menu' = 'main') => {
  const dot = document.createElement('span');
  dot.className = 'pz-click-ripple';
  dot.dataset.kind = kind;
  dot.dataset.state = 'press';
  dot.setAttribute('aria-hidden', 'true');
  dot.style.left = `${x}px`;
  dot.style.top = `${y}px`;
  dot.style.borderRadius = organicShape();
  dot.style.rotate = `${Math.round(Math.random() * 360)}deg`;
  document.body.appendChild(dot);
  const holdTimer = window.setTimeout(() => {
    if (dot.dataset.state === 'press') dot.dataset.state = 'hold';
  }, HOLD_AFTER_MS);
  let gone = false;
  return () => {
    if (gone) return;
    gone = true;
    window.clearTimeout(holdTimer);
    const scale = getComputedStyle(dot).scale;
    dot.style.setProperty('--rip-from', scale && scale !== 'none' ? scale : '0.75');
    dot.dataset.state = 'out';
    const drop = () => dot.remove();
    dot.addEventListener('animationend', (e) => e.animationName === 'pz-rip-out' && drop());
    window.setTimeout(drop, OUT_MS + 200);
  };
};

export const installClickRipple = () => {
  const held = new Map<number, () => void>();
  const releaseAll = () => {
    held.forEach((release) => release());
    held.clear();
  };
  const down = (e: PointerEvent) => {
    if (e.button === 1 || e.button > 2) return;
    if (!rippleAllowed(clickRippleStore.get(), document.documentElement)) return;
    held.get(e.pointerId)?.();
    held.set(e.pointerId, showRipple(e.clientX, e.clientY, e.button ? 'menu' : 'main'));
  };
  const up = (e: PointerEvent) => {
    held.get(e.pointerId)?.();
    held.delete(e.pointerId);
  };
  window.addEventListener('pointerdown', down, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', up, true);
  window.addEventListener('blur', releaseAll);
  return () => {
    releaseAll();
    window.removeEventListener('pointerdown', down, true);
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', up, true);
    window.removeEventListener('blur', releaseAll);
  };
};
