import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, MoreHorizontal } from 'lucide-react';
import type { MenuItem, MenuSubject } from './ContextMenu';
import { CENTRE_GAP, CentreLayout, DEAD_ZONE, LabelBox, MORE_SLOT, RingLevel, SLOTS, Slot, angleToSlot, arrowsToSlot, centreLayout, digitToSlot, dragSlot, isArrow, lineHeight, placeLabels, ringAt, shortSubject, slotAngle } from './radialRules';
import { MenuStep, RingState, framesFor, moveRing, pathOf, ringKeys } from './menuPlace';
import { toneOf } from './menuTone';
import { playUi } from '../../services/uiSound';
import './menuFx.css';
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

/**
 * The circle the centre's content stays inside (the hub less its stroke and a little air): the
 * icon and the name are laid out row by row to its width at their height (radialRules centreLayout).
 */
export const CENTRE_R = R_IN - 7;

/** The centre's name in the lines its layout chose, each at the layout's size. */
const CentreText: React.FC<{ text: string; layout: CentreLayout; className?: string }> = ({ text, layout, className }) => (
  <span className={`pz-radial-fit ${className ?? ''}`} style={{ fontSize: layout.size, lineHeight: `${lineHeight(layout.size)}px`, gap: CENTRE_GAP }} title={text}>
    {layout.lines.map((l, i) => (
      <span key={i} className="pz-radial-fit-line">
        {l}
      </span>
    ))}
  </span>
);
const at = (cx: number, cy: number, s: Slot, r: number) => {
  const a = (slotAngle(s) * Math.PI) / 180;
  return { left: cx + r * Math.sin(a), top: cy - r * Math.cos(a) };
};

