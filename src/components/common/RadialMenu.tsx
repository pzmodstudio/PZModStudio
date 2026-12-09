import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, MoreHorizontal } from 'lucide-react';
import type { MenuItem, MenuSubject } from './ContextMenu';
import { DEAD_ZONE, LabelBox, MORE_SLOT, RingLevel, SLOTS, Slot, angleToSlot, arrowsToSlot, digitToSlot, dragSlot, fitCentre, isArrow, placeLabels, ringAt, ringBack, shortSubject, slotAngle } from './radialRules';
import './radial.css';

export const R_IN = 50;
export const R_OUT = 104;
/** How far the ring reaches from its centre, for keeping it inside the window. */
export const RADIAL_REACH = R_OUT + 12;

/** A right button held down: followed from the press itself, before the ring is drawn. */
export interface Press {
  x: number;
  y: number;
  down: boolean;
  moved: boolean;
  last: { x: number; y: number };
  on?: (kind: 'move' | 'up' | 'cancel') => void;
}

export const startPress = (e: PointerEvent): Press => {
  const p: Press = { x: e.clientX, y: e.clientY, down: true, moved: false, last: { x: e.clientX, y: e.clientY } };
  const target = e.target as Element | null;
  const follow = (ev: PointerEvent) => {
    p.last = { x: ev.clientX, y: ev.clientY };
    if (Math.hypot(ev.clientX - p.x, ev.clientY - p.y) >= DEAD_ZONE) p.moved = true;
  };
  const end = (kind: 'up' | 'cancel') => {
    if (!p.down) return;
    p.down = false;
    window.removeEventListener('pointermove', move, true);
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', cancel, true);
    window.removeEventListener('blur', cancel);
    target?.removeEventListener('lostpointercapture', cancel);
    p.on?.(kind);
  };
  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return;
    follow(ev);
    p.on?.('move');
  };
  const up = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return;
    follow(ev);
    end('up');
  };
  const cancel = () => end('cancel');
  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', cancel, true);
  window.addEventListener('blur', cancel);
  try {
    target?.setPointerCapture(e.pointerId);
    target?.addEventListener('lostpointercapture', cancel);
  } catch {
    // window listeners still see the release
  }
  return p;
};

const C = R_OUT + 2;
const pt = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return `${(C + r * Math.sin(a)).toFixed(2)} ${(C - r * Math.cos(a)).toFixed(2)}`;
};
const wedge = (s: Slot) => {
  const a = slotAngle(s);
  return `M ${pt(R_OUT, a - 22.5)} A ${R_OUT} ${R_OUT} 0 0 1 ${pt(R_OUT, a + 22.5)} L ${pt(R_IN, a + 22.5)} A ${R_IN} ${R_IN} 0 0 0 ${pt(R_IN, a - 22.5)} Z`;
};
const ANCHOR: Record<Slot, string> = {
  N: 'translate(-50%,-100%)', NE: 'translate(0,-100%)', E: 'translate(0,-50%)', SE: 'translate(0,0)',
  S: 'translate(-50%,0)', SW: 'translate(-100%,0)', W: 'translate(-100%,-50%)', NW: 'translate(-100%,-100%)',
};
/** Space between a label and the ring, and between labels. */
const LABEL_GAP = 4;

/** Centre text in lines that fit the hub: smaller and on two lines before any ellipsis. */
const CentreText: React.FC<{ text: string; maxLines?: number; className?: string }> = ({ text, maxLines = 2, className }) => {
  const fit = fitCentre(text, (R_IN - 8) * 2, maxLines);
  return (
    <span className={`pz-radial-fit ${className ?? ''}`} style={{ fontSize: fit.size }} title={text}>
      {fit.lines.map((l, i) => (
        <span key={i} className="pz-radial-fit-line">
          {l}
        </span>
      ))}
    </span>
  );
};
const at = (cx: number, cy: number, s: Slot, r: number) => {
  const a = (slotAngle(s) * Math.PI) / 180;
  return { left: cx + r * Math.sin(a), top: cy - r * Math.cos(a) };
};

/** The centre at rest: the clicked thing's picture or icon and its short name (full name on the ring's label). */
const RingSubject: React.FC<{ subject: MenuSubject }> = ({ subject }) => {
  const [broken, setBroken] = useState(false);
  const Icon = subject.icon;
  return (
    <span className="pz-radial-subject" aria-label={subject.label}>
      {subject.image && !broken ? (
        <img src={subject.image} alt="" className="pz-radial-subject-img" onError={() => setBroken(true)} />
      ) : (
        Icon && <Icon className="w-4 h-4" aria-hidden="true" />
      )}
      <CentreText text={shortSubject(subject.label, 36)} className="pz-radial-subject-name" maxLines={subject.image || Icon ? 2 : 3} />
    </span>
  );
};

