import React, { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useWindowLayer } from '../../services/windows';
import type { ActiveTab } from '../../types';
import { readUiMode } from '../../utils/uiMode';
import { helpPlace, missingHint } from './helpPlaces';
import { goTo } from './goTo';
import { bindHelpHover } from './helpHover';
import './helpSpotlight.css';

/**
 * Help that points at the screen: a `[text](ui:id)` link in a help page lights up the element
 * marked `data-help="id"`, dimming the rest. Hover or focus shows it; a click keeps it.
 */
type Spot = { id: string; pinned: boolean; held?: boolean; find?: () => HTMLElement | null } | null;
let spot: Spot = null;
const subs = new Set<() => void>();
const set = (next: Spot) => {
  spot = next;
  subs.forEach((f) => f());
};
export const spotlight = {
  /** `find`: the element, for a term that names one without a `data-help` id. */
  show: (id: string, find?: () => HTMLElement | null) => set({ id, pinned: false, find }),
  pin: (id: string, find?: () => HTMLElement | null) => set({ id, pinned: true, find }),
  /** Kept until cleared by whoever holds it (the welcome tour): pointer and Esc leave it alone. */
  hold: (id: string, find?: () => HTMLElement | null) => set({ id, pinned: true, held: true, find }),  hide: (id: string) => {
    if (spot && !spot.pinned && spot.id === id) set(null);
  },
  clear: () => {
    if (spot) set(null);
  },
};
/** Where the lit target is on screen now (null: nothing lit, or not on screen). */
let target: { x: number; y: number; w: number; h: number } | null = null;
const targetSubs = new Set<() => void>();
const setTarget = (next: typeof target) => {
  if (next === target || (next && target && next.x === target.x && next.y === target.y && next.w === target.w && next.h === target.h)) return;
  target = next;
  targetSubs.forEach((f) => f());
};
export const useSpotTarget = () =>
  useSyncExternalStore(
    (f) => {
      targetSubs.add(f);
      return () => targetSubs.delete(f);
    },
    () => target
  );

const useSpot = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => spot
  );

export const useSpotHeld = (id: string | null): boolean => {
  const s = useSpot();
  return !!id && !!s && s.held === true && s.id === id;
};

/** On screen: in the page, outside the help, with a size. */
export const shownOnScreen = (el: HTMLElement | null | undefined): el is HTMLElement => {
  if (!el || !el.isConnected || el.closest('[data-help-panel]')) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
};

/** The first visible element with this marker, outside the help column. */
export const findHelpTarget = (id: string): HTMLElement | null => {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-help="${CSS.escape(id)}"], [data-goto="${CSS.escape(id)}"]`)) if (shownOnScreen(el)) return el;
  return null;
};
const findSpot = (s: NonNullable<Spot>) => (s.find ? s.find() : findHelpTarget(s.id));

const fewerEffects = () =>
  document.documentElement.getAttribute('data-effects') === 'reduced' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The screen in front, for saying where a target that is not on screen lives. */
export const HelpScreenContext = createContext<ActiveTab | null>(null);

/**
 * A help reference: hover or focus lights its target, leaving puts it out; a click keeps it lit.
 * `find` points at an element with no `data-help` id; `auto` is a bold word the help matched to
 * the screen by itself (it keeps the bold look, with a dotted line).
 */
export const HelpRef: React.FC<{ id: string; children: React.ReactNode; find?: () => HTMLElement | null; auto?: boolean }> = ({ id, children, find, auto }) => {
  const { t } = useTranslation();
  const screen = useContext(HelpScreenContext);
  const on = useSpot()?.id === id;
  const [tip, setTip] = useState<string | null>(null);
  const ref = useRef<HTMLButtonElement | null>(null);
  const latest = useRef({ id, find, screen });
  latest.current = { id, find, screen };
  const target = () => (latest.current.find ? latest.current.find() : findHelpTarget(latest.current.id));
  const hint = () => missingHint(helpPlace(latest.current.id), latest.current.screen, readUiMode() === 'simple');
  const say = (h: ReturnType<typeof hint>) =>
    t(h.key, { place: [h.label, h.sub].filter(Boolean).map((k) => t(k!)).join(' › ') }) + (h.reveal ? ` ${t('help.spot.clickToOpen')}` : '');
  const sayRef = useRef(say);
  sayRef.current = say;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return bindHelpHover(
      el,
      window,
      {
        show: () => {
          spotlight.show(latest.current.id, latest.current.find);
          setTip(target() ? null : sayRef.current(hint()));
        },
        hide: () => {
          spotlight.hide(latest.current.id);
          setTip(null);
        },
      },
      (p) => {
        const r = el.getBoundingClientRect();
        return p.clientX >= r.left && p.clientX <= r.right && p.clientY >= r.top && p.clientY <= r.bottom;
      }
    );
  }, [id]);

  const click = () => {
    spotlight.pin(id, find);
    if (target()) return;
    const h = hint();
    if (!h.reveal) return;
    void goTo({ screen: h.reveal.screen, sub: h.reveal.sub });
    window.setTimeout(() => setTip(target() ? null : t('help.spot.notNow')), 700);
  };

  return (
    <span className="relative">
      <button ref={ref} type="button" className={`pz-help-ref${auto ? ' pz-help-term' : ''}${on ? ' is-on' : ''}`} data-help-ref={id} onClick={click}>
        {auto ? <b className="text-slate-100">{children}</b> : children}
      </button>
      {tip && (
        <span role="tooltip" className="pz-help-ref-tip">
          {tip}
        </span>
      )}
    </span>
  );
};

export const SPOT_Z = 900;
type Box = { x: number; y: number; w: number; h: number };
const PAD = 6;

/** The dimmed screen with a soft hole and a ring around the target. Mounted once. */
export const HelpSpotlightLayer: React.FC = () => {
  const s = useSpot();
  const layer = useWindowLayer();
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
      const el = findSpot(s);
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
      const r = el?.getBoundingClientRect();
      setTarget(r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null);
      setShown(!!el);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      setTarget(null);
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
      if (!s.pinned || !b || (e.target as Element | null)?.closest?.('.pz-wiki-win')) return;
      const inside = e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h;
      if (inside) entered.current = true;
      else if (entered.current) spotlight.clear();
    };
    const onDown = (e: PointerEvent) => {
      if (s.pinned && !(e.target as Element | null)?.closest?.('.pz-help-ref, .pz-wiki-bar, .pz-wiki-win .pz-help-grip')) spotlight.clear();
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
  const dim = (
    <div className={`pz-spot${shown ? ' is-shown' : ''}`} aria-hidden="true" style={layer ? { zIndex: SPOT_Z } : undefined}>
      <svg width="100%" height="100%">
        <defs>
          <filter id="pz-spot-soft" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" />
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
  return layer ? createPortal(dim, layer) : dim;
};