/** The centre at rest: the clicked thing's picture or icon and its short name (full name on the ring's label). */
const RingSubject: React.FC<{ subject: MenuSubject }> = ({ subject }) => {
  const [broken, setBroken] = useState(false);
  const Icon = subject.icon;
  const picture = !!subject.image && !broken;
  const text = shortSubject(subject.label, 44);
  const layout = centreLayout(text, { radius: CENTRE_R, icon: picture ? 26 : Icon ? 16 : 0 });
  const box = { width: layout.icon, height: layout.icon };
  return (
    <span className="pz-radial-subject" aria-label={subject.label} style={{ gap: CENTRE_GAP }}>
      {picture ? (
        <img src={subject.image!} alt="" className="pz-radial-subject-img" style={box} onError={() => setBroken(true)} />
      ) : (
        Icon && <Icon className="pz-radial-centre-icon" style={box} aria-hidden="true" />
      )}
      <CentreText text={text} layout={layout} className="pz-radial-subject-name" />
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
  /** The rings to open on (a menu brought back after a panel it opened closed). */
  path?: MenuStep[] | null;
  /** Each time the ring shown changes: where it is now. */
  onPath?: (path: MenuStep[]) => void;
  /** Closed and fading out: shown, no longer answering. */
  closing?: boolean;
  /** Closing because an item was picked: the lit one is marked data-state="chosen" while it fades. */
  chosen?: boolean;
}

/** How far a lit wedge lifts outward, in pixels. */
const LIFT = 4;
const liftOf = (s: Slot) => {
  const a = (slotAngle(s) * Math.PI) / 180;
  return { '--lx': `${(LIFT * Math.sin(a)).toFixed(2)}px`, '--ly': `${(-LIFT * Math.cos(a)).toFixed(2)}px` };
};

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
export const RadialMenu: React.FC<Props> = ({ cx, cy, items, press, onSelect, onClose, subject, path, onPath, closing, chosen }) => {
  const { t } = useTranslation();
  const [stack, setStack] = useState<Frame[]>(() => framesFor(items, path));
  if (stack[0].items !== items) setStack(framesFor(items, path));
  useEffect(() => onPath?.(pathOf(stack)), [stack, onPath]);
  const frame = stack[stack.length - 1];
  const level = frame.level;
  const nested = stack.length > 1 || level > 1;
  const { slots, more } = useMemo(() => ringAt(frame.items, frame.level), [frame]);
  const nextItem: MenuItem | null = more.length === 0 ? null : { label: t('contextMenu.more'), icon: MoreHorizontal, onSelect: () => undefined };
  const shown: Partial<Record<Slot, MenuItem>> = { ...slots, ...(nextItem ? { [MORE_SLOT]: nextItem } : {}) };
  const [hover, setHover] = useState<Slot | null>(null);
  const [pressed, setPressed] = useState<Slot | null>(null);
  const [ptr, setPtr] = useState<{ x: number; y: number } | null>(null);
  /** Which way the last ring change went: its ring comes from inside (deeper) or outside (back). */
  const [dir, setDir] = useState<'in' | 'deeper' | 'back'>('in');
  // A ring change starts clean: nothing lit or pressed on the new ring (radial ringKeys: the old
  // ring's elements are all replaced, none kept over from the one before).
  const goTo = (move: Parameters<typeof moveRing<Frame>>[1]) => {
    const next: RingState<Frame> | null = moveRing<Frame>({ stack, hover, pressed, dir }, move);
    if (!next) return onClose();
    setHover(next.hover);
    setPressed(next.pressed);
    setDir(next.dir);
    setStack(next.stack);
    playUi(next.dir === 'deeper' ? 'sub-in' : 'sub-out');
    rootRef.current?.focus();
  };
  const back = () => goTo({ back: true });
  const rootRef = useRef<HTMLDivElement>(null);
  const refs = useRef<Partial<Record<Slot, HTMLButtonElement | null>>>({});
  const held = useRef(new Set<string>());

  const activate = (s: Slot | null) => {
    const item = s ? shown[s] : undefined;
    if (!item) return nested && !s ? back() : onClose();
    if (item.disabled) return setHover(s);
    if (item === nextItem) return goTo({ more: true });
    if (item.children?.length) return goTo({ into: { items: item.children, title: item.label } });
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

  // A soft tick each time another direction lights.
  useEffect(() => {
    if (hover && shown[hover] && !closing) playUi('hover');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hover, frame]);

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
  }, [frame, hover, boxes, ptr]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const digit = digitToSlot(e.key);
    if (e.key === 'Escape' || e.key === 'Backspace') {
      // Back one ring: the app's own Escape (which closes every menu) must not see it too.
      e.preventDefault();
      e.stopPropagation();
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
    setPtr({ x: e.clientX, y: e.clientY });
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

  // What a kit can draw each place by: hover (lit), press (held down), chosen (picked, while the ring fades).
  const stateOf = (s: Slot): 'hover' | 'press' | 'chosen' | undefined =>
    !shown[s] ? undefined : closing && chosen && hover === s ? 'chosen' : pressed === s ? 'press' : hover === s ? 'hover' : undefined;
  const caption = hover ? shown[hover] : undefined;
  const CaptionIcon = caption?.icon;
  const captionLayout = caption ? centreLayout(caption.label, { radius: CENTRE_R, icon: CaptionIcon ? 16 : 0, note: caption.disabled ? t('contextMenu.unavailable') : undefined }) : null;
  const backTitle = frame.title?.replace(/…$/, '') ?? '';
  const backLayout = nested && backTitle ? centreLayout(backTitle, { radius: CENTRE_R - 8, maxLines: 2, sizes: [10, 9, 8] }) : null;
  const size = C * 2;
  // Two sibling groups, each replaced whole when the ring changes: their keys must differ from
  // each other (a shared key let React keep the old ring's lit "More…" wedge on screen).
  const keys = ringKeys(pathOf(stack));
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const d = Math.hypot(e.clientX - cx, e.clientY - cy);
    const over = (e.target as Element).closest?.('[data-slot]')?.getAttribute('data-slot') as Slot | null;
    const s = over ?? (d >= R_IN - 4 && d <= R_OUT + 6 ? slotAt(e.clientX, e.clientY) : null);
    setPressed(s && shown[s] && !shown[s]?.disabled ? s : null);
  };

  return (
    <div
      ref={rootRef}
      role="menu"
      aria-label={nested ? `${t('contextMenu.label')}: ${frame.title ?? t('contextMenu.more')}` : t('contextMenu.label')}
      tabIndex={-1}
      className={`pz-radial fixed inset-0 z-[100] outline-none${closing ? ' is-closing' : ''}`}
      aria-hidden={closing || undefined}
      data-leaving={closing ? 'true' : undefined}
      style={{ '--r-x': `${cx}px`, '--r-y': `${cy}px` } as React.CSSProperties}
      onKeyDown={onKeyDown}
      onKeyUp={(e) => held.current.delete(e.key)}
      onPointerMove={onPointerMove}
      onPointerDown={onPointerDown}
      onPointerUp={() => setPressed(null)}
      onPointerLeave={() => setPressed(null)}
      onClick={onClick}
      onContextMenu={(e) => e.preventDefault()}
      onWheel={onClose}
    >
      <div key={keys.ring} className={`pz-radial-ring${dir === 'in' ? '' : ` is-${dir}`}`} style={{ left: cx - C, top: cy - C, width: size, height: size }}>
        <div className="pz-radial-glass" style={{ width: R_OUT * 2, height: R_OUT * 2, left: 2, top: 2 }} />
        <svg width={size} height={size} aria-hidden="true" style={{ '--c': `${C}px` } as React.CSSProperties}>
          {SLOTS.map((s) => {
            const item = shown[s];
            if (!item || item.disabled) return null;
            return <path key={`g-${s}`} d={wedge(s)} data-tone={toneOf(item)} className={`pz-radial-glow${hover === s ? ' is-hi' : ''}`} data-state={stateOf(s)} style={liftOf(s) as React.CSSProperties} />;
          })}
          {SLOTS.map((s, i) => {
            const item = shown[s];
            const cls = ['pz-radial-wedge pz-radial-sector', !item && (nested ? 'is-void' : 'is-empty'), item?.danger && 'is-danger', item?.disabled && 'is-off', hover === s && item && 'is-hi', pressed === s && item && 'is-press'].filter(Boolean).join(' ');
            return <path key={s} d={wedge(s)} className={cls} data-tone={item ? toneOf(item) : 'neutral'} data-state={stateOf(s)} style={{ ...liftOf(s), '--i': i } as React.CSSProperties} />;
          })}
          <circle cx={C} cy={C} r={R_IN - 4} className="pz-radial-hub pz-radial-centre" data-tone={caption ? toneOf(caption) : undefined} />
        </svg>
        <div className="pz-radial-caption" style={{ width: CENTRE_R * 2, height: CENTRE_R * 2, left: C - CENTRE_R, top: C - CENTRE_R, gap: CENTRE_GAP }} aria-live="polite">
          {caption && captionLayout ? (
            <>
              {CaptionIcon && captionLayout.icon > 0 && (
                <CaptionIcon className="pz-radial-caption-icon" style={{ width: captionLayout.icon, height: captionLayout.icon }} data-tone={toneOf(caption)} aria-hidden="true" />
              )}
              <CentreText text={caption.label} layout={captionLayout} className="font-bold" />
              {caption.disabled && (
                <span className="pz-radial-why" style={{ fontSize: captionLayout.noteSize, lineHeight: `${lineHeight(captionLayout.noteSize)}px`, whiteSpace: 'nowrap' }}>
                  {captionLayout.rows.find((r) => r.kind === 'note')?.text ?? t('contextMenu.unavailable')}
                </span>
              )}
            </>
          ) : nested ? (
            <span className="pz-radial-back" aria-keyshortcuts="Escape Backspace">
              <ArrowLeft className="pz-radial-centre-icon" style={{ width: 14, height: 14 }} aria-hidden="true" />
              {t('contextMenu.back')}
              {backLayout && <CentreText text={backTitle} layout={backLayout} className="pz-radial-back-title" />}
            </span>
          ) : (
            subject && <RingSubject subject={subject} />
          )}
        </div>
      </div>
      <div key={keys.labels} style={{ display: 'contents' }}>
      {SLOTS.map((s, i) => {
        const item = shown[s];
        if (!item) return null;
        const tone = toneOf(item);
        const Icon = item.icon;
        const icon = at(cx, cy, s, (R_IN + R_OUT) / 2);
        const label = at(cx, cy, s, s.length === 2 ? R_OUT + 2 : R_OUT + 8);
        const box = boxes?.[s];
        const cls = ['pz-radial-item', item.danger && 'is-danger', item.disabled && 'is-off', hover === s && 'is-hi', pressed === s && 'is-press'].filter(Boolean).join(' ');
        const tip = hover === s && ptr ? { left: ptr.x + 16, top: ptr.y + 18 } : null;
        return (
          <React.Fragment key={s}>
            {Icon && <Icon className={`pz-radial-icon ${cls}`} data-tone={tone} data-state={stateOf(s)} style={{ left: icon.left - 9, top: icon.top - 9, ...liftOf(s), '--i': i } as React.CSSProperties} aria-hidden="true" />}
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
              className={`pz-radial-label ${cls}${hover === s ? '' : ' is-rest'}${tip ? ' is-tip' : ''}`}
              data-tone={tone}
              data-state={stateOf(s)}
              style={{ ...(tip ?? (box ? { left: box.x, top: box.y } : { left: label.left, top: label.top, transform: ANCHOR[s], visibility: 'hidden' as const })), '--i': i } as unknown as React.CSSProperties}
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
    </div>
  );
};
