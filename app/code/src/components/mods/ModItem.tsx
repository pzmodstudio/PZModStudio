import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Coffee, Image as ImageIcon, List, ListOrdered, MapPin, Package, Puzzle, Star } from 'lucide-react';
import { MenuItem, useContextMenu } from '../common/ContextMenu';
import { TauriService } from '../../services/tauri';
import { useModThumb } from '../../services/modThumbs';
import { useModLists } from '../../services/modLists';
import { pinMenuItem } from '../../services/pins';
import { openModDiagnosis } from '../../services/modFocus';
import { openModWindow, openWorkshopWindow } from '../windows/open';
import { starItemOf } from '../../utils/starred';
import {
  DENSITY_KEY,
  Densities,
  ModBadge,
  ModItemDensity,
  ModItemInput,
  ModItemShape,
  ModListKind,
  ROW_HEIGHT,
  VIRTUAL_FROM,
  bareId,
  densityOf,
  parseDensities,
  repeatedKeys,
  rowWindow,
  setDensity,
  shapeModItem,
} from '../../utils/modItem';
import { ModItemActions, buildModItemMenu } from '../../utils/modItemMenu';
import { ModItemIndex, useModItemIndex } from './modItemEnv';
import { sourceOf } from '../common/SourceBadge';
import { KitSource, kitSourceOf, modRowAttrs, rowStateOf } from '../../theme/stateAttrs';
import './modItem.css';

// ---- density, remembered per kind of list ----

let densities: Densities = parseDensities(typeof localStorage === 'undefined' ? null : localStorage.getItem(DENSITY_KEY));
const densityListeners = new Set<() => void>();
const subscribeDensity = (l: () => void) => {
  densityListeners.add(l);
  return () => densityListeners.delete(l);
};
export const useModItemDensity = (kind: ModListKind): [ModItemDensity, (d: ModItemDensity) => void] => {
  const all = useSyncExternalStore(subscribeDensity, () => densities);
  const set = useCallback(
    (d: ModItemDensity) => {
      densities = setDensity(densities, kind, d);
      try {
        if (Object.keys(densities).length === 0) localStorage.removeItem(DENSITY_KEY);
        else localStorage.setItem(DENSITY_KEY, JSON.stringify(densities));
      } catch {
        // only a convenience
      }
      densityListeners.forEach((l) => l());
    },
    [kind],
  );
  return [densityOf(all, kind), set];
};

// ---- one row ----

const BADGE_ICON: Record<ModBadge, React.ElementType> = { favorite: Star, java: Coffee, map: MapPin, library: Package };

const KindIcon: React.FC<{ item: ModItemShape }> = ({ item }) => {
  const Icon = item.badges.includes('map') ? MapPin : item.badges.includes('library') ? Package : ListOrdered;
  return <Icon className="pz-mi-kind" aria-hidden="true" />;
};

export interface ModItemRowProps {
  item: ModItemShape;
  density: ModItemDensity;
  /** Its place, when the list is an order. */
  rank?: number;
  menu: () => MenuItem[];
  onOpen: () => void;
  onClick?: () => void;
  /** Right side: a number, a button, what the list wants to add. */
  right?: React.ReactNode;
  /** The row is in view: only then is its picture asked for. */
  visible?: boolean;
  paths?: ModItemIndex['env']['paths'];
  selected?: boolean;
  /** Where it comes from (for a kit's data-source). */
  source?: KitSource | null;
}

