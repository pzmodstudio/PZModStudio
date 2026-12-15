import React from 'react';
import { useTranslation } from 'react-i18next';
import { Ellipsis, Eye, Lock, Settings } from 'lucide-react';
import { MODULE_COLORS } from '../../../utils/sidebarModules';
import { MenuItem, useContextMenu } from '../../common/ContextMenu';
import { MODULE_ICON_COMPONENTS } from '../SidebarCustomize';
import { KitIcon } from '../../../theme/KitFrame';
import type { TileHost } from '../ModuleTiles';
import { menuEventAt, useBarTip } from './useBarTip';
import { barMenuItems } from '../../../services/screenMenu';

interface Props {
  side: 'bottom' | 'top';
  shown: string[];
  more: string[];
  host: TileHost;
  /** Bar only: Settings at the end of the group. */
  settingsOn?: boolean;
  onSettings?: () => void;
  /** Takes a hidden module back into sight (from the "…" menu). */
  onShow?: (id: string) => void;
  /** While a column module is dragged: room at the end that moves it to the bar. */
  zone?: { props: object; over: boolean } | null;
  /** The items every module's menu ends with (view, layout, reset). */
  barItems: () => MenuItem[];
}

const step = (el: HTMLElement, dir: -1 | 1) => {
  const all = Array.from(el.closest('[data-bar-modules]')?.querySelectorAll<HTMLElement>('[data-bar-mod]') ?? []);
  all[all.indexOf(el) + dir]?.focus();
};

