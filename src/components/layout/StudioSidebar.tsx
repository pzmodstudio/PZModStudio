import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ActiveTab, ModInfo, StudioPathsUI } from '../../types';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Check, ChevronDown, ChevronRight, Ellipsis, Eye, EyeOff, Palette, RotateCcw, SlidersHorizontal, ChevronsLeft, ChevronsRight, ToggleLeft, ToggleRight, Settings, Lock, LayoutTemplate, PanelBottom, PanelLeft, PanelTop } from 'lucide-react';
import { useUiMode } from '../../hooks/useUiMode';
import { StarredEntry } from '../../utils/starred';
import { ResizeHandle } from '../common/ResizeHandle';
import { useSidebarWidth } from '../../hooks/useSidebarWidth';
import { SIDEBAR_ICONS, dragSidebar, shownSidebarWidth } from '../../utils/sidebarWidth';
import { useRailTip } from './SidebarRail';
import { SidebarPins } from './SidebarPins';
import { TaskbarPins } from './taskbar/TaskbarPins';
import { TaskbarModules } from './taskbar/TaskbarModules';
import { useModulesSlot, usePinsSlot, useTaskbar } from '../../services/taskbar';
import { requestPinFocus } from '../../services/pins';
import { setScreenMenuProvider } from '../../services/screenMenu';
import { migrateModulePinsNow } from '../../services/moduleSplit';
import { dropModule, moveToBar, moveToColumn, numbered, splitModules, stepBar } from '../../utils/moduleSplit';
import type { Pin } from '../../utils/pins';
import { MODULE_ICON_COMPONENTS, ModuleLookPicker } from './SidebarCustomize';
import { useSidebarModules } from '../../hooks/useSidebarModules';
import { useTileImages } from '../../hooks/useTileImages';
import { MODULE_COLORS, isDefaultModules, isHidden, modeOrder, setHidden, setLook, stepModule } from '../../utils/sidebarModules';
import { layoutIds, layoutName, type ColumnView } from '../../utils/workLayouts';
import { chooseColumnView, patchOwnLayout, pickLayout, resetModules, setColumnFolded, useEffectiveLayout, useWorkLayouts } from '../../services/workLayout';
import { MenuItem, useContextMenu } from '../common/ContextMenu';
import { ariaKeys, withKeys } from '../../utils/shortcuts';
import { useModuleItems } from './useModuleItems';
import { useModuleDnd } from './useModuleDnd';
import { ModuleTiles, TileHost } from './ModuleTiles';

interface StudioSidebarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  hasActiveProfile?: boolean;
  conflictCount: number;
  errorCardCount: number;
  /** Errors found by the last Mod Health check. */
  healthErrorCount?: number;
  /** Mods of the active list updated since the last session, or waiting in Steam. */
  whatsNewCount?: number;
  /** The screen the welcome tour is talking about: lit up. */
  highlightTab?: ActiveTab | null;
  /** Favorites at hand, under the screens: a click opens one in the Mod List, or all in Explore. */
  starred?: StarredEntry[];
  onOpenStarred?: (modId: string) => void;
  onOpenFavorites?: () => void;
  /** For the pins under the modules: what they point at, and where Servers opens. */
  paths?: StudioPathsUI;
  mods?: ModInfo[];
  profiles?: { id: string; name: string }[] | null;
  onOpenServers?: (view: 'MINE' | 'HOST') => void;
}

const COUNTED = new Set(['MONITOR', 'WHATS_NEW', 'HEALTH', 'DOWNLOADS']);
type ViewChoice = ColumnView | 'icons';