/** One mod: picture, name, state and badges; right-click its menu, double-click its window. */
export const ModItemRow: React.FC<ModItemRowProps> = React.memo(({ item, density, rank, menu, onOpen, onClick, right, visible = true, paths, selected, source }) => {
  const { t } = useTranslation();
  const showMenu = useContextMenu();
  const src = useModThumb(paths, item.posterFile, item.workshopId, item.preview, visible);
  const [broken, setBroken] = useState(false);
  const stateText = t(`modItem.state.${item.state}`);
  const tip = item.state === 'warning' && item.warning ? `${stateText}: ${item.warning.message}` : stateText;
  return (
    <div
      role="listitem"
      tabIndex={0}
      data-menu-subject="mod"
      data-menu-label={item.name}
      {...modRowAttrs({
        id: item.id,
        on: item.on,
        state: rowStateOf(item.warning ? [item.warning] : [], item.installed),
        selected,
        source,
        favorite: item.badges.includes('favorite'),
      })}
      data-item-state={item.state}
      data-density={density}
      aria-label={`${item.name}, ${stateText}${item.badges.length ? `, ${item.badges.map((b) => t(`modItem.badge.${b}`)).join(', ')}` : ''}`}
      className={`pz-mi${selected ? ' is-selected' : ''}`}
      style={{ height: ROW_HEIGHT[density] }}
      onClick={onClick}
      onDoubleClick={(e) => !(e.target as Element).closest('button, a, input') && onOpen()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) {
          e.preventDefault();
          onOpen();
        }
      }}
      onContextMenu={(e) => showMenu(e, menu(), { label: item.name, icon: Puzzle, image: broken ? null : src })}
      title={t('modItem.hint')}
    >
      {rank !== undefined && <span className="pz-mi-rank">{rank}</span>}
      <span className="pz-mi-pic" aria-hidden="true">
        {src && !broken ? <img src={src} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} /> : <KindIcon item={item} />}
      </span>
      <span className="pz-mi-text">
        <span className="pz-mi-name">{item.name}</span>
        {density === 'big' && (
          <span className="pz-mi-sub">
            <span className="pz-mi-state-word">{stateText}</span>
            {item.state === 'warning' && item.warning && <span className="pz-mi-why">· {item.warning.message}</span>}
          </span>
        )}
      </span>
      {item.badges.length > 0 && (
        <span className="pz-mi-badges">
          {item.badges.map((b) => {
            const Icon = BADGE_ICON[b];
            return (
              <span key={b} className={`pz-mi-badge pz-mi-badge-${b}`} title={t(`modItem.badge.${b}`)}>
                <Icon aria-hidden="true" />
              </span>
            );
          })}
        </span>
      )}
      {right}
      <span className="pz-mi-state" title={tip}>
        {item.state === 'warning' ? <AlertTriangle aria-hidden="true" /> : <i aria-hidden="true" />}
      </span>
    </div>
  );
});
ModItemRow.displayName = 'ModItemRow';

// ---- the list ----

export interface ModItemListProps {
  kind: ModListKind;
  items: ModItemInput[];
  /** Shows each one's place (a load order). */
  numbered?: boolean;
  /** Switches a mod in the list's profile; null: the list says why it cannot (`toggleReason`). */
  onToggle?: ((id: string) => void) | null;
  toggleReason?: string;
  /** Extra menu items for one mod, added before the shared ones' last group. */
  extraMenu?: (item: ModItemShape) => MenuItem[];
  /** A menu of its own for an item not installed (a Workshop item's: subscribe…). */
  menuFor?: (item: ModItemShape) => MenuItem[] | null;
  onItemClick?: (item: ModItemShape) => void;
  /** Double-click / Enter; default: the mod in its window (a Workshop item: its page in a window). */
  onOpen?: (item: ModItemShape) => void;
  right?: (item: ModItemShape) => React.ReactNode;
  /** Under a row (an expanded explanation, shown for `selectedId`): while one is open the list is drawn whole. */
  below?: (item: ModItemShape) => React.ReactNode;
  selectedId?: string | null;
  /** CSS max-height of the scrolling area. */
  maxHeight?: string;
  label: string;
  /** Without the header (a list inside a card that already says what it is). */
  bare?: boolean;
  empty?: React.ReactNode;
}

