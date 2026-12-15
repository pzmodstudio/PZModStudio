import React, { useLayoutEffect, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import type { ActiveTab } from '../../types';
import { MODULE_COLORS, ModuleLook, tileSize } from '../../utils/sidebarModules';
import type { ColumnView } from '../../utils/workLayouts';
import { MODULE_ICON_COMPONENTS } from './SidebarCustomize';
import { KitIcon } from '../../theme/KitFrame';
import type { ModuleItem } from './useModuleItems';
import './tiles.css';

export interface TileHost {
  byId: Map<string, ModuleItem>;
  looks: Record<string, ModuleLook>;
  images: Record<string, string>;
  activeTab: ActiveTab;
  highlightTab: ActiveTab | null;
  hasActiveProfile: boolean;
  /** The name, its keys and its count, as the tooltip and screen readers say it. */
  labelOf: (id: string, section: string[] | null) => { label: string; slot: number; keys: string | undefined };
  onOpen: (id: ActiveTab) => void;
  onMenu: (e: React.MouseEvent, id: string, section: string[] | null) => void;
  /** Alt+arrow: one place back or on; true when it moved. */
  onStep: (id: string, dir: -1 | 1, section: string[]) => boolean;
  dnd: { drag: string | null; props: (id: string, movable: boolean, axis: 'x' | 'y') => object; edge: (id: string) => boolean | null };
  refOf: (id: string) => (el: HTMLButtonElement | null) => void;
}

const GAP = 6;
const BANNER_H = { s: 40, m: 56, l: 88 } as const;

/** The nearest tile from `from` in the arrow's direction, by where they are on screen. */
const nearest = (from: HTMLElement, all: HTMLElement[], key: string): HTMLElement | undefined => {
  const a = from.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best: HTMLElement | undefined;
  let score = Infinity;
  for (const el of all) {
    if (el === from) continue;
    const b = el.getBoundingClientRect();
    const dx = b.left + b.width / 2 - ax;
    const dy = b.top + b.height / 2 - ay;
    const ahead = key === 'ArrowRight' ? dx > 4 : key === 'ArrowLeft' ? dx < -4 : key === 'ArrowDown' ? dy > 4 : dy < -4;
    if (!ahead) continue;
    const along = key === 'ArrowRight' || key === 'ArrowLeft' ? Math.abs(dx) : Math.abs(dy);
    const across = key === 'ArrowRight' || key === 'ArrowLeft' ? Math.abs(dy) : Math.abs(dx);
    const s = along + across * 2;
    if (s < score) {
      score = s;
      best = el;
    }
  }
  return best;
};

/** The modules as squares (grid, 2 or 3 a row) or wide banners, each with its look and picture. */
export const ModuleTiles: React.FC<{ ids: string[]; section: string[] | null; view: Exclude<ColumnView, 'list'>; cols: 2 | 3; host: TileHost }> = ({ ids, section, view, cols, host }) => {
  const box = useRef<HTMLDivElement | null>(null);
  const [cell, setCell] = useState(64);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || view !== 'grid') return;
    const fit = () => setCell(Math.max(40, Math.floor((el.clientWidth - GAP * (cols - 1)) / cols)));
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [view, cols]);

  const onKey = (e: React.KeyboardEvent<HTMLButtonElement>, id: string) => {
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    if (e.altKey) {
      if (section) host.onStep(id, e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1, section);
      return;
    }
    const all = Array.from(e.currentTarget.closest('nav')?.querySelectorAll<HTMLElement>('[data-module-tile]') ?? []);
    nearest(e.currentTarget, all, e.key)?.focus();
  };

  return (
    <div
      ref={box}
      className={view === 'grid' ? 'grid' : 'flex flex-col'}
      style={view === 'grid' ? { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: `${cell}px`, gridAutoFlow: 'row dense', gap: GAP } : { gap: GAP }}
    >
      {ids.map((id) => {
        const item = host.byId.get(id);
        if (!item) return null;
        const look = host.looks[id] ?? {};
        const size = tileSize(look, view);
        const Icon = look.icon ? MODULE_ICON_COMPONENTS[look.icon] : item.icon;
        const tone = look.color ? MODULE_COLORS[look.color] : null;
        const pic = host.images[id];
        const isActive = host.activeTab === item.id;
        const isLocked = item.requiresProfile && !host.hasActiveProfile;
        const { label, slot, keys } = host.labelOf(id, section);
        const edge = host.dnd.edge(id);
        const span = view === 'grid' ? (size === 'l' ? 'col-span-2 row-span-2' : size === 'm' ? 'col-span-2' : '') : '';
        const big = size === 'l';
        const showCount = item.badge !== null && look.badge !== false;
        return (
          <div
            key={id}
            className={`relative min-w-0 ${span} ${host.dnd.drag === id ? 'opacity-40' : ''}`}
            style={view === 'banner' ? { height: BANNER_H[size] } : undefined}
            {...host.dnd.props(id, !!section, view === 'grid' ? 'x' : 'y')}
            data-menu-subject="module"
            data-menu-label={item.label}
            onContextMenu={(e) => host.onMenu(e, id, section)}
          >
            {edge !== null && (
              <span
                className={`absolute pointer-events-none z-10 rounded-full bg-emerald-400 ${view === 'grid' ? `top-1 bottom-1 w-0.5 ${edge ? '-right-[4px]' : '-left-[4px]'}` : `left-1 right-1 h-0.5 ${edge ? '-bottom-[4px]' : '-top-[4px]'}`}`}
                aria-hidden="true"
              />
            )}
            <button
              ref={host.refOf(id)}
              type="button"
              data-module-tile
              data-nav-order={slot >= 1 && slot <= 9 ? slot : undefined}
              onClick={() => !isLocked && host.onOpen(item.id)}
              onKeyDown={(e) => onKey(e, id)}
              disabled={isLocked}
              aria-current={isActive ? 'page' : undefined}
              aria-label={label}
              aria-keyshortcuts={keys}
              title={label}
              data-view={view}
              className={`pz-tile ${isActive ? 'pz-tile-on ' : ''}relative w-full h-full overflow-hidden rounded-xl border text-left outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                host.highlightTab === item.id ? 'ring-2 ring-emerald-400/80 animate-pulse ' : ''
              }${isLocked ? 'opacity-40 cursor-not-allowed border-transparent ' : 'cursor-pointer '}${isActive ? 'border-emerald-500/80' : 'border-slate-700/60 hover:border-slate-500'} ${pic ? 'bg-slate-900' : tone ? tone.tile : 'bg-slate-800/60'}`}
            >
              {pic && (
                <>
                  <img src={pic} alt="" draggable={false} className="absolute inset-0 w-full h-full object-cover" />
                  <span className={`absolute inset-0 ${view === 'grid' ? 'bg-gradient-to-t from-black/80 via-black/30 to-black/5' : 'bg-gradient-to-r from-black/80 via-black/45 to-black/10'}`} aria-hidden="true" />
                </>
              )}
              {view === 'grid' ? (
                <span className={`relative h-full flex ${size === 'm' ? 'flex-row items-center gap-2 px-2.5' : 'flex-col items-center justify-center gap-1 px-1'}`}>
                  <span className="pz-nav-icon flex shrink-0" data-look-color={!isLocked && !pic ? look.color : undefined}>
                    <KitIcon name={look.icon || isLocked ? undefined : item.id} className={big ? 'w-8 h-8' : 'w-5 h-5'} fallback={<Icon className={`${big ? 'w-8 h-8' : 'w-5 h-5'} ${tone ? tone.icon : isActive ? 'text-emerald-300' : 'text-slate-200'}`} aria-hidden="true" />} />
                  </span>
                  <span className={`pz-tile-name ${big ? 'text-sm' : size === 'm' ? 'text-xs' : 'text-[10px]'} font-semibold leading-tight text-slate-100 ${size === 'm' ? 'truncate' : 'text-center line-clamp-2 break-words max-w-full'}`}>{item.label}</span>
                </span>
              ) : (
                <span className="relative h-full flex items-center gap-3 px-3">
                  <span className="pz-nav-icon flex shrink-0" data-look-color={!isLocked && !pic ? look.color : undefined}>
                    <KitIcon name={look.icon || isLocked ? undefined : item.id} className={big ? 'w-8 h-8' : size === 's' ? 'w-4 h-4' : 'w-6 h-6'} fallback={<Icon className={`${big ? 'w-8 h-8' : size === 's' ? 'w-4 h-4' : 'w-6 h-6'} ${tone ? tone.icon : isActive ? 'text-emerald-300' : 'text-slate-200'}`} aria-hidden="true" />} />
                  </span>
                  <span className={`pz-tile-name ${big ? 'text-lg' : size === 's' ? 'text-xs' : 'text-sm'} font-bold text-slate-50 truncate`}>{item.label}</span>
                </span>
              )}
              {isLocked ? (
                <Lock className="absolute top-1.5 right-1.5 w-3 h-3 text-slate-300" aria-hidden="true" />
              ) : showCount ? (
                <span className={`absolute top-1 right-1 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full border backdrop-blur-sm ${item.badgeColor}`}>{item.badge}</span>
              ) : item.badge !== null ? (
                <span className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ring-2 ring-slate-900 ${item.dot}`} aria-hidden="true" />
              ) : null}
            </button>
          </div>
        );
      })}
    </div>
  );
};