interface Props {
  cx: number;
  cy: number;
  items: MenuItem[];
  press: Press | null;
  onSelect: (item: MenuItem) => void;
  onClose: () => void;
  /** What was clicked: its icon and short name sit in the centre while no direction is lit. */
  subject?: MenuSubject;
}

/** One ring on the way: the menu's own items or a group's, and which of their rings shows. */
interface Frame {
  items: MenuItem[];
  level: RingLevel;
  /** The group it opened, named in the centre beside Back. */
  title?: string;
}

/**
 * The ring. Eight actions or fewer show at once; past that SW is "More…", a further ring at the same
 * place (its centre says Back; Escape and Backspace go back too), and so on: never a plain list. An
 * item with `children` (a group: "Order…", "Lists and profiles…") opens a ring of its own.
 */
export const RadialMenu: React.FC<Props> = ({ cx, cy, items, press, onSelect, onClose, subject }) => {
  const { t } = useTranslation();
  const [stack, setStack] = useState<Frame[]>([{ items, level: 1 }]);
  if (stack[0].items !== items) setStack([{ items, level: 1 }]);
  const frame = stack[stack.length - 1];
  const level = frame.level;
  const nested = stack.length > 1 || level > 1;
  const { slots, more } = useMemo(() => ringAt(frame.items, frame.level), [frame]);
  const nextItem: MenuItem | null = more.length === 0 ? null : { label: t('contextMenu.more'), icon: MoreHorizontal, onSelect: () => undefined };
  const shown: Partial<Record<Slot, MenuItem>> = { ...slots, ...(nextItem ? { [MORE_SLOT]: nextItem } : {}) };
  const [hover, setHover] = useState<Slot | null>(null);
  const goTo = (to: Frame[]) => {
    setHover(null);
    setStack(to);
    rootRef.current?.focus();
  };
  const back = () => {
    const to = ringBack(level);
    if (to) goTo([...stack.slice(0, -1), { ...frame, level: to }]);
    else if (stack.length > 1) goTo(stack.slice(0, -1));
    else onClose();
  };
  const rootRef = useRef<HTMLDivElement>(null);
  const refs = useRef<Partial<Record<Slot, HTMLButtonElement | null>>>({});
  const held = useRef(new Set<string>());

  const activate = (s: Slot | null) => {
    const item = s ? shown[s] : undefined;
    if (!item) return nested && !s ? back() : onClose();
    if (item.disabled) return setHover(s);
    if (item === nextItem) return goTo([...stack.slice(0, -1), { ...frame, level: level + 1 }]);
    if (item.children?.length) return goTo([...stack, { items: item.children, level: 1, title: item.label }]);
    onSelect(item);
  };
  const slotAt = (x: number, y: number) => angleToSlot(x - cx, y - cy);

  // Held and moved: the direction lights; letting go picks it. A click without moving leaves it open.
  useEffect(() => {
    if (!press) return;
    const handle = (kind: 'move' | 'up' | 'cancel') => {
      if (kind === 'cancel') return onClose();
      const s = press.moved ? dragSlot(press, press.last) : null;
      if (kind === 'move') return setHover(s);
      if (press.moved) activate(s);
    };
    press.on = handle;
    return () => {
      press.on = undefined;
    };
  });

  useEffect(() => rootRef.current?.focus(), []);

  // Each label outward from its wedge, never over another label or the ring, never off the
  // window (radialRules placeLabels): measured at rest, placed before the first paint.
  const [placed, setPlaced] = useState<{ key: Frame; boxes: Partial<Record<Slot, LabelBox>> } | null>(null);
  useLayoutEffect(() => {
    const sizes: Partial<Record<Slot, { w: number; h: number }>> = {};
    for (const s of SLOTS) {
      const el = refs.current[s];
      if (el && shown[s]) sizes[s] = { w: el.offsetWidth, h: el.offsetHeight };
    }
    setPlaced({ key: frame, boxes: placeLabels(cx, cy, R_OUT, sizes, { width: window.innerWidth, height: window.innerHeight }, { gap: LABEL_GAP }) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame, cx, cy]);
  const boxes = placed?.key === frame ? placed.boxes : null;

  // A label that grows on hover (an unavailable item's reason) is moved in, never cut.
  useLayoutEffect(() => {
    for (const el of Object.values(refs.current)) {
      if (!el) continue;
      el.style.translate = '';
      if (!hover || el !== refs.current[hover]) continue;
      const r = el.getBoundingClientRect();
      const dx = Math.max(0, 4 - r.left) - Math.max(0, r.right - (window.innerWidth - 4));
      const dy = Math.max(0, 4 - r.top) - Math.max(0, r.bottom - (window.innerHeight - 4));
      if (dx || dy) el.style.translate = `${dx}px ${dy}px`;
    }
  }, [frame, hover, boxes]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const digit = digitToSlot(e.key);
    if (e.key === 'Escape' || e.key === 'Backspace') {
      e.preventDefault();
      back();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      onClose();
    } else if (digit) {
      e.preventDefault();
      activate(digit);
    } else if (isArrow(e.key)) {
      e.preventDefault();
      held.current.add(e.key);
      const s = arrowsToSlot(held.current);
      if (s) {
        setHover(s);
        refs.current[s]?.focus();
      }
    } else if ((e.key === 'Enter' || e.key === ' ') && hover) {
      e.preventDefault();
      activate(hover);
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (press?.down) return;
    const d = Math.hypot(e.clientX - cx, e.clientY - cy);
    const over = (e.target as Element).closest?.('[data-slot]')?.getAttribute('data-slot') as Slot | null;
    setHover(over ?? (d <= R_OUT + 6 && !(nested && d < R_IN - 4) ? slotAt(e.clientX, e.clientY) : null));
  };
  const onClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const d = Math.hypot(e.clientX - cx, e.clientY - cy);
    // On a further ring the whole hub says Back.
    if (d < (nested ? R_IN - 4 : DEAD_ZONE)) return back();
    if (d > R_OUT + 6) return onClose();
    activate(slotAt(e.clientX, e.clientY));
  };

  const caption = hover ? shown[hover] : undefined;
  const size = C * 2;

  return (
    <div
      ref={rootRef}
      role="menu"
      aria-label={nested ? `${t('contextMenu.label')}: ${frame.title ?? t('contextMenu.more')}` : t('contextMenu.label')}
      tabIndex={-1}
      className="pz-radial fixed inset-0 z-[100] outline-none"
      style={{ '--r-x': `${cx}px`, '--r-y': `${cy}px` } as React.CSSProperties}
      onKeyDown={onKeyDown}
      onKeyUp={(e) => held.current.delete(e.key)}
      onPointerMove={onPointerMove}
      onClick={onClick}
      onContextMenu={(e) => e.preventDefault()}
      onWheel={onClose}
    >
      <div key={`${stack.length}-${level}`} className="pz-radial-ring" style={{ left: cx - C, top: cy - C, width: size, height: size }}>
        <div className="pz-radial-glass" style={{ width: R_OUT * 2, height: R_OUT * 2, left: 2, top: 2 }} />
        <svg width={size} height={size} aria-hidden="true">
          {SLOTS.map((s) => {
            const item = shown[s];
            const cls = ['pz-radial-wedge', !item && (nested ? 'is-void' : 'is-empty'), item?.danger && 'is-danger', item?.disabled && 'is-off', hover === s && item && 'is-hi'].filter(Boolean).join(' ');
            return <path key={s} d={wedge(s)} className={cls} />;
          })}
          <circle cx={C} cy={C} r={R_IN - 4} className="pz-radial-hub" />
        </svg>
        <div className="pz-radial-caption" style={{ width: (R_IN - 8) * 2, height: (R_IN - 8) * 2, left: C - R_IN + 8, top: C - R_IN + 8 }} aria-live="polite">
          {caption ? (
            <>
              <CentreText text={caption.label} maxLines={caption.disabled ? 2 : 3} className="font-bold" />
              {caption.disabled && <span className="pz-radial-why">{t('contextMenu.unavailable')}</span>}
            </>
          ) : nested ? (
            <span className="pz-radial-back" aria-keyshortcuts="Escape Backspace">
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              {t('contextMenu.back')}
              {frame.title && <CentreText text={frame.title.replace(/…$/, '')} className="pz-radial-back-title" />}
            </span>
          ) : (
            subject && <RingSubject subject={subject} />
          )}
        </div>
      </div>
      {SLOTS.map((s, i) => {
        const item = shown[s];
        if (!item) return null;
        const Icon = item.icon;
        const icon = at(cx, cy, s, (R_IN + R_OUT) / 2);
        const label = at(cx, cy, s, s.length === 2 ? R_OUT + 2 : R_OUT + 8);
        const box = boxes?.[s];
        const cls = ['pz-radial-item', item.danger && 'is-danger', item.disabled && 'is-off', hover === s && 'is-hi'].filter(Boolean).join(' ');
        return (
          <React.Fragment key={s}>
            {Icon && <Icon className={`pz-radial-icon ${cls}`} style={{ left: icon.left - 9, top: icon.top - 9 }} aria-hidden="true" />}
            <button
              ref={(el) => {
                refs.current[s] = el;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              data-slot={s}
              aria-disabled={item.disabled || undefined}
              aria-keyshortcuts={String(i + 1)}
              aria-description={item.disabled ? item.disabledReason : item.title}
              title={item.disabled ? item.disabledReason : item.title}
              className={`pz-radial-label ${cls}`}
              style={box ? { left: box.x, top: box.y } : { left: label.left, top: label.top, transform: ANCHOR[s], visibility: 'hidden' }}
              onFocus={() => setHover(s)}
              onClick={(e) => {
                e.stopPropagation();
                activate(s);
              }}
            >
              {item.label}
              {item.disabled && item.disabledReason && hover === s && <span className="pz-radial-label-why">{item.disabledReason}</span>}
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
};