/** Inputs to rows, with the app's own data filled in (installed mod, findings, favorite). */
export const useShapedItems = (items: ModItemInput[]): { shaped: ModItemShape[]; ix: ModItemIndex | null; isFav: (s: ModItemShape) => boolean; toggleFav: (s: ModItemShape) => Promise<void> } => {
  const ix = useModItemIndex();
  const lists = useModLists(ix?.env.paths.user_zomboid_dir ?? '');
  const favOf = useCallback((s: { id: string; name: string; workshopId: string | null }) => lists.isFavorite(starItemOf({ mod_id: s.id, name: s.name, workshop_id: s.workshopId })), [lists]);
  const shaped = useMemo(
    () =>
      items.map((it) => {
        const id = bareId(it.id);
        const mod = it.mod !== undefined ? it.mod : ix?.byId.get(id) ?? null;
        const base = shapeModItem({ ...it, mod, issues: it.issues ?? ix?.issuesById.get(id) });
        return favOf(base) ? { ...base, badges: (['favorite', ...base.badges.filter((b) => b !== 'favorite')] as ModBadge[]) } : base;
      }),
    [items, ix, favOf],
  );
  return {
    shaped,
    ix,
    isFav: favOf,
    toggleFav: (s) => lists.toggleFavorite(starItemOf({ mod_id: s.id, name: s.name, workshop_id: s.workshopId })),
  };
};

/** The shared actions for a mod: what its right-click offers wherever it is listed. */
export const modItemActions = (ix: ModItemIndex | null, extra: Partial<ModItemActions> = {}): ModItemActions & { openWindow: (item: ModItemShape) => void } => ({
  openWindow: (s) => (s.installed ? openModWindow(s.id, s.name) : s.workshopId ? openWorkshopWindow('workshop', s.workshopId, s.name) : undefined),
  openWorkshop: (s) => s.workshopId && openWorkshopWindow('workshop', s.workshopId, s.name),
  searchWorkshop: ix?.env.onSearchInBrowser ? (s) => ix.env.onSearchInBrowser!(s.name) : undefined,
  diagnosis: (s) => (s.installed ? openModDiagnosis({ kind: 'mod', id: s.id }, s.name) : s.workshopId ? openModDiagnosis({ kind: 'workshop', id: s.workshopId }, s.name) : undefined),
  showInModList: ix ? (s) => ix.env.onShowInModList(s.id) : undefined,
  copyId: (s) => void navigator.clipboard?.writeText(s.id),
  ...extra,
});

/**
 * The menu one mod gets anywhere: the shared builder fed with the app's own actions (its window,
 * its Workshop page, its folder, diagnosis, the Mod List, favorite, pin, copy). `onToggle` left
 * out: no on/off item; null: greyed with `toggleReason`.
 */
export const sharedModMenu = (
  t: (key: string, opts?: Record<string, unknown>) => string,
  s: ModItemShape,
  ix: ModItemIndex | null,
  o: {
    isFav: (s: ModItemShape) => boolean;
    toggleFav: (s: ModItemShape) => Promise<void>;
    onToggle?: ((id: string) => void) | null;
    toggleReason?: string;
    /** Already in its own window: no "Open in a window". */
    inWindow?: boolean;
    /** Already in the Mod List: no "Show in the Mod List". */
    inModList?: boolean;
    /** No favourite item (the Studio's own mods are not starred anywhere). */
    noFavorite?: boolean;
  },
): MenuItem[] => {
  const root = ix?.env.catalogById?.get(s.id)?.root_dir;
  return buildModItemMenu(
    t,
    s,
    modItemActions(ix, {
      ...(o.onToggle !== undefined ? { toggle: o.onToggle ? (x: ModItemShape) => o.onToggle!(x.id) : null, toggleReason: o.toggleReason } : {}),
      openFolder: root && ix ? () => void TauriService.openModFolder(ix.env.paths, root) : undefined,
      favorite: o.noFavorite ? undefined : { on: o.isFav(s), toggle: () => void o.toggleFav(s) },
      pin: pinMenuItem({ kind: 'mod', id: s.id, name: s.name }),
      ...(o.inWindow ? { openWindow: undefined } : {}),
      ...(o.inModList ? { showInModList: undefined } : {}),
    }),
  );
};