/** The bar's modules (all of them in "Bar only", the ones moved there otherwise), with their looks; the hidden ones under "…". */
export const TaskbarModules: React.FC<Props> = ({ side, shown, more, host, settingsOn = false, onSettings, onShow, zone, barItems }) => {
  const { t } = useTranslation();
  const tip = useBarTip(side);
  const showMenu = useContextMenu();

  const button = (id: string) => {
    const item = host.byId.get(id);
    if (!item) return null;
    const look = host.looks[id] ?? {};
    const Icon = look.icon ? MODULE_ICON_COMPONENTS[look.icon] : item.icon;
    const tone = look.color ? MODULE_COLORS[look.color] : null;
    const pic = host.images[id];
    const isActive = host.activeTab === item.id;
    const isLocked = item.requiresProfile && !host.hasActiveProfile;
    const { label, slot, keys } = host.labelOf(id, shown);
    const edge = host.dnd.edge(id);
    return (
      <div key={id} role="listitem" data-menu-subject="module" className={`relative shrink-0 ${host.dnd.drag === id ? 'opacity-40' : ''}`} {...host.dnd.props(id, true, 'x')} onContextMenu={(e) => { tip.hide(); host.onMenu(e, id, shown); }}>
        {edge !== null && <span className={`absolute top-1 bottom-1 w-0.5 rounded-full bg-emerald-400 pointer-events-none z-10 ${edge ? '-right-[2px]' : '-left-[2px]'}`} aria-hidden="true" />}
        <button
          ref={host.refOf(id)}
          type="button"
          data-bar-mod
          data-place="bar"
          data-nav-order={slot >= 1 && slot <= 9 ? slot : undefined}
          {...tip.bind(label)}
          onClick={() => !isLocked && host.onOpen(item.id)}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            e.preventDefault();
            const dir = e.key === 'ArrowLeft' ? -1 : 1;
            if (e.altKey) host.onStep(id, dir, shown);
            else step(e.currentTarget, dir);
          }}
          aria-disabled={isLocked || undefined}
          aria-current={isActive ? 'page' : undefined}
          aria-label={label}
          aria-keyshortcuts={keys}
          className={`pz-bar-btn pz-bar-mod relative w-8 h-8 flex items-center justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${isLocked ? 'cursor-default opacity-50' : 'hover:bg-slate-800/70 cursor-pointer'} ${
            host.highlightTab === item.id ? 'ring-2 ring-emerald-400/80 animate-pulse' : ''
          }`}
        >
          <span data-look-color={!isLocked && !pic ? look.color : undefined} className={`pz-nav-icon flex items-center justify-center w-6 h-6 rounded-md overflow-hidden ${!pic && tone ? tone.tile : ''}`}>
            {pic ? <img src={pic} alt="" draggable={false} className="w-full h-full object-cover" /> : <KitIcon name={look.icon || isLocked ? undefined : item.id} className="w-4 h-4" fallback={<Icon className={`w-4 h-4 ${tone ? tone.icon : isActive ? 'text-emerald-400' : 'text-slate-300'}`} aria-hidden="true" />} />}
          </span>
          {isLocked ? (
            <Lock className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 text-slate-400" aria-hidden="true" />
          ) : item.badge !== null && look.badge !== false ? (
            <span className={`absolute -top-0.5 -right-0.5 min-w-[14px] px-0.5 text-[9px] leading-[14px] font-mono font-bold rounded-full border text-center ${item.badgeColor} bg-slate-900`}>{item.badge}</span>
          ) : item.badge !== null ? (
            <span className={`absolute top-0.5 right-0.5 w-2 h-2 rounded-full ring-2 ring-slate-900 ${item.dot}`} aria-hidden="true" />
          ) : null}
        </button>
      </div>
    );
  };

  const moreLabel = t('nav.custom.more', { count: more.length });
  const openMore = (e: React.MouseEvent<HTMLButtonElement>) => {
    tip.hide();
    const items: MenuItem[] = more.map((id) => {
      const item = host.byId.get(id)!;
      const look = host.looks[id] ?? {};
      return {
        label: item.badge !== null ? `${item.label} (${item.badge})` : item.label,
        icon: look.icon ? MODULE_ICON_COMPONENTS[look.icon] : item.icon,
        disabled: item.requiresProfile && !host.hasActiveProfile,
        disabledReason: t('nav.locked'),
        onSelect: () => host.onOpen(item.id),
      };
    });
    const shows: MenuItem[] = onShow
      ? more.map((id, n) => ({ label: `${t('nav.custom.showBar')}: ${host.byId.get(id)!.label}`, icon: Eye, separatorBefore: n === 0, onSelect: () => onShow(id) }))
      : [];
    const all = [...items, ...shows, ...barItems().map((x, n) => ({ ...x, separatorBefore: n === 0 && items.length > 0 }))];
    showMenu(menuEventAt(e, side, all.length), all);
  };

  return (
    <div data-bar-modules className="shrink-0 h-full flex items-center gap-1" role="list" aria-label={t('nav.modules')} onContextMenu={(e) => showMenu(e, barMenuItems())}>
      {shown.map(button)}
      {zone && (
        <div
          {...zone.props}
          role="listitem"
          aria-label={t('nav.custom.dropToBar')}
          className={`pz-card shrink-0 h-8 px-2 flex items-center border border-dashed text-[10px] whitespace-nowrap ${zone.over ? 'border-emerald-400 text-emerald-300 bg-emerald-950/40' : 'border-slate-600 text-slate-400'}`}
        >
          {t('nav.custom.dropToBar')}
        </div>
      )}
      {(onSettings || more.length > 0) && (
      <button
        type="button"
        data-bar-mod
        onClick={openMore}
        data-help={onSettings ? 'shell.dev' : undefined}
        aria-haspopup="menu"
        aria-label={more.length ? moreLabel : t('nav.custom.customize')}
        {...tip.bind(more.length ? moreLabel : t('nav.custom.customize'))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            step(e.currentTarget, e.key === 'ArrowLeft' ? -1 : 1);
          }
        }}
        className="pz-bar-btn relative w-8 h-8 flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800/70 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        <Ellipsis className="w-4 h-4" aria-hidden="true" />
        {more.length > 0 && <span className="absolute -top-0.5 -right-0.5 text-[9px] font-mono text-slate-400">{more.length}</span>}
      </button>
      )}
      {onSettings && (
      <button
        type="button"
        data-bar-mod
        data-place="bar"
        data-help="shell.settings"
        onClick={onSettings}
        aria-current={settingsOn ? 'page' : undefined}
        aria-label={t('nav.settings')}
        {...tip.bind(t('nav.settings'))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            step(e.currentTarget, e.key === 'ArrowLeft' ? -1 : 1);
          }
        }}
        className="pz-bar-btn pz-bar-mod w-8 h-8 flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800/70 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        <span className="pz-nav-icon flex items-center justify-center">
          <KitIcon name="SETTINGS" className="w-4 h-4" fallback={<Settings className="w-4 h-4" aria-hidden="true" />} />
        </span>
      </button>
      )}
      <span className="pz-bar-sep w-px h-6 bg-slate-700/80 mx-1" aria-hidden="true" />
      {tip.node}
    </div>
  );
};
