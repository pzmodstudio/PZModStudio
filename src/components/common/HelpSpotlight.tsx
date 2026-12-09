import React, { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { ActiveTab } from '../../types';
import { readUiMode } from '../../utils/uiMode';
import { helpPlace, missingHint, revealHelp } from './helpPlaces';
import './helpSpotlight.css';

/**
 * Help that points at the screen: a `[text](ui:id)` link in a help page lights up the element
 * marked `data-help="id"`, dimming the rest. Hover or focus shows it; a click keeps it.
 */
type Spot = { id: string; pinned: boolean; held?: boolean } | null;
let spot: Spot = null;
const subs = new Set<() => void>();
const set = (next: Spot) => {
  spot = next;
  subs.forEach((f) => f());
};
export const spotlight = {
  show: (id: string) => set({ id, pinned: false }),
  pin: (id: string) => set({ id, pinned: true }),
  /** Kept until cleared by whoever holds it (the welcome tour): pointer and Esc leave it alone. */
  hold: (id: string) => set({ id, pinned: true, held: true }),
  hide: (id: string) => {
    if (spot && !spot.pinned && spot.id === id) set(null);
  },
  clear: () => {
    if (spot) set(null);
  },
};
const useSpot = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => spot
  );

/** The first visible element with this marker, outside the help column. */
export const findHelpTarget = (id: string): HTMLElement | null => {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-help="${CSS.escape(id)}"]`)) {
    if (el.closest('[data-help-panel]')) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
};

const fewerEffects = () =>
  document.documentElement.getAttribute('data-effects') === 'reduced' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The screen in front, for saying where a target that is not on screen lives. */
export const HelpScreenContext = createContext<ActiveTab | null>(null);

export const HelpRef: React.FC<{ id: string; children: React.ReactNode }> = ({ id, children }) => {
  const { t } = useTranslation();
  const screen = useContext(HelpScreenContext);
  const on = useSpot()?.id === id;
  const [tip, setTip] = useState<string | null>(null);
  const hint = () => missingHint(helpPlace(id), screen, readUiMode() === 'simple');
  const say = (h: ReturnType<typeof hint>) =>
    t(h.key, { place: h.label ? t(h.label) : '' }) + (h.reveal ? ` ${t('help.spot.clickToOpen')}` : '');

  const enter = () => {
    spotlight.show(id);
    setTip(findHelpTarget(id) ? null : say(hint()));
  };
  const leave = () => {
    spotlight.hide(id);
    setTip(null);
  };
  const click = () => {
    spotlight.pin(id);
    if (findHelpTarget(id)) return;
    const h = hint();
    if (!h.reveal) return;
    revealHelp(h.reveal);
    window.setTimeout(() => setTip(findHelpTarget(id) ? null : t('help.spot.notNow')), 700);
  };

  return (
    <span className="relative">
      <button
        type="button"
        className={`pz-help-ref${on ? ' is-on' : ''}`}
        onPointerEnter={enter}
        onPointerLeave={leave}
        onFocus={enter}
        onBlur={leave}
        onClick={click}
      >
        {children}
      </button>
      {tip && (
        <span role="tooltip" className="pz-help-ref-tip">
          {tip}
        </span>
      )}
    </span>
  );
};

type Box = { x: number; y: number; w: number; h: number };
const PAD = 6;

/** A target behind the help column shows through it. */
const seeThrough = (el: HTMLElement | null) => {
  const panel = document.querySelector<HTMLElement>('[data-help-panel]');
  if (!panel) return;
  const r = el?.getBoundingClientRect();
  const p = panel.getBoundingClientRect();
  panel.toggleAttribute('data-see-through', !!r && r.right > p.left && r.left < p.right && r.bottom > p.top && r.top < p.bottom);
};

/** The dimmed screen with a soft hole and a ring around the target. Mounted once. */
export const HelpSpotlightLayer: React.FC = () => {
  const s = useSpot();
  const [box, setBox] = useState<Box | null>(null);
  const [shown, setShown] = useState(false);
  const entered = useRef(false);
  const boxRef = useRef<Box | null>(null);
  const lastId = useRef('');
  if (s) lastId.current = s.id;

  useEffect(() => {
    entered.current = false;
    if (!s) {
      setShown(false);
      return;
    }
    let raf = 0;
    let scrolled = false;
    const tick = () => {
      const el = findHelpTarget(s.id);
      if (el) {
        if (!scrolled) {
          scrolled = true;
          el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: fewerEffects() ? 'auto' : 'smooth' });
        }
        const r = el.getBoundingClientRect();
        const next = { x: r.left - PAD, y: r.top - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 };
        const b = boxRef.current;
        if (!b || b.x !== next.x || b.y !== next.y || b.w !== next.w || b.h !== next.h) {
          boxRef.current = next;
          setBox(next);
        }
      }
      seeThrough(el);
      setShown(!!el);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      seeThrough(null);
    };
  }, [s]);

  useEffect(() => {
    if (!s || s.held) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Something open above the pointer (the search, a right-click menu) takes this Esc first.
      if (document.querySelector('.pz-qs, .pz-radial, .pz-ctx-menu')) return;
      e.preventDefault();
      e.stopPropagation();
      spotlight.clear();
    };
    const onMove = (e: PointerEvent) => {
      const b = boxRef.current;
      if (!s.pinned || !b) return;
      const inside = e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h;
      if (inside) entered.current = true;
      else if (entered.current) spotlight.clear();
    };
    const onDown = (e: PointerEvent) => {
      if (s.pinned && !(e.target as Element | null)?.closest?.('.pz-help-ref')) spotlight.clear();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerdown', onDown, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown, true);
    };
  }, [s]);

  useEffect(() => () => spotlight.clear(), []);

  if (!box) return null;
  return (
    <div className={`pz-spot${shown ? ' is-shown' : ''}`} aria-hidden="true">
      <svg width="100%" height="100%">
        <defs>
          <filter id="pz-spot-soft" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="7" />
          </filter>
          <mask id="pz-spot-mask">
            <rect width="100%" height="100%" fill="white" />
            <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={12} fill="black" filter="url(#pz-spot-soft)" />
          </mask>
        </defs>
        <rect className="pz-spot-dim" width="100%" height="100%" mask="url(#pz-spot-mask)" />
      </svg>
      <div key={lastId.current} className="pz-spot-ring" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} />
    </div>
  );
};