export const ModItemList: React.FC<ModItemListProps> = ({
  kind,
  items,
  numbered,
  onToggle,
  toggleReason,
  extraMenu,
  menuFor,
  onItemClick,
  onOpen,
  right,
  below,
  selectedId,
  maxHeight = 'min(62vh, 560px)',
  label,
  bare,
  empty,
}) => {
  const { t } = useTranslation();
  const [density, setDensityFor] = useModItemDensity(kind);
  const { shaped, ix, isFav, toggleFav } = useShapedItems(items);
  // Rows keep their key when rows above them come or go; only a key seen twice takes its place.
  const dupKeys = useMemo(() => repeatedKeys(shaped), [shaped]);
  const rowH = ROW_HEIGHT[density];
  // A row unfolded under another (`below` with a selection) has its own height: then everything is drawn.
  const virtual = shaped.length > VIRTUAL_FROM && !(below && selectedId) && maxHeight !== 'none';

  const box = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState({ top: 0, height: 600 });
  const frame = useRef<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || !virtual || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setScroll((s) => ({ ...s, height: el.clientHeight || s.height })));
    ro.observe(el);
    return () => ro.disconnect();
  }, [virtual]);
  const onScroll = () => {
    if (!virtual || frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const el = box.current;
      if (el) setScroll({ top: el.scrollTop, height: el.clientHeight || 600 });
    });
  };
  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
  }, []);

  const win = virtual ? rowWindow(scroll.top, scroll.height, rowH, shaped.length) : { start: 0, end: shaped.length, padTop: 0, padBottom: 0 };

  const menuOf = (s: ModItemShape): MenuItem[] => {
    const own = menuFor?.(s);
    if (own) return own;
    const base = sharedModMenu(t, s, ix, { isFav, toggleFav, ...(onToggle !== undefined ? { onToggle, toggleReason } : {}) });
    const more = extraMenu?.(s) ?? [];
    return more.length > 0 ? [...base, { ...more[0], separatorBefore: true }, ...more.slice(1)] : base;
  };
  const open = (s: ModItemShape) => (onOpen ? onOpen(s) : modItemActions(ix).openWindow(s));

  return (
    <div className="pz-mi-list" data-kind={kind}>
      {!bare && (
        <div className="pz-mi-head">
          <span className="pz-mi-count">{label}</span>
          <span role="radiogroup" aria-label={t('modItem.density.title')} className="pz-mi-density">
            {(['compact', 'big'] as const).map((d) => {
              const Icon = d === 'compact' ? List : ImageIcon;
              return (
                <button key={d} type="button" role="radio" aria-checked={density === d} title={t(`modItem.density.${d}`)} aria-label={t(`modItem.density.${d}`)} onClick={() => setDensityFor(d)}>
                  <Icon aria-hidden="true" />
                </button>
              );
            })}
          </span>
        </div>
      )}
      {shaped.length === 0 ? (
        empty ?? null
      ) : (
        <div ref={box} role="list" aria-label={label} className="pz-mi-scroll" style={{ maxHeight }} onScroll={onScroll}>
          {win.padTop > 0 && <div style={{ height: win.padTop }} aria-hidden="true" />}
          {shaped.slice(win.start, win.end).map((s, n) => {
            const at = win.start + n;
            return (
              <React.Fragment key={dupKeys.has(s.key) ? `${s.key}-${at}` : s.key}>
                <ModItemRow
                  item={s}
                  density={density}
                  rank={numbered ? at + 1 : undefined}
                  menu={() => menuOf(s)}
                  onOpen={() => open(s)}
                  onClick={onItemClick ? () => onItemClick(s) : undefined}
                  right={right?.(s)}
                  paths={ix?.env.paths}
                  selected={selectedId === s.id}
                  source={s.installed ? kitSourceOf(sourceOf(s.id, ix?.env.catalogById?.get(s.id)).kind) : s.workshopId ? 'steam' : null}
                />
                {below?.(s)}
              </React.Fragment>
            );
          })}
          {win.padBottom > 0 && <div style={{ height: win.padBottom }} aria-hidden="true" />}
        </div>
      )}
    </div>
  );
};