export const StudioSidebar: React.FC<StudioSidebarProps> = ({
  activeTab,
  setActiveTab,
  hasActiveProfile = true,
  conflictCount: _conflictCount,
  errorCardCount,
  healthErrorCount = 0,
  whatsNewCount = 0,
  highlightTab = null,
  starred = [],
  onOpenStarred,
  onOpenFavorites,
  paths,
  mods: installed = [],
  profiles = null,
  onOpenServers,
}) => {
  const { t } = useTranslation();
  const [uiMode, setUiMode] = useUiMode();
  const simple = uiMode === 'simple';
  const allItems = useModuleItems({ errorCardCount, healthErrorCount, whatsNewCount });

  // The work layout says where the modules go: an open column, a rail of icons, or the bar.
  const layout = useEffectiveLayout();
  const layoutsState = useWorkLayouts();
  const own = layout.id.startsWith('own:');
  const rail = useSidebarWidth();
  const shape = layout.column;
  const width = shape === 'icons' ? SIDEBAR_ICONS : shownSidebarWidth({ collapsed: false, width: rail.state.width }, rail.win);
  const compact = width === SIDEBAR_ICONS;
  const canFold = !rail.narrow && (layout.id === 'column' || own);
  const tip = useRailTip();
  const tipProps = (label: string) => (compact ? tip.bind(label) : {});
  const ring = 'outline-none focus-visible:ring-2 focus-visible:ring-emerald-500';
  const otherMode = simple ? 'advanced' : 'simple';
  const viewLabel = t('nav.viewSwitch', { label: t('simple.mode.label'), current: t(`simple.mode.${uiMode}`), other: t(`simple.mode.${otherMode}`) });
  const toggleLabel = compact ? t('nav.expand') : t('nav.collapse');

  // The player's own column: order and hidden per mode, icon, colour, picture and size per screen.
  const mods = useSidebarModules();
  const custom = mods.state;
  const images = useTileImages(custom.looks);
  const view: ViewChoice = compact ? 'icons' : layout.view ?? custom.view;
  const cols = layout.cols ?? custom.cols;
  const showMenu = useContextMenu();
  useEffect(migrateModulePinsNow, []);
  // Each module lives in one place: the column, or the bar (moved there, kept per layout). No bar: all here.
  const where = { column: shape !== 'none', bar: layout.bar.on };
  const split = where.column && where.bar;
  const dnd = useModuleDnd((id, target, after) => mods.save(dropModule(custom, uiMode, layout.id, split, id, target, after)), tip.hide);
  const [moreOpen, setMoreOpen] = useState(false);
  const [picking, setPicking] = useState<{ id: string; top: number; left: number; above?: number } | null>(null);
  const rowRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const refocus = useRef<string | null>(null);
  useEffect(() => {
    if (refocus.current) rowRefs.current[refocus.current]?.focus();
    refocus.current = null;
  });
  const closePicker = useCallback(
    (back?: boolean) =>
      setPicking((p) => {
        if (p && back) refocus.current = p.id;
        return null;
      }),
    [],
  );

  const byId = new Map(allItems.map((item) => [item.id as string, item]));
  const placed = splitModules(custom, uiMode, layout.id, where);
  const order = (where.column ? placed.column : placed.bar).filter((id) => byId.has(id));
  const moved = where.column ? placed.bar.filter((id) => byId.has(id)) : [];
  const shown = order.filter((id) => !isHidden(custom, uiMode, id));
  const more = order.filter((id) => isHidden(custom, uiMode, id));
  const barShown = moved.filter((id) => !isHidden(custom, uiMode, id));
  const barMore = moved.filter((id) => isHidden(custom, uiMode, id));
  const inBarNow = (id: string) => !where.column || moved.includes(id);
  // A screen Simple does not list that a link opened anyway stays listed while it is in front.
  const extra = simple && !modeOrder(custom, uiMode).includes(activeTab) && byId.has(activeTab) ? activeTab : null;
  const moreShown = moreOpen || more.includes(activeTab);

  const setFolded = setColumnFolded;
  const chooseView = chooseColumnView;
  const resetAll = resetModules;

  const columnItems = (): MenuItem[] => {
    const views: { v: ViewChoice; n?: 2 | 3; key: string }[] = [
      { v: 'list', key: 'list' },
      { v: 'icons', key: 'icons' },
      { v: 'grid', n: 2, key: 'grid2' },
      { v: 'grid', n: 3, key: 'grid3' },
      { v: 'banner', key: 'banner' },
    ];
    const viewItems: MenuItem[] =
      shape === 'none' || !canFold
        ? []
        : views.map(({ v, n, key }) => ({
            label: t(`nav.views.${key}`),
            icon: view === v && (v !== 'grid' || n === cols) ? Check : undefined,
            onSelect: () => chooseView(v, n),
          }));
    const layoutItems: MenuItem[] = layoutIds(layoutsState).map((l, i) => ({
      label: `${t('layouts.title')}: ${layoutName(layoutsState, l, t)}`,
      icon: l === layout.id ? Check : i === 0 ? LayoutTemplate : undefined,
      separatorBefore: i === 0 && viewItems.length > 0,
      onSelect: () => pickLayout(l),
    }));
    const modeItem: MenuItem[] = shape === 'none' ? [{ label: viewLabel, icon: simple ? ToggleLeft : ToggleRight, separatorBefore: true, onSelect: () => setUiMode(otherMode) }] : [];
    return [
      ...viewItems,
      ...layoutItems,
      ...modeItem,
      { label: t('nav.custom.reset'), icon: RotateCcw, danger: true, slot: 'SE', separatorBefore: shape !== 'none', disabled: isDefaultModules(custom), onSelect: resetAll },
    ];
  };
  const openPicker = (id: string) => {
    const r = rowRefs.current[id]?.getBoundingClientRect();
    if (!r) return;
    if (inBarNow(id)) setPicking({ id, top: r.bottom + 8, left: Math.max(8, r.left - 8), above: bar.position === 'bottom' ? r.top - 8 : undefined });
    else setPicking({ id, top: r.top, left: r.right + 8 });
  };
  /** "Move to the bar" or "Move to the column", wherever the module is now. */
  const moveTo = (id: string) => mods.save(moved.includes(id) ? moveToColumn(custom, layout.id, id) : moveToBar(custom, layout.id, id));
  const placeItem = (id: string): MenuItem =>
    moved.includes(id)
      ? { label: t('nav.custom.toColumn'), icon: PanelLeft, slot: 'W', separatorBefore: true, onSelect: () => moveTo(id) }
      : { label: t('nav.custom.toBar'), icon: bar.position === 'top' ? PanelTop : PanelBottom, slot: 'W', separatorBefore: true, onSelect: () => moveTo(id) };
  const moduleMenu = (e: React.MouseEvent, id: string, section: string[] | null) => {
    tip.hide();
    const at = section ? section.indexOf(id) : -1;
    const hidden = isHidden(custom, uiMode, id);
    const hereBar = inBarNow(id);
    const sideways = hereBar || view === 'grid';
    const rowItems: MenuItem[] = section
      ? [
          { label: t(sideways ? 'nav.custom.moveLeft' : 'nav.custom.moveUp'), icon: ArrowUp, disabled: at <= 0, onSelect: () => stepTo(id, -1, section) },
          { label: t(sideways ? 'nav.custom.moveRight' : 'nav.custom.moveDown'), icon: ArrowDown, disabled: at >= section.length - 1, onSelect: () => stepTo(id, 1, section) },
          { label: t('nav.custom.look'), icon: Palette, onSelect: () => openPicker(id) },
          hidden
            ? { label: t(hereBar ? 'nav.custom.showBar' : 'nav.custom.show'), icon: Eye, slot: 'S', onSelect: () => mods.save(setHidden(custom, uiMode, id, false)) }
            : { label: t('nav.custom.hide'), icon: EyeOff, slot: 'S', onSelect: () => mods.save(setHidden(custom, uiMode, id, true)) },
          ...(split ? [placeItem(id)] : []),
        ]
      : [];
    const mod = byId.get(id);
    showMenu(e, [...rowItems, ...columnItems().map((item, n) => ({ ...item, separatorBefore: item.separatorBefore || (n === 0 && rowItems.length > 0) }))], mod ? { label: mod.label, icon: mod.icon } : undefined);
  };

  // Right-click on a screen's empty background: its look (the same panel, opened where the click
  // was) and, with the bar on, moving it between the column and the bar.
  useEffect(() =>
    setScreenMenuProvider((tab, at) => {
      const item = byId.get(tab);
      if (!item) return null;
      const look = custom.looks[tab];
      const left = Math.max(8, Math.min(at.x, window.innerWidth - 264));
      return {
        items: [
          { label: t('nav.custom.look'), title: t('nav.custom.lookScreen'), icon: Palette, slot: 'N', onSelect: () => setPicking({ id: tab, top: at.y, left }) },
          ...(split ? [placeItem(tab)] : []),
        ],
        subject: { label: item.label, icon: look?.icon ? MODULE_ICON_COMPONENTS[look.icon] : item.icon },
      };
    }),
  );

  // Ctrl+1…9: the column's shown modules, then the bar's.
  const nums = where.column ? numbered(shown, barShown) : shown;
  /** The name, its keys (Ctrl+1…9 as above, Ctrl+0 the Hub) and its count. */
  const labelOf = (id: string, section: string[] | null) => {
    const item = byId.get(id)!;
    const isLocked = item.requiresProfile && !hasActiveProfile;
    const slot = section && section !== more && section !== barMore ? nums.indexOf(id) + 1 : 0;
    const combo = slot >= 1 && slot <= 9 ? ['Ctrl', String(slot)] : id === 'HOME' ? ['Ctrl', '0'] : null;
    const named = combo ? withKeys(t, item.label, 'goModule', combo) : item.label;
    const label = isLocked ? `${item.label}\n${t('nav.locked')}` : item.badge !== null ? `${named} (${item.badge})` : named;
    const keys = [combo && ariaKeys(combo), section && (inBarNow(id) ? 'Alt+ArrowLeft Alt+ArrowRight' : 'Alt+ArrowUp Alt+ArrowDown')].filter(Boolean).join(' ') || undefined;
    return { label, named, slot, keys };
  };
  const stepTo = (id: string, dir: -1 | 1, section: string[]) => {
    const next = moved.includes(id) ? stepBar(custom, layout.id, id, dir, section) : stepModule(custom, uiMode, id, dir, section);
    if (next === custom) return false;
    refocus.current = id;
    mods.save(next);
    return true;
  };
  const tileHost: TileHost = {
    byId,
    looks: custom.looks,
    images,
    activeTab,
    highlightTab,
    hasActiveProfile,
    labelOf,
    onOpen: (tab) => {
      tip.hide();
      setActiveTab(tab);
    },
    onMenu: moduleMenu,
    onStep: stepTo,
    dnd,
    refOf: (id) => (el) => {
      rowRefs.current[id] = el;
    },
  };

  const renderRow = (id: string, section: string[] | null) => {
    const item = byId.get(id)!;
    const look = custom.looks[id] ?? {};
    const Icon = look.icon ? MODULE_ICON_COMPONENTS[look.icon] : item.icon;
    const tone = look.color ? MODULE_COLORS[look.color] : null;
    const pic = images[id];
    const isActive = activeTab === item.id;
    const isLocked = item.requiresProfile && !hasActiveProfile;
    const { label, named, slot, keys } = labelOf(id, section);
    const edge = dnd.edge(id);
    const showCount = look.badge !== false;

    return (
      <div key={id} className={`relative ${dnd.drag === id ? 'opacity-40' : ''}`} {...tipProps(label)} {...dnd.props(id, !!section, 'y')} onContextMenu={(e) => moduleMenu(e, id, section)}>
        {edge !== null && <span className={`absolute left-1 right-1 h-0.5 rounded-full bg-emerald-400 pointer-events-none z-10 ${edge ? '-bottom-[3px]' : '-top-[3px]'}`} aria-hidden="true" />}
        <button
          ref={tileHost.refOf(id)}
          onClick={() => {
            if (!isLocked) setActiveTab(item.id);
          }}
          onKeyDown={(e) => {
            if (!section || !e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
            e.preventDefault();
            stepTo(id, e.key === 'ArrowUp' ? -1 : 1, section);
          }}
          disabled={isLocked}
          aria-current={isActive ? 'page' : undefined}
          aria-label={compact ? label : undefined}
          data-nav-order={slot >= 1 && slot <= 9 ? slot : undefined}
          aria-keyshortcuts={keys}
          title={compact ? undefined : isLocked ? t('nav.locked') : `${named}\n${t('nav.custom.rowHint')}`}
          className={`pz-nav ${isActive ? 'pz-nav-on ' : ''}relative w-full flex items-center rounded-lg text-xs font-medium transition ${ring} ${compact ? 'justify-center py-1.5' : 'justify-between gap-2 pl-2 pr-3 py-1.5'} ${highlightTab === item.id ? 'ring-2 ring-emerald-400/80 animate-pulse ' : ''}${
            isLocked
              ? 'text-slate-600 opacity-40 cursor-not-allowed border border-transparent select-none'
              : isActive
              ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/80 font-bold shadow cursor-pointer'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent cursor-pointer'
          }`}
        >
          {isActive && <span className="pz-nav-bar absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-emerald-400" aria-hidden="true" />}
          <div className="flex items-center gap-2 min-w-0">
            <span className={`flex items-center justify-center w-6 h-6 rounded-md shrink-0 overflow-hidden ${!isLocked && tone && !pic ? tone.tile : ''}`}>
              {pic && !isLocked ? (
                <img src={pic} alt="" draggable={false} className="w-full h-full object-cover" />
              ) : (
                <Icon className={`w-4 h-4 ${isLocked ? 'text-slate-600' : tone ? tone.icon : isActive ? 'text-emerald-400' : 'text-slate-400'}`} aria-hidden="true" />
              )}
            </span>
            {!compact && <span className="truncate">{item.label}</span>}
          </div>

          {compact ? (
            isLocked ? (
              <Lock className="absolute bottom-1 right-1 w-2.5 h-2.5 text-slate-600" aria-hidden="true" />
            ) : item.badge !== null ? (
              <span className={`absolute top-1 right-1 w-2 h-2 rounded-full ring-2 ring-slate-900 ${item.dot}`} aria-hidden="true" />
            ) : null
          ) : isLocked ? (
            <Lock className="w-3 h-3 shrink-0 text-slate-600" />
          ) : item.badge !== null && showCount ? (
            <span className={`shrink-0 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full border ${item.badgeColor}`}>{item.badge}</span>
          ) : item.badge !== null ? (
            <span className={`shrink-0 w-2 h-2 rounded-full ${item.dot}`} aria-hidden="true" />
          ) : null}
        </button>
      </div>
    );
  };
  const renderSection = (ids: string[], section: string[] | null) =>
    view === 'grid' || view === 'banner' ? <ModuleTiles key={section === shown ? 'shown' : section ? 'more' : 'extra'} ids={ids} section={section} view={view} cols={cols} host={tileHost} /> : ids.map((id) => renderRow(id, section));

  const pinTab = (p: Pin): ActiveTab =>
    p.kind === 'module' ? (p.id as ActiveTab) : ({ mod: 'MOD_LIST', profile: 'PROFILES', save: 'SAVES', server: 'SERVERS', join: 'SERVERS', collection: 'BROWSE', workshop: 'BROWSE' } as const)[p.kind];
  const openPin = (p: Pin) => {
    tip.hide();
    if (p.kind === 'mod') return onOpenStarred?.(p.id);
    if (p.kind !== 'module') requestPinFocus(p.kind, p.id);
    if (p.kind === 'server' || p.kind === 'join') onOpenServers?.(p.kind === 'server' ? 'HOST' : 'MINE');
    setActiveTab(pinTab(p));
  };
  // The pins live in the bar at the window's edge; with the bar off, here under the modules.
  const bar = useTaskbar();
  const barSlot = usePinsSlot();
  const modulesSlot = useModulesSlot();
  const pinHost = {
    paths,
    mods: installed,
    profiles,
    starred,
    hasActiveProfile,
    activeTab,
    moduleOf: (id: string) => {
      const item = byId.get(id);
      if (!item) return null;
      const look = custom.looks[id];
      return { label: item.label, icon: look?.icon ? MODULE_ICON_COMPONENTS[look.icon] : item.icon };
    },
    locked: (p: Pin) => !hasActiveProfile && pinTab(p) !== 'PROFILES' && pinTab(p) !== 'HOME' && pinTab(p) !== 'SETTINGS',
    onOpen: openPin,
    onOpenAllFavorites: onOpenFavorites,
  };
  const moreLabel = t('nav.custom.more', { count: more.length });
  const pickedItem = picking ? byId.get(picking.id) : undefined;

  const showModule = (id: string) => mods.save(setHidden(custom, uiMode, id, false));
  const dragging = dnd.drag;
  const barZone = split && dragging && !moved.includes(dragging) ? { props: dnd.zoneProps('bar', (id) => mods.save(moveToBar(custom, layout.id, id))), over: dnd.zone === 'bar' } : null;
  const barPortals = (
    <>
      {bar.on && barSlot && createPortal(<TaskbarPins side={bar.position} {...pinHost} />, barSlot)}
      {shape === 'none' &&
        modulesSlot &&
        createPortal(
          <TaskbarModules
            side={bar.position}
            shown={extra ? [...shown, extra] : shown}
            more={more}
            host={tileHost}
            settingsOn={activeTab === 'SETTINGS'}
            onSettings={() => setActiveTab('SETTINGS')}
            barItems={columnItems}
            onShow={showModule}
          />,
          modulesSlot,
        )}
      {split &&
        modulesSlot &&
        (moved.length > 0 || barZone) &&
        createPortal(<TaskbarModules side={bar.position} shown={barShown} more={barMore} host={tileHost} barItems={columnItems} onShow={showModule} zone={barZone} />, modulesSlot)}
    </>
  );
  const picker = picking && pickedItem && (
    <ModuleLookPicker
      id={picking.id}
      name={pickedItem.label}
      look={custom.looks[picking.id] ?? {}}
      view={view}
      counts={COUNTED.has(picking.id)}
      top={picking.top}
      left={picking.left}
      above={picking.above}
      place={split ? { inBar: moved.includes(picking.id), onMove: () => { moveTo(picking.id); closePicker(); } } : undefined}
      onChange={(look) => mods.save(setLook(custom, picking.id, look))}
      onClose={closePicker}
    />
  );

  if (shape === 'none') {
    return (
      <>
        {barPortals}
        {picker}
      </>
    );
  }

  return (
    <>
      <aside
        data-help="shell.modules"
        data-view={view}
        style={{ width }}
        onContextMenu={(e) => showMenu(e, columnItems())}
        className={`pz-side bg-slate-900/60 border-r border-slate-800 flex flex-col justify-between select-none shrink-0 ${compact ? 'p-2' : 'p-3'}`}
      >
        {/* Top Nav List */}
        <div className={`${compact ? 'space-y-2' : 'space-y-4'} min-h-0 overflow-y-auto overflow-x-hidden`} onScroll={tip.hide}>
          <div className={`flex items-center ${compact ? 'justify-center' : 'justify-between gap-1 pl-2'}`}>
            {!compact && <div className="flex-1 py-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono truncate">{t('nav.modules')}</div>}
            {!compact && (
              <button
                type="button"
                onClick={(e) => showMenu(e, columnItems())}
                aria-label={t('nav.custom.customize')}
                aria-haspopup="menu"
                title={`${t('nav.custom.customize')}\n${t('nav.custom.rowHint')}`}
                className={`p-1.5 rounded-md text-slate-500 hover:text-slate-200 hover:bg-slate-800/60 cursor-pointer shrink-0 ${ring}`}
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {canFold && (
              <button
                type="button"
                onClick={() => {
                  tip.hide();
                  setFolded(!compact);
                }}
                aria-label={toggleLabel}
                aria-expanded={!compact}
                title={compact ? undefined : toggleLabel}
                {...tipProps(toggleLabel)}
                className={`p-1.5 rounded-md text-slate-500 hover:text-slate-200 hover:bg-slate-800/60 cursor-pointer shrink-0 ${ring}`}
              >
                {compact ? <ChevronsRight className="w-4 h-4" aria-hidden="true" /> : <ChevronsLeft className="w-4 h-4" aria-hidden="true" />}
              </button>
            )}
          </div>

          <nav {...(split && dragging && moved.includes(dragging) ? dnd.zoneProps('column', (id) => mods.save(moveToColumn(custom, layout.id, id))) : {})} className={`${dnd.zone === 'column' ? 'rounded-lg ring-1 ring-emerald-500/60 ' : ''}${view === 'grid' || view === 'banner' ? 'space-y-1.5' : 'space-y-1'}`} aria-label={t('nav.modules')}>
            {renderSection(shown, shown)}
            {extra && renderSection([extra], null)}
            {more.length > 0 && (
              <div className={compact ? 'pt-1' : 'pt-2'}>
                <button
                  type="button"
                  onClick={() => {
                    tip.hide();
                    setMoreOpen(!moreShown);
                  }}
                  aria-expanded={moreShown}
                  aria-label={compact ? moreLabel : undefined}
                  {...tipProps(moreLabel)}
                  className={`w-full flex items-center gap-1.5 rounded-md text-slate-500 hover:text-slate-200 hover:bg-slate-800/60 cursor-pointer ${ring} ${compact ? 'justify-center py-1.5' : 'px-2 py-1 text-[10px] font-bold uppercase tracking-wider font-mono'}`}
                >
                  {compact ? (
                    <Ellipsis className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <>
                      {moreShown ? <ChevronDown className="w-3 h-3" aria-hidden="true" /> : <ChevronRight className="w-3 h-3" aria-hidden="true" />}
                      <span className="truncate">{moreLabel}</span>
                    </>
                  )}
                </button>
                {moreShown && <div className="mt-1 space-y-1">{renderSection(more, more)}</div>}
              </div>
            )}
          </nav>

          {!bar.on && <SidebarPins compact={compact} tip={tip} {...pinHost} />}
          {barPortals}
        </div>

        {/* Bottom App Settings */}
        <div className="pt-3 border-t border-slate-800 space-y-2">
          {compact ? (
            <button
              type="button"
              onClick={() => {
                setUiMode(otherMode);
                tip.hide();
              }}
              aria-label={viewLabel}
              data-help="shell.view"
              {...tipProps(viewLabel)}
              className={`w-full flex items-center justify-center py-2.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 cursor-pointer ${ring}`}
            >
              {simple ? <ToggleLeft className="w-4 h-4" aria-hidden="true" /> : <ToggleRight className="w-4 h-4 text-emerald-400" aria-hidden="true" />}
            </button>
          ) : (
            /* Simple or Complete, always in sight: nothing is lost by trying either */
            <div className="px-1" data-help="shell.view">
              <div className="px-1 pb-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">{t('simple.mode.label')}</div>
              <div role="radiogroup" aria-label={t('simple.mode.label')} className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-950 border border-slate-800">
                {(['simple', 'advanced'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={uiMode === mode}
                    onClick={() => setUiMode(mode)}
                    title={t(`simple.mode.${mode}Hint`)}
                    className={`px-2 py-1 rounded-md text-[11px] font-bold cursor-pointer transition truncate ${ring} ${
                      uiMode === mode ? 'bg-emerald-700 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t(`simple.mode.${mode}`)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button
            data-help="shell.settings"
            onClick={() => setActiveTab('SETTINGS')}
            aria-current={activeTab === 'SETTINGS' ? 'page' : undefined}
            aria-label={compact ? t('nav.settings') : undefined}
            {...tipProps(t('nav.settings'))}
            className={`pz-nav ${activeTab === 'SETTINGS' ? 'pz-nav-on ' : ''}w-full flex items-center gap-2.5 rounded-lg text-xs font-medium transition cursor-pointer ${ring} ${compact ? 'justify-center py-2.5' : 'px-3 py-2.5'} ${
              activeTab === 'SETTINGS'
                ? 'bg-slate-800 text-slate-100 font-bold border border-slate-700'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0 text-slate-400" aria-hidden="true" />
            {!compact && <span className="truncate">{t('nav.settings')}</span>}
          </button>
        </div>
      </aside>
      {canFold && (
        <ResizeHandle
          axis="x"
          getSize={() => width}
          setSize={(px) => {
            const next = dragSidebar(px, rail.max, { ...rail.state, collapsed: compact });
            rail.save({ collapsed: own ? rail.state.collapsed : next.collapsed, width: next.width ?? rail.state.width });
            if (own && next.collapsed !== compact) patchOwnLayout(layout.id, { column: next.collapsed ? 'icons' : 'full' });
          }}
          onReset={() => {
            rail.save({ collapsed: own ? rail.state.collapsed : false, width: null });
            if (own) patchOwnLayout(layout.id, { column: 'full' });
          }}
          title={t('nav.resizeTitle')}
          label={t('nav.resizeLabel')}
          className="pz-resize flex w-1.5 bg-slate-950"
        />
      )}
      {tip.node}
      {picker}
    </>
  );
};
