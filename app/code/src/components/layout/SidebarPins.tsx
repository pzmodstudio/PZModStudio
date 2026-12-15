import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, Pin as PinIcon, Star, X } from 'lucide-react';
import { getPins, savePins } from '../../services/pins';
import { Pin, movePin, pinKey, removePin, stepPin } from '../../utils/pins';
import { PinHostProps, usePinModel } from './usePinModel';
import './pins.css';

interface Props extends PinHostProps {
  compact: boolean;
  tip: { bind: (label: string) => object; hide: () => void };
}

/** The shortcuts under the modules (when the bar is off): anything pinned, then the active profile's favourites. */
export const SidebarPins: React.FC<Props> = ({ compact, tip, ...host }) => {
  const { t } = useTranslation();
  const m = usePinModel(host, tip.hide);
  const { state, pinned, pics, nameOf, locked, onOpen, onOpenAllFavorites } = m;
  const [drag, setDrag] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ key: string; after: boolean } | null>(null);
  const rowRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const refocus = useRef<string | null>(null);
  useEffect(() => {
    if (refocus.current) rowRefs.current[refocus.current]?.focus();
    refocus.current = null;
  });

  const row = (p: Pin, own: boolean) => {
    const key = pinKey(p);
    const gone = m.gone(p);
    const isLocked = !gone && locked(p);
    const name = nameOf(p);
    const kindLabel = t(`nav.pins.kind.${p.kind}`);
    const label = [`${name} · ${kindLabel}`, gone ? t('nav.pins.goneHint') : isLocked ? t('nav.locked') : own ? t('nav.pins.rowHint') : t('starred.openInList')].join('\n');
    const Icon = m.iconOf(p);
    const pic = pics[key] ?? p.img;
    const edge = drop?.key === key ? drop.after : null;
    return (
      <div
        key={key}
        className={`relative ${drag === key ? 'opacity-40' : ''}`}
        {...(compact ? tip.bind(label) : {})}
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
          const box = e.currentTarget.getBoundingClientRect();
          const after = e.clientY > box.top + box.height / 2;
          if (drop?.key !== key || drop.after !== after) setDrop({ key, after });
        }}
        onDrop={(e) => {
          e.preventDefault();
          const box = e.currentTarget.getBoundingClientRect();
          if (own && drag && drag !== key) savePins(movePin(getPins(), drag, key, e.clientY > box.top + box.height / 2));
          setDrag(null);
          setDrop(null);
        }}
        onContextMenu={(e) => (own ? m.pinMenu(e, p, gone) : m.favMenu(e, p))}
      >
        {edge !== null && <span className={`absolute left-1 right-1 h-0.5 rounded-full bg-emerald-400 pointer-events-none z-10 ${edge ? '-bottom-[3px]' : '-top-[3px]'}`} aria-hidden="true" />}
        <button
          ref={(el) => {
            rowRefs.current[key] = el;
          }}
          type="button"
          onClick={() => !gone && !isLocked && onOpen(p)}
          onKeyDown={(e) => {
            if (!own) return;
            if (gone && (e.key === 'Delete' || e.key === 'Backspace')) {
              e.preventDefault();
              tip.hide();
              savePins(removePin(getPins(), key));
              return;
            }
            if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
            e.preventDefault();
            const next = stepPin(getPins(), key, e.key === 'ArrowUp' ? -1 : 1);
            if (next === getPins()) return;
            refocus.current = key;
            savePins(next);
          }}
          aria-disabled={gone || isLocked || undefined}
          aria-label={compact ? label : undefined}
          aria-keyshortcuts={own ? 'Alt+ArrowUp Alt+ArrowDown' : undefined}
          title={compact ? undefined : label}
          data-gone={gone || undefined}
          className={`pz-nav-item pz-nav pz-pin relative w-full flex items-center gap-2 text-xs font-medium border border-transparent transition outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${compact ? 'justify-center py-1' : 'pl-1.5 pr-2 py-1'} ${
            gone || isLocked ? 'text-slate-500 cursor-default' : 'text-slate-300 hover:text-slate-100 hover:bg-slate-800/60 cursor-pointer'
          }`}
        >
          <span className={`pz-pin-icon relative flex items-center justify-center w-6 h-6 rounded-md shrink-0 overflow-hidden ${pic ? '' : 'bg-slate-800/70'} ${gone ? 'opacity-40 grayscale' : isLocked ? 'opacity-50' : ''}`}>
            {pic ? <img src={pic} alt="" className="w-full h-full object-cover" draggable={false} /> : <Icon className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />}
          </span>
          {compact && gone && <X className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 text-rose-400" aria-hidden="true" />}
          {!compact && (
            <span className="min-w-0 flex-1 text-left leading-tight">
              <span className={`block truncate ${gone ? 'line-through decoration-slate-600' : ''}`}>{name}</span>
              {gone && <span className="pz-quiet block truncate text-[10px] text-slate-500 no-underline">{t('nav.pins.gone')}</span>}
            </span>
          )}
        </button>
        {gone && !compact && (
          <button
            type="button"
            onClick={() => savePins(removePin(getPins(), key))}
            aria-label={`${t('nav.pins.unpin')}: ${name}`}
            title={t('nav.pins.unpin')}
            className="absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded text-slate-500 hover:text-rose-300 hover:bg-slate-800 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  };

  const favCount = m.favPins.length;
  const favLabel = `${t('nav.pins.favorites')} (${favCount}) · ${state.favorites ? t('nav.pins.hideFavorites') : t('nav.pins.showFavorites')}`;
  const elsewhere = m.elsewhere;

  return (
    <section aria-label={t('nav.pins.title')} className={`pz-pins ${compact ? 'pt-2 border-t border-slate-800/80 space-y-1' : 'space-y-1'}`}>
      {!compact && (
        <div className="pz-label px-2 py-1 flex items-center gap-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono" title={t('nav.pins.hint')}>
          <PinIcon className="w-3 h-3" aria-hidden="true" />
          <span className="truncate">{t('nav.pins.title')}</span>
        </div>
      )}
      {state.pins.length > 0 ? (
        <div className="space-y-0.5" role="list">
          {state.pins.map((p) => (
            <div role="listitem" key={pinKey(p)}>
              {row(p, true)}
            </div>
          ))}
        </div>
      ) : (
        !compact && <p className="pz-quiet px-2 text-[10px] leading-snug text-slate-500">{t('nav.pins.empty')}</p>
      )}
      {m.hasFavs && (
        <div className={compact ? 'pt-1 space-y-0.5' : 'pt-1 space-y-0.5'}>
          <button data-tone="fav"
            type="button"
            onClick={m.toggleFavs}
            aria-expanded={state.favorites}
            aria-label={compact ? favLabel : undefined}
            title={compact ? undefined : t('starred.hint')}
            {...(compact ? tip.bind(favLabel) : {})}
            className={`pz-btn pz-btn-quiet w-full flex items-center gap-1.5 text-slate-500 hover:text-slate-200 hover:bg-slate-800/60 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${compact ? 'justify-center py-1' : 'px-2 py-1 text-[10px] font-bold uppercase tracking-wider font-mono'}`}
          >
            {!compact && (state.favorites ? <ChevronDown className="w-3 h-3" aria-hidden="true" /> : <ChevronRight className="w-3 h-3" aria-hidden="true" />)}
            <Star className={`w-3 h-3 text-amber-400 ${state.favorites ? 'fill-amber-400' : ''}`} aria-hidden="true" />
            {!compact && (
              <>
                <span className="truncate">{t('nav.pins.favorites')}</span>
                <span className="font-normal">{favCount}</span>
              </>
            )}
          </button>
          {state.favorites && m.favPins.map((p) => row(p, false))}
          {state.favorites && !compact && elsewhere > 0 && onOpenAllFavorites && (
            <button type="button" onClick={onOpenAllFavorites} title={t('starred.openAll')} className="w-full px-2 py-0.5 text-left text-[11px] text-slate-500 hover:text-amber-300 cursor-pointer">
              {t('starred.elsewhere', { count: elsewhere })}
            </button>
          )}
        </div>
      )}
    </section>
  );
};
