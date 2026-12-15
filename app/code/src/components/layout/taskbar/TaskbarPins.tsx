import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronsRight, Pin as PinIcon, PinOff, Star, X } from 'lucide-react';
import { getPins, pinHintOff, savePins } from '../../../services/pins';
import { Pin, movePin, pinKey, removePin, stepPin } from '../../../utils/pins';
import { fitPins } from '../../../utils/taskbar';
import { setWindowsSlot } from '../../../services/taskbar';
import { MenuItem, useContextMenu } from '../../common/ContextMenu';
import { PinHostProps, usePinModel } from '../usePinModel';
import { menuEventAt, useBarTip } from './useBarTip';
import { barMenuItems } from '../../../services/screenMenu';
import '../pins.css';

const SLOT = 36;
const MORE = 36;
const FAV_TOGGLE = 50;
const SPARE = 8;

/** The pins and the active profile's favourites, in a row on the bar; what does not fit goes under "»". */
export const TaskbarPins: React.FC<PinHostProps & { side: 'bottom' | 'top' }> = ({ side, ...host }) => {
  const { t } = useTranslation();
  const tip = useBarTip(side);
  const m = usePinModel(host, tip.hide);
  const { state, pinned, pics, nameOf, iconOf, locked, onOpen } = m;
  const showMenu = useContextMenu();
  const hintOff = pinHintOff.use();
  const [drag, setDrag] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ key: string; after: boolean } | null>(null);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const refocus = useRef<string | null>(null);
  useEffect(() => {
    if (refocus.current) refs.current[refocus.current]?.focus();
    refocus.current = null;
  });

  // The row's room, less the open windows' buttons right after the pins.
  const box = useRef<HTMLDivElement | null>(null);
  const outer = useRef<HTMLDivElement | null>(null);
  const [tail, setTail] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [tailW, setTailW] = useState(0);
  useLayoutEffect(() => {
    const el = outer.current;
    if (!el) return;
    const fit = () => setWidth(el.clientWidth);
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  useLayoutEffect(() => {
    setWindowsSlot(tail);
    if (!tail) return;
    const fit = () => setTailW(tail.offsetWidth);
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(tail);
    return () => {
      watch.disconnect();
      setWindowsSlot(null);
    };
  }, [tail]);

  const favs = state.favorites ? m.favPins : [];
  const entries = [...state.pins.map((p) => ({ p, own: true })), ...favs.map((p) => ({ p, own: false }))];
  const fit = width ? fitPins(entries.length, width - tailW - SPARE - (m.hasFavs ? FAV_TOGGLE : 0), SLOT, MORE) : entries.length;
  const shown = entries.slice(0, fit);
  const folded = entries.slice(fit);

  const focusStep = (el: HTMLElement, dir: -1 | 1) => {
    const all = Array.from(box.current?.querySelectorAll<HTMLElement>('[data-bar-pin]') ?? []);
    all[all.indexOf(el) + dir]?.focus();
  };

  const item = (p: Pin, own: boolean) => {
    const key = pinKey(p);
    const gone = m.gone(p);
    const isLocked = !gone && locked(p);
    const name = nameOf(p);
    const label = [`${name} · ${t(`nav.pins.kind.${p.kind}`)}`, gone ? t('nav.pins.goneHintBar') : isLocked ? t('nav.locked') : own ? t('nav.pins.rowHintBar') : t('starred.openInList')].join('\n');
    const Icon = iconOf(p);
    const pic = pics[key] ?? p.img;
    const edge = drop?.key === key ? drop.after : null;
    return (
      <div
        key={key}
        role="listitem"
        className={`relative shrink-0 ${drag === key ? 'opacity-40' : ''}`}
        draggable={own}
        onDragStart={(e) => {
          tip.hide();
          setDrag(key);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', key);
        }}
        onDragEnd={() => {
          setDrag(null);
          setDrop(null);
        }}
        onDragOver={(e) => {
          if (!own || !drag || drag === key || !pinned.has(drag)) return;
          e.preventDefault();
          const r = e.currentTarget.getBoundingClientRect();
          const after = e.clientX > r.left + r.width / 2;
          if (drop?.key !== key || drop.after !== after) setDrop({ key, after });
        }}
        onDrop={(e) => {
          e.preventDefault();
          const r = e.currentTarget.getBoundingClientRect();
          if (own && drag && drag !== key) savePins(movePin(getPins(), drag, key, e.clientX > r.left + r.width / 2));
          setDrag(null);
          setDrop(null);
        }}
        onContextMenu={(e) => (own ? m.pinMenu(e, p, gone, { back: t('nav.pins.moveLeft'), forward: t('nav.pins.moveRight'), sideways: true }) : m.favMenu(e, p))}
      >
        {edge !== null && <span className={`absolute top-1 bottom-1 w-0.5 rounded-full bg-emerald-400 pointer-events-none z-10 ${edge ? '-right-[2px]' : '-left-[2px]'}`} aria-hidden="true" />}
        <button
          ref={(el) => {
            refs.current[key] = el;
          }}
          type="button"
          data-bar-pin
          {...tip.bind(label)}
          onClick={() => !gone && !isLocked && onOpen(p)}
          onKeyDown={(e) => {
            if (own && gone && (e.key === 'Delete' || e.key === 'Backspace')) {
              e.preventDefault();
              tip.hide();
              savePins(removePin(getPins(), key));
              return;
            }
            const sideways = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
            if (!sideways) return;
            e.preventDefault();
            const dir = e.key === 'ArrowLeft' ? -1 : 1;
            if (!e.altKey) return focusStep(e.currentTarget, dir);
            if (!own) return;
            const next = stepPin(getPins(), key, dir);
            if (next === getPins()) return;
            refocus.current = key;
            savePins(next);
          }}
          aria-disabled={gone || isLocked || undefined}
          aria-label={label}
          aria-keyshortcuts={own ? 'Alt+ArrowLeft Alt+ArrowRight' : undefined}
          data-gone={gone || undefined}
          className={`pz-pin pz-bar-btn relative w-8 h-8 flex items-center justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${gone || isLocked ? 'cursor-default' : 'hover:bg-slate-800/70 cursor-pointer'}`}
        >
          <span className={`pz-pin-icon flex items-center justify-center w-6 h-6 rounded-md overflow-hidden ${pic ? '' : 'bg-slate-800/70'} ${gone ? 'opacity-40 grayscale' : isLocked ? 'opacity-50' : ''}`}>
            {pic ? <img src={pic} alt="" className="w-full h-full object-cover" draggable={false} /> : <Icon className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />}
          </span>
          {gone && <X className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 text-rose-400" aria-hidden="true" />}
          {!own && <Star className="absolute top-0.5 right-0.5 w-2.5 h-2.5 text-amber-400 fill-amber-400" aria-hidden="true" />}
        </button>
      </div>
    );
  };

  const foldedMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    tip.hide();
    const items: MenuItem[] = folded.map(({ p, own }, n) => {
      const name = nameOf(p);
      const sep = n > 0 && !own && folded[n - 1].own;
      if (own && m.gone(p)) return { label: `${t('nav.pins.unpinBar')}: ${name}`, icon: PinOff, danger: true, title: t('nav.pins.gone'), separatorBefore: sep, onSelect: () => savePins(removePin(getPins(), pinKey(p))) };
      return { label: name, icon: iconOf(p), disabled: locked(p), disabledReason: t('nav.locked'), separatorBefore: sep, onSelect: () => onOpen(p) };
    });
    showMenu(menuEventAt(e, side, items.length), items);
  };

  const favLabel = `${t('nav.pins.favorites')} (${m.favPins.length}) · ${state.favorites ? t('nav.pins.hideFavorites') : t('nav.pins.showFavorites')}`;
  const ownShown = shown.filter((x) => x.own);
  const favShown = shown.filter((x) => !x.own);

  return (
    <div ref={outer} className="flex-1 min-w-0 h-full flex items-center gap-1" onContextMenu={(e) => showMenu(e, barMenuItems())}>
    <div ref={box} className="pz-bar-pins min-w-0 h-full flex items-center gap-1 overflow-hidden" role="list" aria-label={t('nav.pins.title')}>
      {entries.length === 0 && !m.hasFavs && !hintOff && (
        <span role="listitem" className="pz-pin-hint shrink-0 flex items-center gap-1 h-6 pl-2 pr-0.5 rounded-full border border-slate-700/80 bg-slate-950/60 text-[11px] text-slate-300">
          <span className="flex items-center gap-1 cursor-help" tabIndex={0} aria-label={t('nav.pins.emptyBar')} {...tip.bind(t('nav.pins.emptyBar'))}>
            <PinIcon className="w-3 h-3" aria-hidden="true" />
            {t('nav.pins.howPin')}
          </span>
          <button
            type="button"
            onClick={() => {
              tip.hide();
              pinHintOff.set(true);
            }}
            aria-label={t('nav.pins.hidePinHint')}
            {...tip.bind(t('nav.pins.hidePinHint'))}
            className="p-0.5 rounded-full text-slate-500 hover:text-slate-200 hover:bg-slate-800 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        </span>
      )}
      {ownShown.map(({ p }) => item(p, true))}
      {m.hasFavs && (
        <div role="listitem" className="shrink-0 flex items-center gap-1">
          {(state.pins.length > 0 || ownShown.length > 0) && <span className="pz-bar-sep w-px h-5 bg-slate-700/80 mx-0.5" aria-hidden="true" />}
          <button
            type="button"
            data-bar-pin
            onClick={m.toggleFavs}
            onContextMenu={(e) => {
              if (!m.onOpenAllFavorites) return;
              tip.hide();
              showMenu(e, [{ label: t('starred.openAll'), icon: Star, onSelect: m.onOpenAllFavorites }]);
            }}
            aria-pressed={state.favorites}
            aria-label={favLabel}
            {...tip.bind(favLabel + (m.elsewhere > 0 && m.onOpenAllFavorites ? `\n${t('starred.elsewhere', { count: m.elsewhere })}` : ''))}
            className="pz-bar-btn w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-800/70 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <Star className={`w-4 h-4 text-amber-400 ${state.favorites ? 'fill-amber-400' : ''}`} aria-hidden="true" />
          </button>
        </div>
      )}
      {favShown.map(({ p }) => item(p, false))}
      {folded.length > 0 && (
        <button
          type="button"
          data-bar-pin
          onClick={foldedMenu}
          aria-haspopup="menu"
          aria-label={t('taskbar.more', { count: folded.length })}
          {...tip.bind(t('taskbar.more', { count: folded.length }))}
          className="pz-bar-btn shrink-0 w-8 h-8 flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800/70 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <ChevronsRight className="w-4 h-4" aria-hidden="true" />
          <span className="sr-only">{folded.length}</span>
        </button>
      )}
      {tip.node}
    </div>
    <div ref={setTail} className="shrink-0 h-full flex items-center" />
    </div>
  );
};
