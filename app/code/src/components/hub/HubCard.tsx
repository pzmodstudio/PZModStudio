import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock, MoreHorizontal } from 'lucide-react';
import type { ThemeId } from '../../theme/appearance';
import { Button, Heading } from '../../theme/ui';
import { CARD_SIZES, CardSize, FRAMES, FrameId } from './hubWidgets';
import type { CardLook } from './hubLayout';
import { menuPanelClosed, useContextMenu } from '../common/ContextMenu';
import { hubCardMenu } from '../common/frameMenus';
import { LIGHT_FACE_MIN_ALPHA, deviceVars, isDeviceFrame, isHubDevice, isLightDevice } from '../../theme/deviceFrames';
import { DeviceDeco } from '../common/DeviceDeco';
import { familyOf, zoomOf } from './cardLook';
import type { Span } from './hubReflow';
import { CardTextLook } from './CardTextLook';
import { usePopPlace } from './popPlace';
import { createPortal } from 'react-dom';

const INK: FrameId[] = ['paper', 'folder', 'clip'];

export interface CardControls {
  setSize: (size: CardSize) => void;
  setLook: (look: CardLook) => void;
  resetLook: () => void;
  resetText: () => void;
  step: (dir: -1 | 1) => void;
  remove: () => void;
  dragStart: () => void;
  drop: (after: boolean) => void;
}

interface HubCardProps {
  id: string;
  title: string;
  icon?: React.ElementType;
  right?: React.ReactNode;
  size: CardSize;
  span?: Span;
  look: CardLook;
  themeFrame: FrameId;
  theme: ThemeId;
  locked: boolean;
  controls: CardControls;
  dragging: boolean;
  children: React.ReactNode;
}

/** One card of the Hub: its frame, its ⋯ menu (size, frame, transparency, place), face down without a profile. */
export const HubCard: React.FC<HubCardProps> = ({ id, title, icon: Icon, right, size, span = 'narrow', look, themeFrame, theme, locked, controls, dragging, children }) => {
  const { t } = useTranslation();
  const showMenu = useContextMenu();
  const [open, setOpen] = useState(false);
  const [drop, setDrop] = useState<'before' | 'after' | null>(null);
  // Only the heading picks the card up: text in a note or a field selects as usual.
  const grab = useRef(false);
  const popRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const place = usePopPlace(open, cardRef, popRef);
  const frame: FrameId = locked ? '' : (look.frame ?? themeFrame);
  // A light face (table radio, parchment) never thinner than this: its dark ink must read.
  const alpha = isLightDevice(frame) ? Math.max(LIGHT_FACE_MIN_ALPHA, look.alpha ?? 1) : (look.alpha ?? 1);
  const device = isDeviceFrame(frame);
  // Every frame but the plain panel is a device a kit may draw instead (deviceFrames.HUB_DEVICES).
  const kitDevice = isHubDevice(frame) ? frame : undefined;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setOpen(false);
        menuPanelClosed(false);
      }
    };
    // Escape: back to the right-click menu it was opened from, when it was.
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      menuPanelClosed(true);
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);

  const frameClass = frame === '' ? 'pz-panel pz-surface-glass hub-frame-glass' : `hub-frame-${frame}${device ? ' pz-device' : ''}${INK.includes(frame) || isLightDevice(frame) ? ' hub-ink' : ''}`;
  const side = (e: React.DragEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return e.clientX > r.left + r.width / 2 ? 'after' : 'before';
  };

  return (
    <div
      data-help="hub.card"
      className={`hub-slot pz-enter-slide hub-size-${size}${dragging ? ' hub-dragging' : ''}${drop ? ` hub-drop-${drop}` : ''}`}
      data-frame={frame}
      data-span={span}
      data-menu-subject="card"
      data-menu-label={title}
      draggable={!open}
      onContextMenu={(e) => showMenu(e, hubCardMenu(t, { card: title, onLook: () => setOpen(true), onStep: controls.step, onRemove: controls.remove }), { label: title, icon: Icon })}
      onDragEnd={() => (grab.current = false)}
      onDragStart={(e) => {
        if (!grab.current) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', id);
        controls.dragStart();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDrop(side(e));
      }}
      onDragLeave={() => setDrop(null)}
      onDrop={(e) => {
        e.preventDefault();
        setDrop(null);
        controls.drop(side(e) === 'after');
      }}
    >
      <section
        ref={cardRef}
        aria-label={title}
        data-label={t(`hub.tab.${id}`)}
        className={`hub-card ${frameClass}${kitDevice ? ' pz-device-frame' : ''}${locked ? ' is-locked' : ''}`}
        style={{ '--hub-alpha': alpha, ...(device ? deviceVars(frame) : {}) } as React.CSSProperties}
        data-device={kitDevice}
        data-card={id}
        data-density={look.density}
      >
        {device && !locked && <DeviceDeco frame={frame} />}
        {locked ? (
          <div className="hub-locked">
            {theme === 'survival' ? (
              <span className="hub-secret">{t('hub.locked.secret')}</span>
            ) : (
              <span className="flex items-center gap-2 text-sm font-bold text-slate-300">
                <Lock className="w-4 h-4" aria-hidden="true" /> {title}
              </span>
            )}
            <span className="pz-quiet text-[11px] text-slate-400">{t('hub.locked.hint')}</span>
          </div>
        ) : (
          <div className="hub-body" data-font={look.font} style={{ zoom: zoomOf(look.scale), '--hub-font': familyOf(look.font) } as React.CSSProperties}>
            <div onMouseDown={() => (grab.current = true)} onMouseUp={() => (grab.current = false)} className="cursor-grab" title={t('hub.menu.dragHint')}>
            <Heading as="h2" className="text-[11px] mb-3 pr-8" right={right}>
              {Icon && <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              <span className="truncate">{title}</span>
            </Heading>
            </div>
            {children}
          </div>
        )}
      </section>
      <button data-tone="neutral"
        type="button"
        className="pz-btn pz-btn-icon hub-menu-btn"
        aria-expanded={open}
        aria-label={t('hub.menu.title', { card: title })}
        title={t('hub.menu.title', { card: title })}
        onClick={() => setOpen((o) => !o)}
      >
        <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
      </button>
      {open && createPortal(
        <div
          ref={popRef}
          className="pz-menu hub-pop"
          role="dialog"
          aria-label={t('hub.menu.title', { card: title })}
          style={{ position: 'fixed', left: place?.left ?? -9999, top: place?.top ?? 0, right: 'auto', maxHeight: place?.maxHeight, visibility: place ? 'visible' : 'hidden' }}
        >
          <b className="text-[12px]">{t('hub.menu.title', { card: title })}</b>
          {!locked && (
            <>
              <label>
                {t('hub.menu.frame')}
                <select className="pz-input pz-field px-2 py-1 text-xs" value={look.frame ?? themeFrame} onChange={(e) => controls.setLook({ ...look, frame: e.target.value as FrameId })}>
                  {FRAMES.map((f) => (
                    <option key={f || 'glass'} value={f}>
                      {t(`hub.frame.${f || (theme === 'survival' ? 'glass' : 'plain')}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t('hub.menu.alpha', { pct: Math.round(alpha * 100) })}
                <input type="range" min={0.15} max={1} step={0.05} value={alpha} onChange={(e) => controls.setLook({ ...look, alpha: Number(e.target.value) })} />
              </label>
            </>
          )}
          <label>
            {t('hub.menu.size')}
            <select className="pz-input pz-field px-2 py-1 text-xs" value={size} onChange={(e) => controls.setSize(e.target.value as CardSize)}>
              {CARD_SIZES.map((s) => (
                <option key={s} value={s}>
                  {t(`hub.size.${s}`)}
                </option>
              ))}
            </select>
          </label>
          {!locked && <CardTextLook look={look} onChange={controls.setLook} onReset={controls.resetText} />}
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" onClick={() => controls.step(-1)}>{t('hub.menu.earlier')}</Button>
            <Button size="sm" onClick={() => controls.step(1)}>{t('hub.menu.later')}</Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(look.frame !== undefined || look.alpha !== undefined) && (
              <Button size="sm" onClick={controls.resetLook}>{t('hub.menu.asTheme')}</Button>
            )}
            <Button tone="danger"
              size="sm"
              onClick={() => {
                setOpen(false);
                controls.remove();
              }}
            >
              {t('hub.menu.remove')}
            </Button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
};
