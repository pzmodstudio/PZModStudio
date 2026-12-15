import { openRequiredItem } from '../../utils/workshopRequirement';
import { freshProfile } from '../../utils/profiles';
import React, { useState, useRef, useMemo, useEffect } from 'react';
import { ModInfo, HealthIssue, CatalogModSummary, AppInstance, ModErrorStat, profileMembers, STUDIO_LINK_MOD_ID, ModMeta, ModGroup, SortResult } from '../../types';
import { ModMetaDialog } from './ModMetaDialog';
import { dependentsOf, enableWithRequirements } from '../../utils/planner';
import { sourceOf } from '../common/SourceBadge';
import { findGoTo, goTo } from '../common/goTo';
import { flashTarget } from '../common/goToFlash';
import { MenuEvent, MenuItem, menuGroup, useContextMenu } from '../common/ContextMenu';
import { filterRowProps, searchSubject } from '../common/subjectMenus';
import { pinMenuItem } from '../../services/pins';
import { focusKind, isToggleKey } from '../../utils/shortcuts';
import { StudioPathsUI } from '../settings/SettingsModule';
import { TauriService, explainError, reportBackendError, reportNotice } from '../../services/tauri';
import { findInstalledDependencyInMods, normalizeModId } from './modLookup';
import { ModPresets } from './ModPresets';
import { ModListHistory } from './ModListHistory';
import { ModInspector } from './ModInspector';
import { GroupPanel, GroupThumb, deleteGroupConfirmed, pickGroupImage } from './GroupPanel';
import { GROUP_COLORS, GroupMenuAction, GroupMenuEntry, colorChoices, groupMembers, groupMenuActions, groupMenuPlan, groupStillThere, headerClick, headerKey, headingToUnfold } from '../../utils/groupPanel';
import { openModWindow } from '../windows/open';
import { sharedModMenu } from '../mods/ModItem';
import { useModItemIndex } from '../mods/modItemEnv';
import { shapeModItem } from '../../utils/modItem';
import { ModRowBody } from './ModRow';
import { busyAttr, firstGroupColor, groupHeadAttrs, kitSourceOf, modRowAttrs, rowStateOf } from '../../theme/stateAttrs';
import { MOD_FILTERS, MOD_SOURCES, ModFilterId, SIMPLE_MOD_FILTERS, issuesByModOf, modTagsOf, tagLabel } from './modFacets';
import { FilterChip, MAIN_TABS, ModListControl, folded, hiddenFilterChips } from '../../utils/modListControls';
import { ControlsChecklist, FilterChips, MoreFiltersButton, useModListControls } from './ModListFold';
import { useUiMode } from '../../hooks/useUiMode';
import { simpleRowIssues } from '../../utils/uiMode';
import { StarButton, useKeepActions } from '../common/keep';
import { StarredList, useStarredEntries } from '../common/Starred';
import { starItemOf } from '../../utils/starred';
import { KeptVersions } from './KeptVersions';
import { useRowKeep } from './useRowKeep';
import { LoadRules } from './LoadRules';
import { useTranslation } from 'react-i18next';
import { useChangeRevision, noteChange } from '../../services/changes';
import {
  AlertTriangle,
  Archive,
  ArrowDownCircle,
  ArrowUpCircle,
  BookOpen,
  Check,
  CheckSquare,
  ChevronsDown,
  ChevronsUp,
  Copy,
  EyeOff,
  FolderOpen,
  Filter,
  FolderX,
  ListOrdered,
  MapPin,
  Package,
  PackagePlus,
  RefreshCw,
  Search,
  ShieldCheck,
  Square,
  ChevronDown,
  ChevronRight,
  StickyNote,
  Tags,
  Wand2,
  X,
  Undo2,
  Redo2,
  UserMinus,
  Trash2, AppWindow, Stethoscope, Puzzle, ArrowUpDown, ListPlus, Eye, PanelRight, FoldVertical, UnfoldVertical, Palette, ImagePlus, ImageOff, Pencil, ToggleRight, CircleSlash, Star, StarOff, Users } from 'lucide-react';
import { openModDiagnosis } from '../../services/modFocus';
import { tHtml } from '../../i18n/html';
import { Button, Panel } from '../../theme/ui';
import { alwaysInScope, hiddenModIds, hiddenWithGroups, isStudioGroup, isStudioMod, keptOutOfSwitchAllOn, studioNoteKey } from '../../utils/studioMods';
import { ask } from '../common/ask';
import { openModKinds } from '../common/ModKindsDialog';

/** A colour's swatch as a menu icon (the ring and the list draw icons as components). */
const swatchIcons = new Map<string, React.FC<{ className?: string; style?: React.CSSProperties }>>();
const swatchIcon = (color: string) => {
  let icon = swatchIcons.get(color);
  if (!icon) {
    const hex = GROUP_COLORS[color]?.hex ?? 'currentColor';
    icon = ({ className, style }) => (
      <svg viewBox="0 0 18 18" className={className} style={style} aria-hidden="true">
        <circle cx="9" cy="9" r="6.5" fill={hex} />
      </svg>
    );
    swatchIcons.set(color, icon);
  }
  return icon;
};
interface LoadOrderModuleProps {
  paths: StudioPathsUI;
  mods: ModInfo[];
  onReorder: (newOrder: ModInfo[]) => void;
  onToggleMod: (modId: string) => void;
  onRefreshMods: () => void;
  onGoToSettings: () => void;
  onLoadMockups: (mockMods: ModInfo[]) => void;
  onApplyPresetLoadOrder?: (presetLoadOrder: string[], activeIds: string[]) => void;
  openedPackageFolder?: string | null;
  /** Issues from the shared health check (useModHealth); null until the first check. */
  healthIssues?: HealthIssue[] | null;
  /** Installed mods as the game sees them (source, origin), from useModHealth. */
  catalogById?: Map<string, CatalogModSummary>;
  /** What each mod did to the last session's log, by the name the game writes. */
  errorStats?: Map<string, ModErrorStat>;
  /** Mod id -> how long its files took to load last session, in ms (the game's DebugLog). */
  loadTimes?: Map<string, number>;
  /** Share of the game's time per mod (%), from the last profiler measurement. */
  gameShares?: Map<string, number>;
  /** Opens this Workshop item's page in Browse Mods (where the Workshop link lives). */
  onOpenInBrowser?: (workshopId: string) => void;
  /** Explore, on the whole Favorites list (starred mods outside this profile or not installed). */
  onOpenFavorites?: () => void;
  /** Searches the Workshop in Explore Mods (a mod that is not installed has no item to open). */
  onSearchInBrowser?: (text: string) => void;
  /** Opens the Mod Merger on this conflicting file (a row chip's fix). */
  onOpenMerger?: (relativePath: string) => void;
  /** Opens Mod Health, for a fix a row cannot apply by itself. */
  onGoToHealth?: (issue?: HealthIssue) => void;
  /** The player's load-order rules changed: the health check reads them again. */
  onRulesChanged?: () => void;
  /** Every saved profile, so the list can show which of them a mod belongs to. */
  profiles?: AppInstance[];
  activeProfileId?: string | null;
  /** After "Add to a profile…": the profiles are read again. */
  onProfilesChanged?: () => void;
  /** Another screen asked to see this mod: it is selected, scrolled to and highlighted. */
  focusModId?: string | null;
  onFocusHandled?: () => void;
}

const PACKAGE_COLOR_PALETTES = [
  { border: 'border-l-cyan-400', bgMatch: 'bg-cyan-950/25 hover:bg-cyan-950/40 border-cyan-900/40', badge: 'bg-cyan-950/90 text-cyan-300 border-cyan-700/60' },
  { border: 'border-l-emerald-400', bgMatch: 'bg-emerald-950/25 hover:bg-emerald-950/40 border-emerald-900/40', badge: 'bg-emerald-950/90 text-emerald-300 border-emerald-700/60' },
  { border: 'border-l-amber-400', bgMatch: 'bg-amber-950/25 hover:bg-amber-950/40 border-amber-900/40', badge: 'bg-amber-950/90 text-amber-300 border-amber-700/60' },
  { border: 'border-l-purple-400', bgMatch: 'bg-purple-950/25 hover:bg-purple-950/40 border-purple-900/40', badge: 'bg-purple-950/90 text-purple-300 border-purple-700/60' },
  { border: 'border-l-pink-400', bgMatch: 'bg-pink-950/25 hover:bg-pink-950/40 border-pink-900/40', badge: 'bg-pink-950/90 text-pink-300 border-pink-700/60' },
  { border: 'border-l-indigo-400', bgMatch: 'bg-indigo-950/25 hover:bg-indigo-950/40 border-indigo-900/40', badge: 'bg-indigo-950/90 text-indigo-300 border-indigo-700/60' },
  { border: 'border-l-rose-400', bgMatch: 'bg-rose-950/25 hover:bg-rose-950/40 border-rose-900/40', badge: 'bg-rose-950/90 text-rose-300 border-rose-700/60' },
  { border: 'border-l-teal-400', bgMatch: 'bg-teal-950/25 hover:bg-teal-950/40 border-teal-900/40', badge: 'bg-teal-950/90 text-teal-300 border-teal-700/60' },
];

/** The questions worth asking of a long mod list. */
/**
 * A row's border colour and background. Every row has the same border widths (1px, 4px on the
 * left), whatever its state, so the switches and names of all rows sit on the same line; states
 * change colours and rings only.
 */
function rowFrame(row: {
  isSelected: boolean;
  isConflictPartner: boolean;
  isOpenedPackage: boolean;
  worstIssue: 'error' | 'warning' | null;
  packageColor: { border: string; bgMatch: string } | null;
  enabled: boolean;
}): string {
  const border = row.worstIssue === 'error'
    ? 'border-red-500/80'
    : row.isConflictPartner || row.worstIssue === 'warning' || row.isOpenedPackage
    ? 'border-amber-500/70'
    : row.isSelected
    ? 'border-emerald-500/60'
    : 'border-slate-800';
  const left = row.packageColor ? row.packageColor.border : '';
  const background = row.isSelected
    ? 'bg-slate-800/90 ring-1 ring-emerald-500/40 shadow-lg'
    : row.isConflictPartner
    ? 'bg-amber-950/80 ring-2 ring-amber-400/50 animate-pulse'
    : row.worstIssue === 'error'
    ? 'bg-red-950/40 hover:bg-red-950/55'
    : row.worstIssue === 'warning'
    ? 'bg-amber-950/30 hover:bg-amber-950/45'
    : row.packageColor
    ? row.packageColor.bgMatch.split(' ').filter((c) => !c.startsWith('border-')).join(' ')
    : row.isOpenedPackage
    ? 'bg-amber-950/20 hover:bg-amber-950/30'
    : row.enabled
    ? 'bg-slate-900/90 hover:bg-slate-800/80'
    : 'bg-slate-950/40 opacity-80 hover:opacity-100';
  return `${border} ${left} ${background}`;
}

/** How the list is shown (only the view: the load order stays as it is). */
/** Findings about the order: stale from the moment the order changes until the check is back. */
const ORDER_CODES = new Set(['dependency_after', 'load_after_order', 'load_before_order']);

type SortBy = 'order' | 'name' | 'newest' | 'oldest';
const SORTS: SortBy[] = ['order', 'name', 'newest', 'oldest'];

export const LoadOrderModule: React.FC<LoadOrderModuleProps> = ({
  paths,
  mods,
  onReorder,
  onToggleMod,
  onRefreshMods,
  onGoToSettings,
  onApplyPresetLoadOrder,
  openedPackageFolder,
  healthIssues = null,
  catalogById,
  errorStats,
  loadTimes,
  gameShares,
  onOpenInBrowser,
  onOpenFavorites,
  onSearchInBrowser,
  onOpenMerger,
  onGoToHealth,
  onRulesChanged,
  profiles = [],
  activeProfileId = null,
  onProfilesChanged,
  focusModId = null,
  onFocusHandled,
}) => {
  const showContextMenu = useContextMenu();
  // Nothing is picked on entering the screen: the inspector stays empty until a mod is clicked.
  const [selectedModId, setSelectedModId] = useState<string | null>(null);
  // Or one of the player's groups (its heading clicked): the right pane shows the group instead.
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  /** The heading's menu asked the group panel to rename (a new number each time). */
  const [renameReq, setRenameReq] = useState<{ name: string; n: number } | null>(null);
  const renameCount = useRef(0);
  // A mod picked (a row, a jump, a member of the group panel) replaces the group panel.
  useEffect(() => {
    if (selectedModId) setSelectedGroup(null);
  }, [selectedModId]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const { t } = useTranslation();
  /**
   * Simple: switch mods on and off, put them in order (by hand or Auto-Sort), search, and the
   * problems in plain words. Groups, notes, list presets, origin/tag filters and sorting by name or
   * date are Complete's; nothing is lost, it is all there again in Complete.
   */
  const simple = useUiMode()[0] === 'simple';
  const changeRev = useChangeRevision();
  const [assigningModId, setAssigningModId] = useState<string | null>(null);
  const [targetPosInput, setTargetPosInput] = useState<string>('');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  /** Auto-sort is asking the backend (data-busy on its button). */
  const [sorting, setSorting] = useState(false);
  const [showAutoSortNotice, setShowAutoSortNotice] = useState<boolean>(false);
  const [dontShowNoticeChecked, setDontShowNoticeChecked] = useState<boolean>(false);


  /** The mod whose kept versions are open in the dialog. */
  const [keptVersionsOf, setKeptVersionsOf] = useState<ModInfo | null>(null);
  /** The mod whose load-order rules are open in the dialog. */
  const [rulesOf, setRulesOf] = useState<ModInfo | null>(null);

  /**
   * Undo / redo: what the list was (order and switches) before each change made here. Restored
   * onto the mods as they are now, so a mod installed since is kept, at the end.
   */
  type Snap = { id: string; on: boolean }[];
  const history = useRef<Snap[]>([]);
  const future = useRef<Snap[]>([]);
  const [, setHistoryTick] = useState(0);
  const snapOf = (list: ModInfo[]): Snap => list.map((m) => ({ id: m.mod_id, on: m.enabled }));
  const sameSnap = (a: Snap, b: Snap) => a.length === b.length && a.every((x, i) => x.id === b[i].id && x.on === b[i].on);
  const remember = () => {
    const now = snapOf(mods);
    const last = history.current[history.current.length - 1];
    if (!last || !sameSnap(last, now)) {
      history.current.push(now);
      if (history.current.length > 50) history.current.shift();
    }
    future.current = [];
    saveHistory();
    setHistoryTick((n) => n + 1);
  };
  const restore = (snap: Snap) => {
    const byId = new Map(mods.map((m) => [m.mod_id, m]));
    const out = snap.filter((x) => byId.has(x.id)).map((x) => ({ ...byId.get(x.id)!, enabled: x.on }));
    const kept = new Set(snap.map((x) => x.id));
    for (const m of mods) if (!kept.has(m.mod_id)) out.push(m);
    onReorder(out);
  };
  /** One step back (or forward): a step that changed nothing (a toggle cancelled) is skipped. */
  const step = (from: React.MutableRefObject<Snap[]>, to: React.MutableRefObject<Snap[]>) => {
    const now = snapOf(mods);
    let target: Snap | undefined;
    while ((target = from.current.pop()) && sameSnap(target, now)) {
      // the same as now: try the one before
    }
    if (target) {
      to.current.push(now);
      restore(target);
    }
    saveHistory();
    setHistoryTick((n) => n + 1);
  };
  const undo = () => step(history, future);
  const redo = () => step(future, history);
  // Each profile keeps its own history, across restarts (kept in this browser's storage; the
  // previous lists on disk are in "Previous lists").
  const historyKey = `pzms_list_history_${activeProfileId ?? 'none'}`;
  useEffect(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(historyKey) ?? 'null') as { past: Snap[]; future: Snap[] } | null;
      history.current = kept?.past ?? [];
      future.current = kept?.future ?? [];
    } catch {
      history.current = [];
      future.current = [];
    }
    setHistoryTick((n) => n + 1);
  }, [historyKey]);
  const saveHistory = () => {
    try {
      localStorage.setItem(historyKey, JSON.stringify({ past: history.current, future: future.current }));
    } catch {
      // A convenience: without storage it lasts this session.
    }
  };

  /**
   * The order of the mods that are on changed and Mod Health has not answered yet (it takes a few
   * seconds on a long list): what it said about the order is about the old one, so it is not shown.
   */
  const [orderPending, setOrderPending] = useState(false);
  useEffect(() => setOrderPending(false), [healthIssues]);
  useEffect(() => {
    if (!orderPending) return;
    // Never stuck: the check may have nothing new to say.
    const id = window.setTimeout(() => setOrderPending(false), 20000);
    return () => window.clearTimeout(id);
  }, [orderPending]);

  const triggerReorder = (newOrder: ModInfo[]) => {
    remember();
    const onOrder = (list: ModInfo[]) => list.filter((m) => m.enabled).map((m) => m.mod_id).join('\n');
    if (onOrder(newOrder) !== onOrder(mods)) setOrderPending(true);
    onReorder(newOrder);
  };

  const triggerToggleMod = (modId: string) => {
    remember();
    onToggleMod(modId);
  };

  const showToast = (message: string, _ms?: number) => reportNotice(message);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await onRefreshMods();
    // Everything read again from disk: the profiles, notes and groups too, so what was changed
    // outside the app (the MCP server, a script, Steam) shows without closing it.
    noteChange('profiles');
    noteChange('other');
    setTimeout(() => setIsRefreshing(false), 500);
  };


  const { multiModPackageMap, workshopColorMap } = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of mods) {
      if (m.workshop_id && m.workshop_id !== '9999999999' && !m.mod_id.startsWith('Z_PZModStudio_')) {
        counts[m.workshop_id] = (counts[m.workshop_id] || 0) + 1;
      }
    }


    const multiMap: Record<string, boolean> = {};
    const colorMap: Record<string, typeof PACKAGE_COLOR_PALETTES[0]> = {};
    let colorIdx = 0;

    for (const [wId, count] of Object.entries(counts)) {
      if (count > 1) {
        multiMap[wId] = true;
        colorMap[wId] = PACKAGE_COLOR_PALETTES[colorIdx % PACKAGE_COLOR_PALETTES.length];
        colorIdx++;
      }
    }

    return { multiModPackageMap: multiMap, workshopColorMap: colorMap };
  }, [mods]);

  // Dependency, order and compatibility problems come from the Rust health check (game-exact
  // rules: case-sensitive ids, require/loadModAfter/loadModBefore/incompatible from mod.info).
  // The maps below keep the shapes this screen's badges and buttons already use.
  // Position of each mod in the full list (rows use it instead of scanning the list each time).
  const modIndexById = useMemo(() => new Map(mods.map((m, idx) => [m.mod_id, idx])), [mods]);

  /** The health check's issues by mod, for the row chips; an incompatible pair is on both rows. */
  const issuesByMod = useMemo(
    () => issuesByModOf(orderPending ? (healthIssues ?? []).filter((i) => !ORDER_CODES.has(i.code)) : healthIssues),
    [healthIssues, orderPending]
  );

  const {
    activeConflictsMap,
    missingActiveDependenciesMap,
    missingUninstalledDependenciesMap,
    loadOrderViolationsMap,
  } = useMemo(() => {
    const conflicts: Record<string, { conflictingModId: string; conflictingModName: string }[]> = {};
    const disabledDeps: Record<string, ModInfo[]> = {};
    const uninstalledDeps: Record<string, string[]> = {};
    const violations: Record<string, { requiredModId: string; requiredModName: string; requiredModIndex: number }[]> = {};
    const byId = new Map(mods.map((m, idx) => [m.mod_id, { mod: m, idx }]));
    const nameOf = (id: string) => byId.get(id)?.mod.name ?? id;
    const addViolation = (modId: string, requiredId: string) => {
      const list = (violations[modId] ??= []);
      if (!list.some((v) => v.requiredModId === requiredId)) {
        list.push({ requiredModId: requiredId, requiredModName: nameOf(requiredId), requiredModIndex: byId.get(requiredId)?.idx ?? -1 });
      }
    };

    // Simple counts only what needs acting on, the same rows its chips and Diagnostics show.
    const counted = simple ? simpleRowIssues(healthIssues ?? []) : healthIssues ?? [];
    for (const issue of counted) {
      const modId = issue.mod_id;
      if (!modId) continue;
      if (orderPending && ORDER_CODES.has(issue.code)) continue;
      switch (issue.code) {
        case 'incompatible':
          for (const other of issue.related) {
            (conflicts[modId] ??= []).push({ conflictingModId: other, conflictingModName: nameOf(other) });
            (conflicts[other] ??= []).push({ conflictingModId: modId, conflictingModName: nameOf(modId) });
          }
          break;
        case 'dependency_not_enabled':
          disabledDeps[modId] = issue.related.map((id) => byId.get(id)?.mod).filter((m): m is ModInfo => !!m);
          break;
        case 'missing_dependency':
          (uninstalledDeps[modId] ??= []).push(...issue.related);
          break;
        case 'dependency_after':
        case 'load_after_order':
          issue.related.forEach((req) => addViolation(modId, req));
          break;
        case 'load_before_order':
          // modId must load before the related mod: the related mod is the one out of place.
          issue.related.forEach((other) => addViolation(other, modId));
          break;
      }
    }
    return {
      activeConflictsMap: conflicts,
      missingActiveDependenciesMap: disabledDeps,
      missingUninstalledDependenciesMap: uninstalledDeps,
      loadOrderViolationsMap: violations,
    };
  }, [healthIssues, mods, orderPending, simple]);

  const [orderViolationCycleIdx, setOrderViolationCycleIdx] = useState(0);
  const [conflictCycleIdx, setConflictCycleIdx] = useState(0);
  const [missingDepCycleIdx, setMissingDepCycleIdx] = useState(0);
  const [missingUninstalledCycleIdx, setMissingUninstalledCycleIdx] = useState(0);

  const orderViolationModIds = useMemo(() => Object.keys(loadOrderViolationsMap), [loadOrderViolationsMap]);
  const conflictModIds = useMemo(() => Object.keys(activeConflictsMap), [activeConflictsMap]);
  const missingDepModIds = useMemo(() => Object.keys(missingActiveDependenciesMap), [missingActiveDependenciesMap]);
  const missingUninstalledModIds = useMemo(() => Object.keys(missingUninstalledDependenciesMap), [missingUninstalledDependenciesMap]);

  const handleCycleOrderViolations = () => {
    if (orderViolationModIds.length === 0) return;
    const nextIdx = (orderViolationCycleIdx + 1) % orderViolationModIds.length;
    setOrderViolationCycleIdx(nextIdx);
    handleJumpToMod(orderViolationModIds[nextIdx]);
  };

  const handleCycleConflicts = () => {
    if (conflictModIds.length === 0) return;
    const nextIdx = (conflictCycleIdx + 1) % conflictModIds.length;
    setConflictCycleIdx(nextIdx);
    handleJumpToMod(conflictModIds[nextIdx]);
  };

  const handleCycleMissingDeps = () => {
    if (missingDepModIds.length === 0) return;
    const nextIdx = (missingDepCycleIdx + 1) % missingDepModIds.length;
    setMissingDepCycleIdx(nextIdx);
    handleJumpToMod(missingDepModIds[nextIdx]);
  };

  const handleCycleMissingUninstalled = () => {
    if (missingUninstalledModIds.length === 0) return;
    const nextIdx = (missingUninstalledCycleIdx + 1) % missingUninstalledModIds.length;
    setMissingUninstalledCycleIdx(nextIdx);
    handleJumpToMod(missingUninstalledModIds[nextIdx]);
  };

  const handleFixLoadOrderViolation = (modId: string, requiredModId: string) => {
    const at = mods.findIndex((m) => m.mod_id === modId);
    if (at === -1) return;
    // All that the check said must load before it, not only the one shown: a mod can name a dozen
    // (one at a time looked like the button did nothing, the next one taking its place).
    const wanted = [requiredModId, ...(loadOrderViolationsMap[modId] ?? []).map((v) => v.requiredModId)];
    const ids = new Set(
      wanted.map((id) => findInstalledDependencyInMods(id, mods)?.mod_id).filter((id): id is string => !!id && id !== modId)
    );
    const late = mods.filter((m, i) => ids.has(m.mod_id) && i > at);
    if (late.length === 0) return;
    // They go right before it, keeping their own order among themselves.
    const rest = mods.filter((m) => !late.includes(m));
    const newAt = rest.findIndex((m) => m.mod_id === modId);
    const newOrder = [...rest.slice(0, newAt), ...late, ...rest.slice(newAt)];

    triggerReorder(newOrder);
    handleJumpToMod(modId);
    const name = mods[at].name || modId;
    showToast(
      late.length === 1
        ? t('inspector.movedOne', { name, other: late[0].name || late[0].mod_id })
        : t('inspector.movedMany', { name, count: late.length }),
      4000
    );
  };

  const [sourceFilter, setSourceFilter] = useState<string>('all');
  /** What you are looking for in a list of a hundred mods. See MOD_FILTERS. */
  const [stateFilter, setStateFilter] = useState<ModFilterId>('all');
  const [controls] = useModListControls();
  /**
   * With a profile active the list is about that profile, so the rest of the library is out of
   * the way until asked for. "Show everything" then labels each mod with the profiles using it,
   * which is how you add one to the profile you are in.
   */
  const [showEveryMod, setShowEveryMod] = useState<boolean>(false);
  // Simple has no buttons for the other filters: whatever Complete left set goes back to "all".
  useEffect(() => {
    if (!simple) return;
    setSourceFilter('all');
    setTagFilter('all');
    setGroupFilter('all');
    setStateFilter((f) => (SIMPLE_MOD_FILTERS.includes(f) ? f : 'all'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simple]);

  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? null;
  const keep = useKeepActions(paths, profiles, onProfilesChanged, showToast);
  // A star on a mod: its Workshop item, else the mod itself (a local mod has no real item).
  const starTarget = (m: ModInfo) => ({ ...starItemOf(m), installedModIds: [m.mod_id] });
  const itemIndex = useModItemIndex();
  /**
   * A right-click on the selected mod's detail: the mod's own actions as every list offers them
   * (its window, its star, its page, folder, diagnosis, pin), the Mod List's own row menu keeping
   * the rest. The Studio's own mods are not starred, as on their row.
   */
  const detailMenu = (mod: ModInfo): MenuItem[] => [
    ...sharedModMenu(t, shapeModItem({ id: mod.mod_id, mod }), itemIndex, {
      isFav: () => keep.isFavorite(starTarget(mod)),
      toggleFav: () => keep.toggleFavorite(starTarget(mod)),
      onToggle: mod.mod_id === STUDIO_LINK_MOD_ID && !!activeProfile && mod.enabled ? null : handleToggleSingleMod,
      toggleReason: t('modList.menu.linkAlwaysOn'),
      inModList: true,
      noFavorite: isStudioMod(mod.mod_id),
    }),
    ...menuGroup({ label: t('modList.menu.groups'), icon: Tags, separatorBefore: true }, rowKeep.groupItems([mod])),
    ...menuGroup({ label: t('modList.rowMenu.lists'), icon: ListPlus, separatorBefore: true }, rowKeep.listItems([mod], false)),
    ...menuGroup({ label: t('modList.rowMenu.profiles'), icon: Users, separatorBefore: true }, rowKeep.profileItems([mod])),
  ];
  const starMembers = useMemo(() => (activeProfile ? profileMembers(activeProfile) : null), [activeProfile]);
  const starred = useStarredEntries(paths.user_zomboid_dir, mods, starMembers);
  const inActiveProfile = useMemo(
    () => new Set(activeProfile ? profileMembers(activeProfile) : []),
    [activeProfile]
  );
  /**
   * The mods the list is about: with a profile active and "everything" off, that profile's mods
   * (and anything switched on); otherwise every installed mod. The header's numbers and the
   * filters' counts are about these, so an empty profile says it is empty. The Studio's own tools
   * (the Link, always on; the Agent, the Mod Profiler, the Bridge, off until turned on) are rows of
   * every profile, so they can be switched on where they are wanted.
   */
  const scopeMods = useMemo(() => {
    if (!activeProfile) return mods;
    return mods.filter((m) => showEveryMod || inActiveProfile.has(m.mod_id) || m.enabled || alwaysInScope(m));
  }, [mods, activeProfile, showEveryMod, inActiveProfile]);
  /** Workshop items installed in all, whichever profile: what Steam calls your subscribed items. */
  const libraryWorkshopItems = useMemo(
    () => new Set(mods.filter((m) => m.workshop_id && m.workshop_id !== '9999999999' && !m.mod_id.startsWith('Z_PZModStudio_')).map((m) => m.workshop_id)).size,
    [mods]
  );
  const headerStats = useMemo(() => {
    const workshop = new Set<string>();
    let mapCount = 0;
    let libCount = 0;
    let scriptCount = 0;
    let active = 0;
    for (const m of scopeMods) {
      if (m.workshop_id && m.workshop_id !== '9999999999' && !m.mod_id.startsWith('Z_PZModStudio_')) workshop.add(m.workshop_id);
      if (m.enabled) active++;
      if (m.is_map_mod) mapCount++;
      else if (m.is_library) libCount++;
      else scriptCount++;
    }
    return { workshop: workshop.size, total: scopeMods.length, active, mapCount, libCount, scriptCount };
  }, [scopeMods]);
  /** mod id -> the profiles it belongs to, on or off. */
  const profilesByMod = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const p of profiles) {
      for (const id of profileMembers(p)) {
        map.set(id, [...(map.get(id) ?? []), p.name]);
      }
    }
    return map;
  }, [profiles]);
  /**
   * Installed mods no profile holds, on or off: usually subscribed from the Steam website, which
   * the Studio never sees happen. While a profile is active they are out of sight, so the list
   * says they are there and offers to add them (switched off). The game's Mods screen offers the
   * same through the Studio Link mod.
   */
  const orphanMods = useMemo(
    () =>
      activeProfile
        ? mods.filter(
            (m) =>
              !m.not_installed &&
              !m.enabled &&
              !isStudioMod(m.mod_id) &&
              !profilesByMod.has(m.mod_id)
          )
        : [],
    [mods, activeProfile, profilesByMod]
  );
  const orphanKey = orphanMods.map((m) => m.mod_id).sort().join('|');
  const [dismissedOrphans, setDismissedOrphans] = useState<string>('');
  /** "Show them" of the banner: only the mods no profile lists, until cleared. */
  const [onlyOrphans, setOnlyOrphans] = useState(false);
  /** The mod in the inspector: the one picked (none until one is), from the rows on show: the
   *  mods in no profile are out of the profile's scope but shown on their own. */
  const selectedMod = (onlyOrphans ? orphanMods : scopeMods).find((m) => m.mod_id === selectedModId) ?? null;
  // Once every such mod joined a profile there is nothing left to show: the filter ends with the
  // banner instead of leaving an empty list.
  useEffect(() => {
    if (onlyOrphans && orphanMods.length === 0) setOnlyOrphans(false);
  }, [onlyOrphans, orphanMods.length]);
  const addOrphansToProfile = async () => {
    if (!activeProfile || orphanMods.length === 0) return;
    const current = await freshProfile(paths.user_zomboid_dir || '', activeProfile);
    const members = profileMembers(current);
    const added = orphanMods.map((m) => m.mod_id).filter((id) => !members.includes(id));
    try {
      await TauriService.setProfileMembers(paths.user_zomboid_dir || '', activeProfile.id, [...members, ...added]);
      showToast(t('modList.orphans.added', { count: added.length, name: activeProfile.name }));
      onProfilesChanged?.();
      onRefreshMods();
    } catch {
      // Already shown by TauriService.
    }
  };
  /**
   * Whether a mod belongs in each filter. The answers come from what the game and the health
   * check already told us, so a filter never claims more than the Studio knows.
   */
  const matchesFilter = (m: ModInfo, id: ModFilterId): boolean => {
    const catalog = catalogById?.get(m.mod_id);
    switch (id) {
      case 'all':
        return true;
      case 'enabled':
        return m.enabled;
      case 'favourites':
        return keep.isFavorite(starTarget(m));
      case 'disabled':
        return !m.enabled;
      case 'problems':
        return Boolean(
          m.not_installed ||
            missingActiveDependenciesMap[m.mod_id] ||
            missingUninstalledDependenciesMap[m.mod_id] ||
            loadOrderViolationsMap[m.mod_id] ||
            activeConflictsMap[m.mod_id]
        );
      case 'maps':
        return Boolean(m.is_map_mod);
      case 'libraries':
        return Boolean(m.is_library);
      case 'unloadable':
        return (
          m.loadable_on_installed_build === false ||
          (catalog ? catalog.loadability.status !== 'loadable' : false)
        );
      case 'updated':
        return Boolean(
          catalog?.workshop_state?.updated_since_last_play || catalog?.workshop_state?.update_pending
        );
    }
  };

  /** How many mods each filter would show, so an empty filter is visibly empty before you click. */
  const filterCounts = useMemo(() => {
    const counts = {} as Record<ModFilterId, number>;
    for (const id of MOD_FILTERS) counts[id] = 0;
    for (const m of scopeMods) {
      for (const id of MOD_FILTERS) if (matchesFilter(m, id)) counts[id] += 1;
    }
    return counts;
  }, [
    scopeMods,
    catalogById,
    missingActiveDependenciesMap,
    missingUninstalledDependenciesMap,
    loadOrderViolationsMap,
    activeConflictsMap,
    keep,
  ]);

  /**
   * The tags each row shows (what the last session said, its loading time, the health check's
   * chips), so the list can be narrowed to one of them. A tag is the same word as the chip.
   */
  const [tagFilter, setTagFilter] = useState<string>('all');
  // The player's notes and groups (kept by the app; the game's Link shows them).
  const [meta, setMeta] = useState<ModMeta>({ notes: {}, groups: [] });
  /** Whether the notes and groups have been read once: until then "Groups: mine" says so instead of putting every mod in no group. */
  const [metaReady, setMetaReady] = useState(false);
  const [groupFilter, setGroupFilter] = useState<string>('all');
  // Grouped like the game's Mods screen: none, author, category, the player's own groups.
  const [groupBy, setGroupByState] = useState<'none' | 'author' | 'category' | 'mine'>(() => {
    try {
      const v = localStorage.getItem('pzms_group_by');
      return v === 'author' || v === 'category' || v === 'mine' ? v : 'none';
    } catch {
      return 'none';
    }
  });
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  useEffect(() => {
    try {
      setCollapsed(new Set(JSON.parse(localStorage.getItem(`pzms_group_collapsed_${groupBy}`) ?? '[]') as string[]));
    } catch {
      setCollapsed(new Set());
    }
  }, [groupBy]);
  const setGroupBy = (v: 'none' | 'author' | 'category' | 'mine') => {
    setGroupByState(v);
    try { localStorage.setItem('pzms_group_by', v); } catch { /* per-viewer convenience */ }
  };
  const [groupNoteOf, setGroupNoteOf] = useState<{ name: string; note: string } | null>(null);
  const [metaOf, setMetaOf] = useState<{ mods: ModInfo[]; tab: 'note' | 'groups' } | null>(null);
  useEffect(() => {
    if (!paths.user_zomboid_dir) return;
    // Groups are each profile's own: another profile, its groups.
    // A read that fails (the file being written at start, say) tries again; the notes on screen stay.
    let live = true;
    const load = (tries: number) =>
      void TauriService.modMeta(paths)
        .then((m) => {
          if (!live) return;
          setMeta(m);
          setMetaReady(true);
        })
        .catch((e) => {
          if (!live) return;
          if (tries > 0) window.setTimeout(() => load(tries - 1), 1500);
          // Never silent: the list would show no groups with no word why.
          else reportBackendError('Reading the notes and groups', e);
        });
    load(5);
    setGroupFilter('all');
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paths.user_zomboid_dir, activeProfileId, changeRev]);
  // A group renamed, deleted or of another profile is no longer selected.
  useEffect(() => setSelectedGroup((g) => groupStillThere(g, meta.groups)), [meta]);
  /** Each group's colour, for its tag on the rows. */
  const groupColors = useMemo(() => Object.fromEntries(meta.groups.filter((g) => g.color).map((g) => [g.name, g.color as string])), [meta]);
  /** A change to the notes and groups from the group panel: the new ones on screen, a toast; false when refused. */
  const changeMeta = async (change: () => Promise<ModMeta>, done?: string): Promise<boolean> => {
    try {
      setMeta(await change());
      if (done) showToast(done);
      return true;
    } catch (err) {
      showToast(explainError(err), 6000);
      return false;
    }
  };
  const rowKeep = useRowKeep({
    paths,
    profiles,
    activeProfileId: activeProfile?.id ?? null,
    meta,
    changeMeta,
    showToast,
    onProfilesChanged: () => {
      onProfilesChanged?.();
      onRefreshMods();
    },
    onManageGroups: (list) => setMetaOf({ mods: list, tab: 'groups' }),
  });
  const groupsByMod = useMemo(() => {
    const out = new Map<string, string[]>();
    for (const g of meta.groups) for (const id of g.mods) out.set(id, [...(out.get(id) ?? []), g.name]);
    return out;
  }, [meta]);
  /**
   * Mods and groups the player hid from the list: they stay on and work, only their rows are out
   * of sight until "Hidden (n)" shows them again (dimmed) for a quick change.
   */
  const hiddenIds = useMemo(() => hiddenModIds(meta), [meta]);
  const [showHidden, setShowHidden] = useState(false);
  /** How many of the list's mods are hidden: the toolbar's "Hidden (n)" (they still count everywhere else). */
  const hiddenInScope = useMemo(() => scopeMods.filter((m) => hiddenIds.has(m.mod_id)).length, [scopeMods, hiddenIds]);
  const setModsHidden = (list: ModInfo[], hidden: boolean) => {
    void TauriService.setModsHidden(paths, list.map((m) => m.mod_id), hidden).then((m) => {
      setMeta(m);
      showToast(hidden ? t('modList.hide.hidden', { count: list.length }) : t('modList.hide.shown', { count: list.length }));
    }).catch((err) => showToast(String(err), 6000));
  };
  const setGroupHidden = (name: string, hidden: boolean) => {
    void TauriService.setModGroupHidden(paths, name, hidden).then((m) => {
      setMeta(m);
      showToast(hidden ? t('modList.hide.groupHidden', { name }) : t('modList.hide.groupShown', { name }));
    }).catch((err) => showToast(String(err), 6000));
  };
  /** The Studio's note on a mod: on its own mods, in the player's language. */
  const studioNoteOf = (id: string): string | undefined => {
    const key = studioNoteKey(id);
    return key ? t(key) : meta.studio_notes?.[id];
  };
  /** "Hide from the list" / "Show in the list" for one mod (a mod hidden with its group shows with the group). */
  const hideItem = (mod: ModInfo): MenuItem => {
    const own = (meta.hidden_mods ?? []).includes(mod.mod_id);
    const byGroups = hiddenWithGroups(meta, mod.mod_id);
    if (!own && byGroups.length > 0) {
      return { label: t('modList.hide.show'), icon: Eye, separatorBefore: true, disabled: true, disabledReason: t('modList.hide.withGroup', { name: byGroups.join(', ') }), onSelect: () => undefined };
    }
    return own
      ? { label: t('modList.hide.show'), icon: Eye, separatorBefore: true, title: t('modList.hide.showTitle'), onSelect: () => setModsHidden([mod], false) }
      : { label: t('modList.hide.hide'), icon: EyeOff, separatorBefore: true, title: t('modList.hide.hideTitle'), onSelect: () => setModsHidden([mod], true) };
  };
  /** Turns every mod of a group on (with what they require) or off. */
  const setGroupOn = (name: string, on: boolean) => {
    const group = meta.groups.find((g) => g.name === name);
    if (!group) return;
    const ids = new Set(group.mods);
    const next = on ? enableWithRequirements(mods, group.mods) : mods.map((m) => (ids.has(m.mod_id) && m.mod_id !== STUDIO_LINK_MOD_ID ? { ...m, enabled: false } : m));
    triggerReorder(next);
    showToast(on ? t('modList.groups.turnedOn', { name }) : t('modList.groups.turnedOff', { name }));
  };
  const modTags = useMemo(
    () => modTagsOf(mods, errorStats, loadTimes, catalogById, issuesByMod, gameShares),
    [mods, errorStats, loadTimes, catalogById, issuesByMod, gameShares],
  );
  /** The origins and groups the list's mods have, with how many (as the game's pickers count). */
  const sourceCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of scopeMods) {
      if (m.not_installed) continue;
      const kind = sourceOf(m.mod_id, catalogById?.get(m.mod_id)).kind;
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }
    return counts;
  }, [scopeMods, catalogById]);
  const groupCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of scopeMods) for (const g of groupsByMod.get(m.mod_id) ?? []) counts.set(g, (counts.get(g) ?? 0) + 1);
    return counts;
  }, [scopeMods, groupsByMod]);
  const tagOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of scopeMods) for (const tag of modTags.get(m.mod_id) ?? []) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    return [...counts.entries()].map(([id, count]) => ({ id, count, label: tagLabel(id, simple ? 'simple' : 'advanced') })).sort((a, b) => a.label.localeCompare(b.label));
  }, [modTags, scopeMods, t, simple]);

  const [savedSortBy, setSortByState] = useState<SortBy>(() => {
    try {
      const saved = localStorage.getItem('pzms_sort_by') as SortBy | null;
      return saved && SORTS.includes(saved) ? saved : 'order';
    } catch {
      return 'order';
    }
  });
  // Simple always shows the load order: "top loads first" is what its list says.
  const sortBy: SortBy = simple ? 'order' : savedSortBy;
  const setSortBy = (v: SortBy) => {
    setSortByState(v);
    try { localStorage.setItem('pzms_sort_by', v); } catch { /* per-viewer convenience */ }
  };
  const filteredMods = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    // "Show them" lists the mods no profile has straight from the installed ones: it does not
    // switch the "profile's mods / every installed mod" button, which stays as the player left it.
    const shown = (onlyOrphans ? orphanMods : scopeMods).filter((m) => {
      if (!showHidden && hiddenIds.has(m.mod_id)) return false;
      if (sourceFilter !== 'all' && (m.not_installed || sourceOf(m.mod_id, catalogById?.get(m.mod_id)).kind !== sourceFilter)) return false;
      if (!matchesFilter(m, stateFilter)) return false;
      if (tagFilter !== 'all' && !(modTags.get(m.mod_id) ?? []).includes(tagFilter)) return false;
      if (groupFilter !== 'all' && !(groupsByMod.get(m.mod_id) ?? []).includes(groupFilter)) return false;
      if (!query) return true;
      return (
        m.name.toLowerCase().includes(query) ||
        m.mod_id.toLowerCase().includes(query) ||
        (m.workshop_id && m.workshop_id.toLowerCase().includes(query)) ||
        (meta.notes[m.mod_id] ?? '').toLowerCase().includes(query)
      );
    });
    const byName = (x: ModInfo, y: ModInfo) => x.name.localeCompare(y.name, undefined, { sensitivity: 'base' });
    if (sortBy === 'name') return [...shown].sort(byName);
    if (sortBy === 'newest' || sortBy === 'oldest') {
      // Mods with no date (not installed) go last either way.
      const sign = sortBy === 'newest' ? -1 : 1;
      return [...shown].sort((x, y) => {
        const a = x.installed_at ?? null;
        const b = y.installed_at ?? null;
        if (a === null || b === null) return a === b ? byName(x, y) : a === null ? 1 : -1;
        return a === b ? byName(x, y) : sign * (a - b);
      });
    }
    return shown;
  }, [
    sortBy,
    showHidden,
    hiddenIds,
    groupFilter,
    groupsByMod,
    meta,
    onlyOrphans,
    orphanMods,
    scopeMods,
    searchQuery,
    sourceFilter,
    stateFilter,
    tagFilter,
    modTags,
    catalogById,
    activeProfile,
    showEveryMod,
    inActiveProfile,
    filterCounts,
  ]);

  /**
   * Dragging a mod to where it should load. The position is read from the full list, not the
   * filtered one, so a mod dropped between two visible rows lands between those two mods even
   * when the rows in between are hidden.
   */
  const [dragModId, setDragModId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ modId: string; after: boolean } | null>(null);

  const handleDropOnMod = (targetModId: string, after: boolean) => {
    const dragged = dragModId;
    setDragModId(null);
    setDropTarget(null);
    if (!dragged || dragged === targetModId) return;

    const from = mods.findIndex((m) => m.mod_id === dragged);
    if (from === -1) return;
    const next = [...mods];
    const [moved] = next.splice(from, 1);
    const at = next.findIndex((m) => m.mod_id === targetModId);
    if (at === -1) return;
    next.splice(after ? at + 1 : at, 0, moved);
    triggerReorder(next);
    requestAnimationFrame(() => {
      const row = findGoTo(`mod:${dragged}`);
      if (row) flashTarget(row, 1200);
    });
  };

  const moveUp = (index: number) => {
    if (index <= 0) return;
    const newOrder = [...mods];
    const temp = newOrder[index];
    newOrder[index] = newOrder[index - 1];
    newOrder[index - 1] = temp;
    triggerReorder(newOrder);
  };

  const moveDown = (index: number) => {
    if (index >= mods.length - 1) return;
    const newOrder = [...mods];
    const temp = newOrder[index];
    newOrder[index] = newOrder[index + 1];
    newOrder[index + 1] = temp;
    triggerReorder(newOrder);
  };

  const moveToTop = (index: number) => {
    if (index <= 0) return;
    const newOrder = [...mods];
    const item = newOrder.splice(index, 1)[0];
    newOrder.unshift(item);
    triggerReorder(newOrder);
  };

  const moveToBottom = (index: number) => {
    if (index >= mods.length - 1) return;
    const newOrder = [...mods];
    const item = newOrder.splice(index, 1)[0];
    newOrder.push(item);
    triggerReorder(newOrder);
  };

  /** What right-clicking a mod offers: the things people reach for most. */
  /**
   * Puts a mod in the active profile or takes it out (taken out, it is switched off too). The
   * game's Mods screen shows the same set the next time it opens.
   */
  const setInProfile = async (mod: ModInfo, inside: boolean) => {
    if (!activeProfile) return;
    const current = await freshProfile(paths.user_zomboid_dir || '', activeProfile);
    const members = profileMembers(current).filter((id) => id !== mod.mod_id);
    if (inside) members.push(mod.mod_id);
    try {
      await TauriService.setProfileMembers(paths.user_zomboid_dir || '', activeProfile.id, members);
      showToast(inside
        ? t('modList.menu.addedToProfile', { mod: mod.name, name: activeProfile.name })
        : t('modList.menu.removedFromProfile', { mod: mod.name, name: activeProfile.name }));
      onProfilesChanged?.();
      onRefreshMods();
    } catch {
      // Already shown by TauriService.
    }
  };

  /**
   * A mod's row menu. On the ring it fits in two: the first holds the fixed directions (N its
   * page, S on/off, E its folder, W "Order…", NE its window, NW Help (every menu's), SE
   * unsubscribe, SW More; diagnosis first in the free directions); "Order…", "Groups…", "Lists…" and "Profiles…" open rings of their own, so More holds the rest
   * on one ring. In the list menu the groups' items stand in their place.
   */
  const modRowMenu = (mod: ModInfo, index: number): MenuItem[] => {
    // The Studio's own mods are only switched on and off (the Link stays on), hidden, or looked at.
    const studio = isStudioMod(mod.mod_id);
    const linkStaysOn = mod.mod_id === STUDIO_LINK_MOD_ID && !!activeProfile && mod.enabled;
    return [
    {
      label: mod.enabled ? t('modList.menu.switchOff') : t('modList.menu.switchOn'),
      icon: mod.enabled ? EyeOff : Check,
      tone: 'good',
      slot: 'S',
      onSelect: () => triggerToggleMod(mod.mod_id),
      ...(linkStaysOn ? { disabled: true, disabledReason: t('modList.menu.linkAlwaysOn') } : {}),
    },
    { label: t('windows.openInWindow'), icon: AppWindow, slot: 'NE', onSelect: () => openModWindow(mod.mod_id, mod.name) },
    // A mod that is not installed has no Workshop item to open: look for it by name instead.
    !mod.workshop_id && mod.not_installed
      ? {
          label: t('modList.menu.searchBrowser'),
          icon: Search,
          slot: 'N',
          separatorBefore: true,
          onSelect: () => onSearchInBrowser?.(mod.name || mod.mod_id),
          disabled: !onSearchInBrowser,
          disabledReason: t('modList.menu.notWorkshop'),
        }
      : {
          label: t('modList.menu.openBrowser'),
          icon: BookOpen,
          slot: 'N',
          separatorBefore: true,
          onSelect: () => mod.workshop_id && onOpenInBrowser?.(mod.workshop_id),
          disabled: !mod.workshop_id || !onOpenInBrowser,
          disabledReason: t('modList.menu.notWorkshop'),
        },
    // Its diagnosis takes the first free direction (NW is every menu's Help); E stays "go to" (the folder).
    { label: t('modDiagnosis.menu'), icon: Stethoscope, title: t('modDiagnosis.menuTitle'), onSelect: () => openModDiagnosis({ kind: 'mod', id: mod.mod_id }, mod.name || mod.mod_id) },
    {
      label: t('modList.menu.openFolder'),
      icon: FolderOpen,
      slot: 'E',
      onSelect: () => TauriService.openModFolder(paths, catalogById?.get(mod.mod_id)?.root_dir ?? ''),
      disabled: !catalogById?.get(mod.mod_id)?.root_dir,
      disabledReason: t('modList.menu.noFolder'),
    },
    ...(studio ? [] : [(() => {
      const fav = keep.isFavorite(starTarget(mod));
      return {
        label: fav ? t('dialogs.keep.unfavorite') : t('dialogs.keep.favorite'),
        icon: fav ? StarOff : Star,
        tone: 'fav',
        separatorBefore: true,
        title: fav ? t('dialogs.keep.unfavoriteTitle') : t('dialogs.keep.favoriteTitle'),
        onSelect: () => void keep.toggleFavorite(starTarget(mod)),
      } as MenuItem;
    })()]),
    // Organise (W): its place in the list, and in Complete the load-order rules. Its own ring: up is the top, down the bottom.
    ...menuGroup({ label: t('modList.menu.order'), icon: ArrowUpDown, slot: 'W', separatorBefore: true }, [
      { label: t('modList.menu.toTop'), icon: ChevronsUp, slot: 'N', onSelect: () => moveToTop(index), disabled: index === 0,
        disabledReason: t('modList.menu.alreadyFirst') },
      { label: t('modList.menu.toBottom'), icon: ChevronsDown, slot: 'S', onSelect: () => moveToBottom(index),
        disabled: index === mods.length - 1, disabledReason: t('modList.menu.alreadyLast') },
      ...(simple ? [] : [{ label: t('modList.menu.rules'), icon: ListOrdered, slot: 'E', onSelect: () => setRulesOf(mod) } as MenuItem]),
    ]),
    ...(studio ? [] : menuGroup({ label: t('modList.menu.groups'), icon: Tags, separatorBefore: true }, rowKeep.groupItems([mod]))),
    ...(studio ? [] : menuGroup({ label: t('modList.rowMenu.lists'), icon: ListPlus, separatorBefore: true }, rowKeep.listItems([mod], false))),
    ...(studio ? [] : menuGroup({ label: t('modList.rowMenu.profiles'), icon: Users, separatorBefore: true }, [
      ...(activeProfile
        ? [{
            label: inActiveProfile.has(mod.mod_id)
              ? t('modList.menu.removeFromProfile', { name: activeProfile.name })
              : t('modList.menu.addToProfile', { name: activeProfile.name }),
            icon: inActiveProfile.has(mod.mod_id) ? FolderX : Check,
            onSelect: () => void setInProfile(mod, !inActiveProfile.has(mod.mod_id)),
            disabled: mod.mod_id === STUDIO_LINK_MOD_ID,
            disabledReason: t('modList.menu.linkAlwaysOn'),
          } as MenuItem]
        : []),
      ...rowKeep.profileItems([mod]),
    ])),
    hideItem(mod),
    ...(studio ? [] : [{
      label: meta.notes[mod.mod_id] ? t('modList.menu.editNote') : t('modList.menu.addNote'),
      icon: StickyNote,
      onSelect: () => setMetaOf({ mods: [mod], tab: 'note' }),
    } as MenuItem]),
    ...(simple || studio ? [] : ([
    {
      label: t('modList.menu.keepVersion'),
      icon: Archive,
      separatorBefore: true,
      onSelect: () => {
        void TauriService.keepModVersion(paths, mod.mod_id).then((kept) =>
          showToast(t('modList.menu.kept', { name: kept.mod_name, when: kept.kept_at }))
        );
      },
      disabled: !catalogById?.get(mod.mod_id)?.root_dir,
      disabledReason: t('modList.menu.noFolder'),
    },
    ] as MenuItem[])),
    // Going back after an update is for everyone: Simple has it too (the Studio updates its own).
    ...(studio ? [] : [{
      label: t('modList.menu.keptVersions'),
      icon: Archive,
      separatorBefore: simple,
      onSelect: () => setKeptVersionsOf(mod),
    } as MenuItem]),
    pinMenuItem({ kind: 'mod', id: mod.mod_id, name: mod.name || mod.mod_id }),
    {
      label: t('modList.menu.copyId'),
      icon: Copy,
      separatorBefore: true,
      onSelect: () => navigator.clipboard.writeText(mod.mod_id),
    },
    ...unsubscribeItem(mod),
    ];
  };

  /**
   * "Unsubscribe" for one mod: the Workshop item it came from, with the other mods that item
   * holds named (they go with it). Not for the Studio's own mods (Link, Agent, Profiler, Bridge,
   * packages): the Studio installs, updates and removes them itself.
   */
  const unsubscribeItem = (mod: ModInfo): MenuItem[] => {
    if (isStudioMod(mod.mod_id)) return [];
    const item = mod.workshop_id && mod.workshop_id !== '9999999999' && mod.workshop_id !== '0' ? mod.workshop_id : null;
    const siblings = item ? mods.filter((m) => m.workshop_id === item && m.mod_id !== mod.mod_id) : [];
    // A folder in Zomboid/mods with no Workshop item behind it: nothing to unsubscribe from, so
    // the way out is taking the folder away (to the backups folder).
    if (!item && !mod.not_installed) {
      return [
        {
          label: t('modList.menu.removeLocal'),
          icon: Trash2,
          slot: 'SE',
          danger: true,
          separatorBefore: true,
          disabled: mod.enabled,
          disabledReason: t('modList.menu.removeLocalOn'),
          title: t('modList.menu.removeLocalTitle'),
          onSelect: () => void removeLocal(mod),
        },
      ];
    }
    return [
      {
        label: t('modList.menu.unsubscribe'),
        icon: Trash2,
        slot: 'SE',
        danger: true,
        separatorBefore: true,
        disabled: !item,
        disabledReason: t('modList.menu.notWorkshop'),
        title: siblings.length > 0
          ? t('modList.menu.unsubscribeWithTitle', { count: siblings.length, mods: siblings.map((m) => m.name).join(', ') })
          : t('modList.menu.unsubscribeTitle'),
        onSelect: () => item && void unsubscribe(mods.filter((m) => m.workshop_id === item), [item]),
      },
    ];
  };

  /** Its place among the mods that are on (1-based), the Studio's own included (they are rows too). */
  const activeRanks = useMemo(() => {
    const out = new Map<string, number>();
    let n = 0;
    for (const m of mods) if (m.enabled) out.set(m.mod_id, ++n);
    return out;
  }, [mods]);

  /** "Pos #": the mod goes to that place among the mods that are on (the game's number). */
  const handleAssignPosition = (modId: string, targetPos: number) => {
    const currentIndex = mods.findIndex((m) => m.mod_id === modId);
    if (currentIndex === -1) return;
    if (activeRanks.get(modId) === targetPos) {
      setAssigningModId(null);
      return;
    }

    const newOrder = [...mods];
    const [movedMod] = newOrder.splice(currentIndex, 1);
    const onIndexes = newOrder.map((m, i) => (m.enabled ? i : -1)).filter((i) => i >= 0);
    const n = Math.max(1, targetPos);
    // Before the mod that is n-th on now, or after the last one that is on.
    const targetIndex = n <= onIndexes.length ? onIndexes[n - 1] : (onIndexes.length > 0 ? onIndexes[onIndexes.length - 1] + 1 : 0);
    newOrder.splice(targetIndex, 0, movedMod);

    triggerReorder(newOrder);
    setAssigningModId(null);
    setTargetPosInput('');
  };

  const handleToggleSingleMod = (modId: string) => {
    if (openedPackageFolder && modId === openedPackageFolder) {
      return;
    }

    const targetMod = mods.find((m) => m.mod_id === modId);
    if (!targetMod) return;

    const targetWillBeEnabled = !targetMod.enabled;

    if (targetWillBeEnabled && targetMod.workshop_id) {
      const updated = mods.map((m) => {
        if (m.mod_id === modId) {
          return { ...m, enabled: true };
        }

        // Variants in the same Workshop item that declare each other incompatible (exact ids,
        // backslashes removed, like the game) cannot run together: switch the other one off.
        if (m.enabled && m.workshop_id === targetMod.workshop_id && m.mod_id !== modId) {
          const clean = (ids?: string[]) => (ids ?? []).map((i) => i.replace(/\\/g, '').trim());
          if (clean(targetMod.incompatible).includes(m.mod_id) || clean(m.incompatible).includes(targetMod.mod_id)) {
            return { ...m, enabled: false };
          }
        }
        return m;
      });
      triggerReorder(updated);
    } else {
      triggerToggleMod(modId);
    }
  };

  /**
   * Several mods at once: Ctrl+click adds or takes one, Shift+click takes the rows from the last
   * one clicked; right-click on them acts on all. Esc lets them go.
   */
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const anchor = useRef<string | null>(null);
  const pickRow = (e: React.MouseEvent, id: string) => {
    if (e.ctrlKey || e.metaKey) {
      setPicked((prev) => {
        const next = new Set(prev.size > 0 ? prev : selectedModId ? [selectedModId] : []);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      anchor.current = id;
    } else if (e.shiftKey && anchor.current) {
      const ids = filteredMods.map((m) => m.mod_id);
      const a = ids.indexOf(anchor.current);
      const b = ids.indexOf(id);
      if (a >= 0 && b >= 0) setPicked(new Set(ids.slice(Math.min(a, b), Math.max(a, b) + 1)));
    } else {
      setPicked(new Set());
      anchor.current = id;
    }
    setSelectedModId(id);
  };
  useEffect(() => setPicked(new Set()), [activeProfileId]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || e.target.isContentEditable);
      if (typing) return;
      if (e.key === 'Escape') setPicked(new Set());
      if (e.key === 'Escape') setSelectedGroup(null);
      if (isToggleKey(e, focusKind(e.target as Element | null)) && selectedModId && !e.defaultPrevented) {
        e.preventDefault();
        handleToggleSingleMod(selectedModId);
        return;
      }
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
      } else if (ctrl && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /** Right-click on several picked mods: what can be done to all of them. */
  const pickedMenu = (list: ModInfo[]): MenuItem[] => {
    const ids = new Set(list.map((m) => m.mod_id));
    const off = list.filter((m) => !m.enabled);
    const on = list.filter((m) => m.enabled && !(activeProfile && m.mod_id === STUDIO_LINK_MOD_ID));
    // The Studio's own mods are never unsubscribed from here.
    const items = [...new Set(list.filter((m) => !isStudioMod(m.mod_id)).map((m) => m.workshop_id).filter((w): w is string => !!w && w !== '9999999999' && w !== '0'))];
    const out: MenuItem[] = [
      {
        label: t('modList.picked.switchOn', { count: off.length }),
        icon: Check,
        slot: 'N',
        disabled: off.length === 0,
        disabledReason: t('modList.picked.allOn'),
        onSelect: () => triggerReorder(enableWithRequirements(mods, off.map((m) => m.mod_id))),
      },
      {
        label: t('modList.picked.switchOff', { count: on.length }),
        icon: EyeOff,
        slot: 'S',
        disabled: on.length === 0,
        disabledReason: t('modList.picked.allOff'),
        onSelect: () => triggerReorder(mods.map((m) => (ids.has(m.mod_id) && !(activeProfile && m.mod_id === STUDIO_LINK_MOD_ID) ? { ...m, enabled: false } : m))),
      },
    ];
    const toHide = list.filter((m) => !hiddenIds.has(m.mod_id));
    const toShow = list.filter((m) => (meta.hidden_mods ?? []).includes(m.mod_id));
    if (toHide.length > 0) out.push({ label: t('modList.hide.hideMany', { count: toHide.length }), icon: EyeOff, separatorBefore: true, onSelect: () => setModsHidden(toHide, true) });
    if (toShow.length > 0) out.push({ label: t('modList.hide.showMany', { count: toShow.length }), icon: Eye, separatorBefore: toHide.length === 0, onSelect: () => setModsHidden(toShow, false) });
    const profileHere: MenuItem[] = [];
    if (activeProfile) {
      const outside = list.filter((m) => !inActiveProfile.has(m.mod_id) && m.mod_id !== STUDIO_LINK_MOD_ID);
      const inside = list.filter((m) => inActiveProfile.has(m.mod_id) && m.mod_id !== STUDIO_LINK_MOD_ID);
      if (outside.length > 0) {
        profileHere.push({
          label: t('modList.picked.addToProfile', { count: outside.length, name: activeProfile.name }),
          icon: PackagePlus,
          onSelect: () => void putInProfile(outside),
        });
      }
      if (inside.length > 0) {
        profileHere.push({
          label: t('modList.picked.removeFromProfile', { count: inside.length, name: activeProfile.name }),
          icon: UserMinus,
          onSelect: () => void takeOutOfProfile(inside),
        });
      }
    }
    out.push(
      ...menuGroup({ label: t('modList.menu.groups'), icon: Tags, slot: 'W', separatorBefore: true }, rowKeep.groupItems(list)),
      ...menuGroup({ label: t('modList.rowMenu.lists'), icon: ListPlus, separatorBefore: true }, rowKeep.listItems(list, true)),
      ...menuGroup({ label: t('modList.rowMenu.profiles'), icon: Users, separatorBefore: true }, [...profileHere, ...rowKeep.profileItems(list)]),
    );
    out.push({
      label: t('modList.picked.unsubscribe', { count: items.length }),
      icon: Trash2,
      slot: 'SE',
      danger: true,
      separatorBefore: true,
      disabled: items.length === 0,
      disabledReason: t('modList.picked.noneFromWorkshop'),
      onSelect: () => void unsubscribe(list, items),
    });
    out.push({ label: t('modList.picked.clear'), icon: X, separatorBefore: true, onSelect: () => setPicked(new Set()) });
    return out;
  };
  /** Adds the picked mods to the active profile, switched off, at the end of its order. */
  const putInProfile = async (list: ModInfo[]) => {
    if (!activeProfile) return;
    const current = await freshProfile(paths.user_zomboid_dir || '', activeProfile);
    const members = profileMembers(current);
    const added = list.map((m) => m.mod_id).filter((id) => !members.includes(id));
    try {
      await TauriService.setProfileMembers(paths.user_zomboid_dir || '', activeProfile.id, [...members, ...added]);
      showToast(t('modList.orphans.added', { count: added.length, name: activeProfile.name }));
      setPicked(new Set());
      onProfilesChanged?.();
      onRefreshMods();
    } catch {
      // Already shown by TauriService.
    }
  };
  const takeOutOfProfile = async (list: ModInfo[]) => {
    if (!activeProfile) return;
    const leaving = new Set(list.map((m) => m.mod_id).filter((id) => id !== STUDIO_LINK_MOD_ID));
    const current = await freshProfile(paths.user_zomboid_dir || '', activeProfile);
    try {
      await TauriService.setProfileMembers(paths.user_zomboid_dir || '', activeProfile.id, profileMembers(current).filter((id) => !leaving.has(id)));
      showToast(t('modList.picked.removed', { count: leaving.size, name: activeProfile.name }));
      setPicked(new Set());
      onProfilesChanged?.();
      onRefreshMods();
    } catch {
      // Already shown by TauriService.
    }
  };
  /** Takes a hand-put mod out of Zomboid/mods (its folder goes to the backups folder). */
  const removeLocal = async (mod: ModInfo) => {
    const needers = dependentsOf(mods, [mod.mod_id]);
    const needed = needers.length === 0 ? '' : t('modList.picked.unsubscribeNeededBy', {
      mods: needers.slice(0, 15).map((d) => `- ${d.name}${d.enabled ? t('modList.picked.unsubscribeNeederOn') : ''} (${d.because})`).join('\n'),
    });
    if (!(await ask({ body: t('modList.menu.removeLocalConfirm', { mod: mod.name }) + needed, danger: true }))) return;
    try {
      const to = await TauriService.removeLocalMod(paths, mod.mod_id);
      showToast(t('modList.menu.removedLocal', { mod: mod.name, to }), 8000);
      onRefreshMods();
    } catch (err) {
      showToast(t('modList.menu.removeLocalFailed', { reason: String(err) }), 8000);
    }
  };
  /** Unsubscribes from the Workshop items of these mods (a Workshop item can hold several). */
  const unsubscribe = async (list: ModInfo[], items: string[]) => {
    const names = list.filter((m) => m.workshop_id && items.includes(m.workshop_id)).map((m) => `- ${m.name}`);
    const shown = names.slice(0, 15).join('\n') + (names.length > 15 ? `\n${t('modList.picked.andMore', { count: names.length - 15 })}` : '');
    // What else breaks: the installed mods whose `require=` names one of the mods going.
    const needers = dependentsOf(mods, list.filter((m) => m.workshop_id && items.includes(m.workshop_id)).map((m) => m.mod_id));
    const on = needers.filter((d) => d.enabled).length;
    const needed = needers.length === 0 ? '' : t('modList.picked.unsubscribeNeededBy', {
      mods: needers.slice(0, 15).map((d) => `- ${d.name}${d.enabled ? t('modList.picked.unsubscribeNeederOn') : ''} (${d.because})`).join('\n')
        + (needers.length > 15 ? `\n${t('modList.picked.andMore', { count: needers.length - 15 })}` : ''),
    }) + (on > 0 ? t('modList.picked.unsubscribeNeededByOn', { count: on }) : '');
    if (!(await ask({ body: t('modList.picked.unsubscribeConfirm', { count: items.length, mods: shown }) + needed, danger: true }))) return;
    try {
      const outcome = await TauriService.workshopSubscribe(paths, items, false);
      showToast(
        outcome.failed.length > 0
          ? t('modList.picked.unsubscribedPartly', { done: outcome.done.length, count: items.length, reason: outcome.failed[0][1] })
          : t('modList.picked.unsubscribed', { count: outcome.done.length }),
        6000
      );
      setPicked(new Set());
      onRefreshMods();
    } catch (err) {
      showToast(t('modList.picked.unsubscribeFailed', { reason: String(err) }), 6000);
    }
  };

  const handleEnableAllWithoutDiscrimination = async (enable: boolean) => {
    // Only the rows on screen: with a profile, a filter or a search, "every mod" is what is shown,
    // not the whole library (switched on, a mod joins the profile for good).
    const shown = new Set(filteredMods.map((m) => m.mod_id));
    const changing = mods.filter((m) => shown.has(m.mod_id) && m.enabled !== enable).length;
    if (changing === 0) return;
    if (!(await ask(t(enable ? 'modList.enableAllConfirm' : 'modList.disableAllConfirm', { count: changing })))) return;
    const updated = mods.map((m) => {
      if (!shown.has(m.mod_id)) return m;
      if (!enable) {
        // With a profile active the Studio Link mod stays on: it is how the game shows the profile.
        return activeProfile && m.mod_id === STUDIO_LINK_MOD_ID ? m : { ...m, enabled: false };
      }
      // Packages keep their own rules (a draft never goes on, and only one goes on at a time); the
      // Agent, the Profiler and the Bridge are turned on one by one, on purpose.
      if (keptOutOfSwitchAllOn(m.mod_id)) return m;
      return { ...m, enabled: true };
    });
    triggerReorder(updated);
  };

  // Game-exact sort in Rust: moves only what require / loadModAfter / loadModBefore force and keeps
  // the user's order everywhere else (Studio packages last). The previous order can be restored.
  const [orderBeforeSort, setOrderBeforeSort] = useState<ModInfo[] | null>(null);
  const [lastSortMoved, setLastSortMoved] = useState<number>(0);
  const [lastSortReasons, setLastSortReasons] = useState<NonNullable<SortResult['reasons']>>([]);
  const handleAutoSortDependencies = async () => {
    let result;
    setSorting(true);
    try {
      result = await TauriService.sortLoadOrder(paths, mods.map((m) => m.mod_id));
    } catch {
      return; // already shown by TauriService
    } finally {
      setSorting(false);
    }
    const byId = new Map(mods.map((m) => [m.mod_id, m]));
    const sorted = result.order.map((id) => byId.get(id)).filter((m): m is ModInfo => !!m);
    if (sorted.length !== mods.length) return; // list changed meanwhile; do nothing
    // Simple speaks of the mods that are on: a switched-off mod moving to make room changes
    // nothing in the game, and a beginner with 20 mods on should not read of 200 moved.
    const on = new Set(mods.filter((m) => m.enabled).map((m) => m.mod_id));
    const onOrder = (ids: string[]) => ids.filter((id) => on.has(id)).join(' ');
    const onMoved = onOrder(mods.map((m) => m.mod_id)) === onOrder(result.order) ? 0 : result.moved.filter((id) => on.has(id)).length;
    setLastSortMoved(simple ? onMoved : result.moved.length);
    setLastSortReasons(simple ? (result.reasons ?? []).filter((r) => on.has(r.mod_id) && on.has(r.other)) : result.reasons ?? []);
    if (result.moved.length > 0) {
      setOrderBeforeSort(mods);
      triggerReorder(sorted);
    }
    const isSilenced = localStorage.getItem('pz_hide_autosort_notice') === 'true';
    if (!isSilenced) {
      setShowAutoSortNotice(true);
    }
  };

  const handleUndoSort = () => {
    if (orderBeforeSort) {
      triggerReorder(orderBeforeSort);
      setOrderBeforeSort(null);
    }
  };

  const findInstalledDependency = (reqRaw: string): ModInfo | undefined => {
    return findInstalledDependencyInMods(reqRaw, mods);
  };

  /**
   * Helper to jump to any mod in the list: clears search query, selects it, highlights row with cyan glow, and scrolls smoothly to it!
   */
  const handleJumpToMod = (targetModId: string) => {
    const targetMod = mods.find((m) => m.mod_id === targetModId || normalizeModId(m.mod_id) === normalizeModId(targetModId));
    const finalId = targetMod ? targetMod.mod_id : targetModId;

    setSearchQuery(''); // Clear search query so target mod is guaranteed visible in DOM
    // A mod outside the profile, or hidden by a filter, would leave the panel on the list's first
    // mod: show everything, filters off, so its row and its panel are the ones that open.
    if (targetMod && !scopeMods.some((m) => m.mod_id === finalId)) setShowEveryMod(true);
    if (targetMod && !filteredMods.some((m) => m.mod_id === finalId)) {
      setStateFilter('all');
      setSourceFilter('all');
      setTagFilter('all');
      setGroupFilter('all');
    }
    setSelectedModId(finalId);
    unfoldFor(finalId);
    void goTo({ target: `mod:${finalId}`, place: 'nav.modList' });
  };

  // A mod another screen sent here (Maps): every filter off so its row is there, then the jump.
  useEffect(() => {
    if (!focusModId || mods.length === 0) return;
    setStateFilter('all');
    handleJumpToMod(focusModId);
    onFocusHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusModId, mods.length]);

  const handleJumpToDependency = (depModIdRaw: string) => {
    const targetMod = findInstalledDependency(depModIdRaw);

    if (!targetMod) {
      // The item that provides it, from the selected mod's Required items; a search otherwise.
      void openRequiredItem(
        selectedMod?.mod_id,
        normalizeModId(depModIdRaw),
        mods,
        (id) => (onOpenInBrowser ? onOpenInBrowser(id) : TauriService.openExternalUrl(`https://steamcommunity.com/sharedfiles/filedetails/?id=${id}`)),
        (text) => (onSearchInBrowser ? onSearchInBrowser(text) : TauriService.openExternalUrl(`https://steamcommunity.com/workshop/browse/?appid=108600&searchtext=${encodeURIComponent(text)}`))
      );
      return;
    }

    handleJumpToMod(targetMod.mod_id);
  };

  // State 1: Invalid paths guard
  if (!paths.is_valid || !paths.mod_list_ini_path) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 bg-slate-950 text-slate-200 font-sans">
        <div className="pz-card max-w-md w-full bg-slate-900/80 border border-amber-500/40 rounded-2xl p-6 text-center space-y-4 shadow-xl">
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/30 flex items-center justify-center mx-auto">
            <FolderX className="w-6 h-6" />
          </div>
          <div>
            <h3 className="pz-section-title text-base font-bold text-slate-100">{t('modList.empty.noPathsTitle')}</h3>
            <p className="pz-quiet text-xs text-slate-400 mt-1 leading-relaxed">{t('modList.empty.noPathsBody')}</p>
          </div>
          <button data-tone="go"
            onClick={onGoToSettings}
            className="pz-btn pz-btn-primary w-full flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-medium text-xs py-2.5 shadow transition cursor-pointer"
          >
            {t('modList.empty.noPathsButton')}
          </button>
        </div>
      </div>
    );
  }

  // State 2: Valid paths, but 0 active mods in ModListData.ini
  if (mods.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 bg-slate-950 text-slate-200 font-sans">
        <div className="pz-card max-w-lg w-full bg-slate-900/80 border border-emerald-500/30 rounded-2xl p-8 text-center space-y-5 shadow-xl font-sans">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center justify-center mx-auto shadow-inner">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <div>
            <h3 className="pz-section-title text-lg font-bold text-slate-100">{t('modList.empty.noModsTitle')}</h3>
            <p className="pz-quiet text-xs text-slate-400 mt-1.5 leading-relaxed" dangerouslySetInnerHTML={{ __html: tHtml('modList.empty.noModsBody') }} />
          </div>

          <div className="pt-2 flex justify-center">
            <button data-tone="neutral"
              onClick={handleRefresh}
              className="pz-btn flex items-center justify-center gap-2 bg-emerald-950 hover:bg-emerald-900 text-emerald-300 text-xs font-medium px-5 py-2.5 border border-emerald-800 transition cursor-pointer shadow"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${isRefreshing ? 'animate-spin' : ''}`} />
              {t('modList.empty.refresh')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const anyFilter = onlyOrphans || stateFilter !== 'all' || sourceFilter !== 'all' || tagFilter !== 'all' || groupFilter !== 'all' || searchQuery !== '';
  const clearFilters = () => {
    setOnlyOrphans(false);
    setStateFilter('all');
    setSourceFilter('all');
    setTagFilter('all');
    setGroupFilter('all');
    setSearchQuery('');
  };
  /** One of the problem counters of the toolbar: click to walk through those mods. */
  const cycleButton = (count: number, index: number, onClick: () => void, label: string, title: string, tone: 'red' | 'amber') =>
    count > 0 && (
      <button data-tone="neutral"
        onClick={onClick}
        className={`pz-btn flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10.5px] font-bold transition cursor-pointer ${
          tone === 'red'
            ? 'text-red-300 bg-red-500/10 hover:bg-red-500/20 border-red-500/40'
            : 'text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/40'
        }`}
        title={title}
      >
        <AlertTriangle className="w-3 h-3 shrink-0" />
        <span>{label}</span>
        <span className="font-mono text-[10px] opacity-80">
          {index + 1}/{count}
        </span>
      </button>
    );
  const selectClass = (active: boolean) =>
    `bg-slate-950 border rounded-md px-2 py-1 text-xs cursor-pointer outline-none focus:border-cyan-500/80 ${
      active ? 'border-cyan-600/70 text-cyan-200' : 'border-slate-800 text-slate-300'
    }`;

  // Which controls stay in sight and which wait under "More filters" (Complete; Simple keeps its few).
  const place = (c: ModListControl): 'main' | 'fold' => (simple || controls.shown.includes(c) ? 'main' : 'fold');
  const inMain = (c: ModListControl) => place(c) === 'main';
  const foldedControls = simple ? [] : folded(controls);
  const tabsIn = (where: 'main' | 'fold'): ModFilterId[] =>
    simple
      ? where === 'main' ? SIMPLE_MOD_FILTERS : []
      : [...(place('stateTabs') === where ? MAIN_TABS : []), ...(place('moreTabs') === where ? MOD_FILTERS.filter((id) => !(MAIN_TABS as readonly string[]).includes(id)) : [])];
  const filterValues = { stateFilter, groupBy, groupFilter, source: sourceFilter, tag: tagFilter, everyMod: showEveryMod && !!activeProfile, search: searchQuery, sort: sortBy };
  const chips = simple ? [] : hiddenFilterChips(controls, filterValues);
  const foldedActive = simple ? 0 : hiddenFilterChips({ ...controls, open: false }, filterValues).length;
  const chipText = (c: FilterChip): string => {
    if (c.control === 'stateTabs' || c.control === 'moreTabs') return t(`modList.filterButtons.${c.value}`);
    if (c.control === 'sort') return t(`modList.sortBy.${c.value}`);
    if (c.control === 'groupBy') return t(`modList.groupBy.${c.value}`);
    if (c.control === 'source') return t(`modList.sources.${c.value}`);
    if (c.control === 'tags') return tagOptions.find((x) => x.id === c.value)?.label ?? c.value;
    return c.value;
  };
  const clearChip = (c: FilterChip) => {
    if (c.control === 'search') setSearchQuery('');
    else if (c.control === 'stateTabs' || c.control === 'moreTabs') setStateFilter('all');
    else if (c.control === 'sort') setSortBy('order');
    else if (c.control === 'groupBy') setGroupBy('none');
    else if (c.control === 'groupFilter') setGroupFilter('all');
    else if (c.control === 'source') setSourceFilter('all');
    else if (c.control === 'tags') setTagFilter('all');
    else if (c.control === 'profileOnly') setShowEveryMod(false);
  };
  const ctl: Record<Exclude<ModListControl, 'stateTabs' | 'moreTabs'>, () => React.ReactNode> & { tabs: (ids: ModFilterId[]) => React.ReactNode } = {
    search: () => (
      <div className="relative flex items-center" data-help="modlist.search">
        <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 pointer-events-none" />
        <input
          type="text"
          placeholder={t('modList.searchPlaceholder')}
          data-screen-search
          {...searchSubject(t('nav.modList'), searchQuery ? () => setSearchQuery('') : undefined)}
          aria-keyshortcuts="/"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pz-input pz-field w-52 focus:border-cyan-500/80 pl-8 pr-7 py-1 text-xs placeholder-slate-500 transition outline-none"
        />
        {searchQuery && (
          <button onClick={() => setSearchQuery('')} className="absolute right-1.5 text-slate-500 hover:text-slate-300 p-0.5 cursor-pointer" title={t('modList.clearSearch')}>
            <X className="w-3 h-3" />
          </button>
        )}
      </div>
    ),
    tabs: (ids) =>
      ids.length > 0 && (
        <div role="group" data-part="states" data-menu-subject="filter" data-help="modlist.filters" aria-label={t('modList.filterLabel')} title={t('modList.filterTitle')} className="flex flex-wrap items-center rounded-md border border-slate-800 bg-slate-950 overflow-hidden text-xs">
          {ids.map((id, i) => (
            <React.Fragment key={id}>
              {i > 0 && <span className="w-px self-stretch bg-slate-800" />}
              <button
                type="button"
                onClick={() => setStateFilter(id)}
                aria-pressed={stateFilter === id}
                data-menu-label={t(`modList.filterButtons.${id}`)}
                data-menu-default={id === 'all' ? '' : undefined}
                title={t(`modList.filters.${id}.hint`)}
                className={`px-2 py-1 transition cursor-pointer ${stateFilter === id ? 'bg-emerald-900/60 text-emerald-200' : id !== 'all' && (filterCounts[id] ?? 0) === 0 ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-300 hover:bg-slate-800'}`}
              >
                {t(`modList.filterButtons.${id}`)}
                {id !== 'all' && <span className="pz-quiet ml-1 text-[10px] text-slate-500">{filterCounts[id] ?? 0}</span>}
              </button>
            </React.Fragment>
          ))}
        </div>
      ),
    sort: () =>
      !simple && (
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortBy)} aria-label={t('modList.sortBy.label')} title={t('modList.sortBy.title')} className={selectClass(sortBy !== 'order')} data-menu-subject="sort" data-menu-default="order">
          <option value="order">{t('modList.sortBy.order')}</option>
          <option value="name">{t('modList.sortBy.name')}</option>
          <option value="newest">{t('modList.sortBy.newest')}</option>
          <option value="oldest">{t('modList.sortBy.oldest')}</option>
        </select>
      ),
    groupBy: () =>
      !simple && (
        <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as 'none' | 'author' | 'category' | 'mine')} aria-label={t('modList.groupBy.label')} title={t('modList.groupBy.title')} className={selectClass(groupBy !== 'none')} data-menu-default="none">
          <option value="none">{t('modList.groupBy.none')}</option>
          <option value="author">{t('modList.groupBy.author')}</option>
          <option value="category">{t('modList.groupBy.category')}</option>
          <option value="mine">{t('modList.groupBy.mine')}</option>
        </select>
      ),
    groupFilter: () =>
      !simple && (
        <>
          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            disabled={groupCounts.size === 0 && groupFilter === 'all'}
            aria-label={t('modList.groups.filterLabel')}
            title={t('modList.groups.filterTitle')}
            data-menu-subject="filter"
            data-menu-default="all"
            className={`${selectClass(groupFilter !== 'all')} disabled:opacity-50`}
          >
            <option value="all">{t('modList.groups.all')}</option>
            {meta.groups
              .filter((g) => (groupCounts.get(g.name) ?? 0) > 0 || g.name === groupFilter)
              .map((g) => (
                <option key={g.name} value={g.name}>{g.name} ({groupCounts.get(g.name) ?? 0})</option>
              ))}
          </select>
          {groupFilter !== 'all' && (
            <>
              <button onClick={() => setGroupOn(groupFilter, true)} className="text-[11px] px-2 py-0.5 rounded border border-emerald-700/60 text-emerald-300 hover:bg-emerald-950/50 cursor-pointer">{t('modList.groups.turnOn')}</button>
              <button onClick={() => setGroupOn(groupFilter, false)} className="text-[11px] px-2 py-0.5 rounded border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer">{t('modList.groups.turnOff')}</button>
            </>
          )}
        </>
      ),
    source: () =>
      !simple && (
        <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} aria-label={t('modList.sourceLabel')} title={t('modList.sourceTitle')} className={selectClass(sourceFilter !== 'all')} data-menu-subject="filter" data-menu-default="all">
          <option value="all">{t('modList.sources.all')}</option>
          {MOD_SOURCES.filter((id) => (sourceCounts.get(id) ?? 0) > 0 || id === sourceFilter).map((id) => (
            <option key={id} value={id}>{t(`modList.sources.${id}`)} ({sourceCounts.get(id) ?? 0})</option>
          ))}
        </select>
      ),
    tags: () =>
      !simple && (
        <select value={tagFilter} onChange={(e) => setTagFilter(e.target.value)} aria-label={t('modList.tagLabel')} title={t('modList.tagTitle')} className={selectClass(tagFilter !== 'all')} data-menu-subject="filter" data-menu-default="all">
          <option value="all">{t('modList.tags.all')}</option>
          {tagFilter !== 'all' && !tagOptions.some((tag) => tag.id === tagFilter) && <option value={tagFilter}>{tagFilter} (0)</option>}
          {tagOptions.map((tag) => (
            <option key={tag.id} value={tag.id}>
              {tag.label} ({tag.count})
            </option>
          ))}
        </select>
      ),
    profileOnly: () =>
      activeProfile && (
        <button data-tone="neutral"
          type="button"
          onClick={() => setShowEveryMod((v) => !v)}
          aria-pressed={showEveryMod}
          title={showEveryMod ? t('modList.onlyProfileTitle', { name: activeProfile.name }) : t('modList.everythingTitle')}
          className={`pz-btn px-2 py-1 rounded-md text-xs font-medium border cursor-pointer transition ${showEveryMod ? 'bg-slate-800 text-slate-200 border-slate-700' : 'bg-emerald-950/60 text-emerald-300 border-emerald-800/70'}`}
        >
          {showEveryMod ? t('modList.showingEverything') : t('modList.onlyProfile', { name: activeProfile.name })}
        </button>
      ),
    presets: () =>
      !simple && <ModPresets paths={paths} mods={mods} onApplyPresetLoadOrder={onApplyPresetLoadOrder} onReorder={triggerReorder} onOpenInBrowser={onOpenInBrowser} toast={showToast} />,
    history: () => <ModListHistory paths={paths} mods={mods} onRefreshMods={onRefreshMods} toast={showToast} />,
    refresh: () => (
      <button data-tone="neutral" onClick={handleRefresh} disabled={isRefreshing} {...busyAttr(isRefreshing)} className="pz-btn pz-button pz-btn-pill p-2 shrink-0" title={`${t('modList.refresh')}: ${t('modList.refreshTitle')}`} aria-label={t('modList.refresh')}>
        <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${isRefreshing ? 'animate-spin' : ''}`} />
      </button>
    ),
    autoSort: () => (
      <Button kind="primary" size="sm" data-help="modlist.autosort" {...busyAttr(sorting)} onClick={handleAutoSortDependencies} title={simple ? t('simple.modList.autoSortTitle') : undefined}>
        <Wand2 className="w-4 h-4" />
        {simple ? t('simple.modList.autoSort') : t('modList.autoSort')}
      </Button>
    ),
    undo: () => (
      <div className="flex items-center rounded-md border border-slate-800 bg-slate-950 overflow-hidden text-xs">
        <button data-help="modlist.undo" onClick={undo} disabled={history.current.length === 0} title={t('modList.undoTitle')} aria-label={t('modList.undoTitle')} className="px-2 py-1 text-slate-300 hover:bg-slate-800 disabled:opacity-30 cursor-pointer">
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <span className="w-px self-stretch bg-slate-800" />
        <button data-help="modlist.redo" onClick={redo} disabled={future.current.length === 0} title={t('modList.redoTitle')} aria-label={t('modList.redoTitle')} className="px-2 py-1 text-slate-300 hover:bg-slate-800 disabled:opacity-30 cursor-pointer">
          <Redo2 className="w-3.5 h-3.5" />
        </button>
      </div>
    ),
    enableAll: () => (
      <div className="flex items-center rounded-md border border-slate-800 bg-slate-950 overflow-hidden text-xs">
        <button data-help="modlist.enableAll" onClick={() => handleEnableAllWithoutDiscrimination(true)} className="flex items-center gap-1 px-2 py-1 hover:bg-slate-800 text-emerald-400 font-medium transition cursor-pointer" title={t('modList.enableAllTitle')}>
          <CheckSquare className="w-3.5 h-3.5" />
          <span className="hidden 2xl:inline">{t('modList.enableAll')}</span>
        </button>
        <span className="w-px self-stretch bg-slate-800" />
        <button data-help="modlist.disableAll" onClick={() => handleEnableAllWithoutDiscrimination(false)} className="flex items-center gap-1 px-2 py-1 hover:bg-slate-800 text-slate-400 font-medium transition cursor-pointer" title={t('modList.disableAllTitle')}>
          <Square className="w-3.5 h-3.5 text-slate-500" />
          <span className="hidden 2xl:inline">{t('modList.disableAll')}</span>
        </button>
      </div>
    ),
  };

  /** One row of the list (the same in the flat list and inside a group; `inGroup`: the group
   *  heading it sits under, whose name the row does not repeat). */
  const renderRow = (mod: ModInfo, inGroup?: string) => {
                // The row's colour follows the worst thing the health check found for it.
                const rowIssues = issuesByMod.get(mod.mod_id) ?? [];
                // In Simple a row is coloured only for what its chips show (what needs acting on).
                const framed = simple ? simpleRowIssues(rowIssues) : rowIssues;
                const worstIssue = framed.some((i) => i.severity === 'error') ? 'error' : framed.some((i) => i.severity === 'warning') ? 'warning' : null;
                const originalIndex = modIndexById.get(mod.mod_id) ?? -1;
                const isSelected = mod.mod_id === selectedModId;
                const isAssigningThis = assigningModId === mod.mod_id;

                const isMultiPackage = (!mod.mod_id.startsWith("Z_PZModStudio_") && mod.workshop_id) ? multiModPackageMap[mod.workshop_id] : false;
                const packageColor = (!mod.mod_id.startsWith("Z_PZModStudio_") && mod.workshop_id) ? workshopColorMap[mod.workshop_id] : null;


                const isConflictPartner =
                  selectedMod &&
                  activeConflictsMap[selectedMod.mod_id] &&
                  activeConflictsMap[selectedMod.mod_id].some((c) => c.conflictingModId === mod.mod_id);

                const isSyntheticFusion = mod.mod_id.startsWith("Z_PZModStudio_") && !mod.mod_id.includes("Carrier");
                const isBridge = mod.mod_id === "Z_PZModStudio_Bridge";
                const isOpenedPackage = Boolean(isSyntheticFusion && !isBridge && mod.is_packaged === false);
                const isClosedPackage = Boolean(isSyntheticFusion && !isBridge && mod.is_packaged === true);

                const isDragging = dragModId === mod.mod_id;
                const isFavorite = keep.isFavorite(starTarget(mod));
                // What a kit reads off the row (theme/stateAttrs): from what the row already has.
                const kitAttrs = modRowAttrs({
                  id: mod.mod_id,
                  on: mod.enabled,
                  state: rowStateOf(healthIssues == null ? null : rowIssues, !mod.not_installed),
                  selected: isSelected || picked.has(mod.mod_id),
                  hidden: hiddenIds.has(mod.mod_id),
                  source: kitSourceOf(sourceOf(mod.mod_id, catalogById?.get(mod.mod_id)).kind),
                  favorite: isFavorite,
                  groupColor: firstGroupColor(groupsByMod.get(mod.mod_id), groupColors),
                  loadMs: loadTimes?.get(mod.mod_id),
                  errors: errorStats?.get(mod.name)?.exceptions,
                });
                const dropEdge = dropTarget?.modId === mod.mod_id ? dropTarget.after : null;

                return (
                  <div
                    key={mod.mod_id}
                    {...kitAttrs}
                    data-goto={`mod:${mod.mod_id}`}
                    draggable={!isAssigningThis}
                    onDragStart={(e) => {
                      setDragModId(mod.mod_id);
                      e.dataTransfer.effectAllowed = 'move';
                      // Firefox refuses to start a drag without data on it.
                      e.dataTransfer.setData('text/plain', mod.mod_id);
                    }}
                    onDragEnd={() => {
                      setDragModId(null);
                      setDropTarget(null);
                    }}
                    onDragOver={(e) => {
                      if (!dragModId || dragModId === mod.mod_id) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      const box = e.currentTarget.getBoundingClientRect();
                      const after = e.clientY > box.top + box.height / 2;
                      if (dropTarget?.modId !== mod.mod_id || dropTarget.after !== after) {
                        setDropTarget({ modId: mod.mod_id, after });
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const box = e.currentTarget.getBoundingClientRect();
                      handleDropOnMod(mod.mod_id, e.clientY > box.top + box.height / 2);
                    }}
                    onMouseDown={(e) => {
                      // Shift+click picks rows, not text.
                      if (e.shiftKey) e.preventDefault();
                    }}
                    onClick={(e) => pickRow(e, mod.mod_id)}
                    onDoubleClick={(e) => !(e.target as Element).closest('button, input, a') && openModWindow(mod.mod_id, mod.name)}
                    title={hiddenIds.has(mod.mod_id) ? t('modList.hide.rowTitle') : undefined}
                    onContextMenu={(e) => {
                      if (picked.size > 1 && picked.has(mod.mod_id)) {
                        showContextMenu(e, pickedMenu(mods.filter((m) => picked.has(m.mod_id))), { label: t('bootTime.modsCount', { count: picked.size }), icon: Puzzle });
                        return;
                      }
                      setPicked(new Set());
                      setSelectedModId(mod.mod_id);
                      showContextMenu(e, modRowMenu(mod, originalIndex), { label: mod.name || mod.mod_id, icon: Puzzle });
                    }}
                    className={`pz-row group flex gap-2 px-2 py-1.5 min-h-[50px] items-center text-xs cursor-pointer transition border border-l-4 ${picked.has(mod.mod_id) ? 'ring-1 ring-emerald-400/70 bg-emerald-950/40' : ''} ${rowFrame({
                      isSelected: isSelected || picked.has(mod.mod_id),
                      isConflictPartner: Boolean(isConflictPartner),
                      isOpenedPackage,
                      worstIssue,
                      packageColor: isMultiPackage ? packageColor : null,
                      enabled: mod.enabled,
                    })} ${isDragging ? 'opacity-40' : hiddenIds.has(mod.mod_id) ? 'opacity-50 border-dashed' : ''} ${
                      dropEdge === false
                        ? 'shadow-[inset_0_2px_0_0_#34d399]'
                        : dropEdge === true
                        ? 'shadow-[inset_0_-2px_0_0_#34d399]'
                        : ''
                    }`}
                  >
                    <ModRowBody
                      paths={paths}
                      mod={mod}
                      originalIndex={originalIndex}
                      activeRank={activeRanks.get(mod.mod_id)}
                      mods={mods}
                      isOpenedPackage={isOpenedPackage}
                      isClosedPackage={isClosedPackage}
                      isBridge={isBridge}
                      catalogById={catalogById}
                      errorStats={errorStats}
                      loadTimes={loadTimes}
                      gameShares={gameShares}
                      isFavorite={isFavorite}
                      onToggleFavorite={isStudioMod(mod.mod_id) ? undefined : () => void keep.toggleFavorite(starTarget(mod))}
                      note={meta.notes[mod.mod_id]}
                      studioNote={studioNoteOf(mod.mod_id)}
                      groups={(groupsByMod.get(mod.mod_id) ?? []).filter((g) => g !== inGroup)}
                      groupColors={groupColors}
                      showEveryMod={showEveryMod}
                      activeProfile={activeProfile}
                      profilesByMod={profilesByMod}
                      inActiveProfile={inActiveProfile}
                      rowIssues={rowIssues}
                      isAssigningThis={isAssigningThis}
                      targetPosInput={targetPosInput}
                      setTargetPosInput={setTargetPosInput}
                      setAssigningModId={setAssigningModId}
                      handleToggleSingleMod={handleToggleSingleMod}
                      showToast={showToast}
                      triggerReorder={triggerReorder}
                      handleJumpToMod={handleJumpToMod}
                      onOpenMerger={onOpenMerger}
                      onGoToHealth={onGoToHealth}
                      onOpenInBrowser={onOpenInBrowser}
                      onSearchInBrowser={onSearchInBrowser}
                      moveToTop={moveToTop}
                      moveUp={moveUp}
                      moveDown={moveDown}
                      moveToBottom={moveToBottom}
                      handleAssignPosition={handleAssignPosition}
                    />
                  </div>
                );
  };

  /** The list in groups (as in the game's Mods screen): each heading folds its group. */
  const groupKeys = (mod: ModInfo): string[] => {
    if (groupBy === 'author') return [mod.author?.trim() || t('modList.groupBy.noAuthor')];
    if (groupBy === 'category') {
      const c = mod.category || (mod.is_map_mod ? 'map' : '');
      return [c ? t(`modList.groupBy.category_${c}`, { defaultValue: c }) : t('modList.groupBy.noCategory')];
    }
    const mine = groupsByMod.get(mod.mod_id) ?? [];
    return mine.length > 0 ? mine : [t('modList.groupBy.noGroup')];
  };
  const toggleCollapsed = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      try { localStorage.setItem(`pzms_group_collapsed_${groupBy}`, JSON.stringify([...next])); } catch { /* per-viewer convenience */ }
      return next;
    });
  /** A picked mod's folded heading opened, so its row shows (the group it was picked from first). */
  const unfoldFor = (id: string, from?: string | null) => {
    if (groupBy === 'none' || simple) return;
    const mod = mods.find((m) => m.mod_id === id);
    const key = mod ? headingToUnfold(groupKeys(mod), collapsed, from) : null;
    if (key) toggleCollapsed(key);
  };
  const setManyOn = (list: ModInfo[], on: boolean) => {
    const ids = new Set(list.map((m) => m.mod_id));
    const next = on ? enableWithRequirements(mods, [...ids]) : mods.map((m) => (ids.has(m.mod_id) && m.mod_id !== STUDIO_LINK_MOD_ID ? { ...m, enabled: false } : m));
    triggerReorder(next);
  };
  /** One of the player's groups shown in the right pane (a mod picked before lets go). */
  const openGroup = (name: string) => {
    setSelectedModId(null);
    setPicked(new Set());
    setRenameReq(null);
    setSelectedGroup(name);
  };
  /**
   * A group heading's menu (Groups: mine): the group panel's actions (groupMenuActions, so the two
   * offer the same), placed as a mod row's are (open N, on/off S, delete SE). The list menu shows
   * the groups' items in their place.
   */
  const groupHeaderMenu = (group: ModGroup, key: string, open: boolean): MenuItem[] => {
    const members = groupMembers(group, mods);
    const item = (a: GroupMenuAction): Omit<MenuItem, 'slot' | 'separatorBefore' | 'danger'> => {
      switch (a) {
        // Already in the panel: greyed out with why (N stays "open", so the direction can be learnt).
        case 'open': return { label: t('modList.groupMenu.open'), icon: PanelRight, onSelect: () => openGroup(group.name), ...(selectedGroup === group.name ? { disabled: true, disabledReason: t('modList.groupMenu.alreadyOpen') } : {}) };
        case 'fold': return { label: t('modList.groupMenu.fold'), icon: FoldVertical, onSelect: () => toggleCollapsed(key) };
        case 'unfold': return { label: t('modList.groupMenu.unfold'), icon: UnfoldVertical, onSelect: () => toggleCollapsed(key) };
        case 'allOn': return { label: t('modList.groupBy.allOn'), icon: Check, onSelect: () => setManyOn(members, true) };
        case 'allOff': return { label: t('modList.groupBy.allOff'), icon: EyeOff, tone: 'good', onSelect: () => setManyOn(members, false) };
        case 'rename': return { label: t('modList.groupPanel.rename'), icon: Pencil, onSelect: () => { openGroup(group.name); setRenameReq({ name: group.name, n: ++renameCount.current }); } };
        case 'editNote': return { label: t('modList.groupBy.editNote'), icon: StickyNote, onSelect: () => setGroupNoteOf({ name: group.name, note: group.note ?? '' }) };
        case 'addImage': return { label: t('modList.groupPanel.addImage'), icon: ImagePlus, title: t('modList.groupPanel.imageTitle'), onSelect: () => void pickGroupImage(paths, group, changeMeta, t) };
        case 'changeImage': return { label: t('modList.groupPanel.changeImage'), icon: ImagePlus, title: t('modList.groupPanel.imageTitle'), onSelect: () => void pickGroupImage(paths, group, changeMeta, t) };
        case 'removeImage': return { label: t('modList.groupPanel.removeImage'), icon: ImageOff, onSelect: () => void changeMeta(() => TauriService.clearModGroupImage(paths, group.name)) };
        case 'hide': return { label: t('modList.hide.hideGroup'), icon: EyeOff, title: t('modList.hide.hideGroupTitle'), onSelect: () => setGroupHidden(group.name, true) };
        case 'show': return { label: t('modList.hide.showGroup'), icon: Eye, onSelect: () => setGroupHidden(group.name, false) };
        case 'delete': return { label: t('modList.groupPanel.delete'), icon: Trash2, title: t('modList.groupPanel.deleteTitle'), onSelect: () => deleteGroupConfirmed(paths, group, changeMeta, t) };
        case 'color': return { label: t('modList.groupMenu.color'), icon: Palette, onSelect: () => undefined };
      }
    };
    const colorItems = (): MenuItem[] =>
      colorChoices(group.color).map((c) => ({
        label: c ? t(`modList.groupPanel.color_${c}`) : t('modList.groupPanel.noColor'),
        icon: c ? swatchIcon(c) : CircleSlash,
        onSelect: () => void changeMeta(() => TauriService.setModGroupColor(paths, group.name, c)),
      }));
    const entry = (e: GroupMenuEntry): MenuItem[] => {
      const place = { ...(e.slot ? { slot: e.slot } : {}), ...(e.separatorBefore ? { separatorBefore: true } : {}), ...(e.danger ? { danger: true } : {}) };
      if (e.action === 'onOff') return menuGroup({ label: t('modList.groupMenu.onOff'), icon: ToggleRight, ...place }, (e.children ?? []).map((c, n) => ({ ...item(c), slot: n === 0 ? 'N' : 'S' }) as MenuItem));
      if (e.action === 'color') return menuGroup({ ...item('color'), ...place }, colorItems());
      return [{ ...item(e.action), ...place } as MenuItem];
    };
    return groupMenuPlan(groupMenuActions(group, members, open)).flatMap(entry);
  };
  const renderGrouped = () => {
    if (groupBy === 'mine' && !metaReady) return <p className="pz-quiet px-3 py-6 text-xs text-slate-400">{t('modList.groupBy.reading')}</p>;
    const groups = new Map<string, ModInfo[]>();
    for (const mod of filteredMods) for (const key of groupKeys(mod)) groups.set(key, [...(groups.get(key) ?? []), mod]);
    const last = new Set([t('modList.groupBy.noAuthor'), t('modList.groupBy.noCategory'), t('modList.groupBy.noGroup')]);
    const keys = [...groups.keys()].sort((a, b) => (last.has(a) === last.has(b) ? a.localeCompare(b, undefined, { sensitivity: 'base' }) : last.has(a) ? 1 : -1));
    return keys.map((key) => {
      const list = groups.get(key) ?? [];
      const open = !collapsed.has(key);
      const onCount = list.filter((m) => m.enabled).length;
      const mine = groupBy === 'mine' ? meta.groups.find((g) => g.name === key) : undefined;
      // The Studio's own group: its note is the Studio's (in the player's language); only hiding it is the player's.
      const studioGroup = isStudioGroup(mine);
      const groupNote = studioGroup ? t('studioMods.groupNote') : mine?.note;
      const kind = mine ? 'mine' : 'other';
      const headerMenu = (e: MenuEvent) => {
        if (!mine) return;
        e.preventDefault();
        showContextMenu(e, groupHeaderMenu(mine, key, open), { label: mine.name, icon: Tags });
        // The group's menu, never the screen's around it as well.
        e.stopPropagation();
      };
      const runKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
        // Only the heading itself: its buttons keep their own keys.
        if (e.target !== e.currentTarget) return;
        const k = headerKey(kind, e.key, e.shiftKey);
        if (!k) return;
        e.preventDefault();
        e.stopPropagation();
        if (k === 'select' && mine) openGroup(mine.name);
        else if (k === 'toggle') toggleCollapsed(key);
        else if (k === 'fold' && open) toggleCollapsed(key);
        else if (k === 'unfold' && !open) toggleCollapsed(key);
        else if (k === 'menu') {
          const r = e.currentTarget.getBoundingClientRect();
          headerMenu({
            clientX: r.left + 16,
            clientY: r.bottom + 2,
            type: 'keydown',
            detail: 0,
            target: e.currentTarget,
            preventDefault: () => undefined,
            stopPropagation: () => undefined,
          } as unknown as MenuEvent);
        }
      };
      /** A click on a button inside the heading is the button's, not the heading's. */
      const onButton = (e: React.MouseEvent) => (e.target as HTMLElement).closest('button') !== null;
      return (
        <div key={key} className={`space-y-1 ${mine?.hidden ? 'opacity-60' : ''}`}>
          <div
            tabIndex={0}
            role="button"
            aria-expanded={open}
            aria-pressed={mine ? selectedGroup === mine.name : undefined}
            aria-label={key}
            title={mine ? t('modList.groupPanel.selectTitle') : undefined}
            onContextMenu={(e) => headerMenu(e)}
            onClick={(e) => {
              if (onButton(e)) return;
              const a = headerClick(kind, 'click', e.detail, e.button);
              if (a === 'select' && mine) openGroup(mine.name);
              else if (a === 'toggle') toggleCollapsed(key);
            }}
            onDoubleClick={(e) => {
              if (onButton(e)) return;
              if (headerClick(kind, 'dblclick', 1, e.button) === 'toggle') toggleCollapsed(key);
            }}
            onKeyDown={runKey}
            {...groupHeadAttrs({ open, selected: !!mine && selectedGroup === mine.name, locked: studioGroup, hidden: mine?.hidden, onCount, total: list.length, color: mine?.color })}
            className={`pz-group-head flex items-center gap-2 px-2 py-1.5 border cursor-pointer select-none outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${mine && selectedGroup === mine.name ? 'bg-emerald-950 border-emerald-500/70 ring-1 ring-emerald-400/50' : `bg-slate-950 ${mine?.hidden ? 'border-dashed border-slate-700' : 'border-slate-800'}`} ${mine?.color && GROUP_COLORS[mine.color] ? `border-l-4 ${GROUP_COLORS[mine.color].edge}` : ''} sticky -top-2 z-10`}
          >
            <button onClick={() => toggleCollapsed(key)} tabIndex={-1} aria-expanded={open} aria-label={open ? t('modList.groupMenu.fold') : t('modList.groupMenu.unfold')} className="shrink-0 p-0.5 -m-0.5 rounded hover:bg-slate-800 cursor-pointer">
              {open ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
            </button>
            {/* The name shows whole (cut only when longer than the row); the note gets what is left. */}
            <div className="flex items-center gap-1.5 min-w-0 flex-1 text-left">
              {mine && <GroupThumb paths={paths} group={mine} />}
              <span className="text-xs font-semibold text-emerald-300 truncate min-w-0" title={key}>{key}</span>
              <span className="pz-quiet text-[10px] text-slate-500 shrink-0">{t('modList.groupBy.count', { on: onCount, count: list.length })}</span>
              {mine?.hidden && <span className="pz-quiet text-[10px] text-slate-400 shrink-0 flex items-center gap-0.5"><EyeOff className="w-3 h-3" />{t('modList.hide.hiddenMark')}</span>}
              {groupNote && <span className={`text-[10px] truncate min-w-0 flex-1 basis-0 ${studioGroup ? 'text-violet-300' : 'text-sky-300'}`} title={groupNote}>· {groupNote}</span>}
            </div>
            {mine && (
              <button
                onClick={() => setGroupHidden(mine.name, !mine.hidden)}
                title={mine.hidden ? t('modList.hide.showGroup') : t('modList.hide.hideGroupTitle')}
                aria-label={mine.hidden ? t('modList.hide.showGroup') : t('modList.hide.hideGroup')}
                className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
              >
                {mine.hidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              </button>
            )}
            {mine && !studioGroup && (
              <button onClick={() => setGroupNoteOf({ name: mine.name, note: mine.note ?? '' })} title={t('modList.groupBy.editNote')} className="p-1 rounded text-slate-400 hover:text-sky-300 hover:bg-slate-800 cursor-pointer">
                <StickyNote className="w-3.5 h-3.5" />
              </button>
            )}
            <button onClick={() => setManyOn(list, true)} className="text-[10px] px-1.5 py-0.5 rounded border border-emerald-800/70 text-emerald-300 hover:bg-emerald-950/50 cursor-pointer">{t('modList.groupBy.allOn')}</button>
            <button onClick={() => setManyOn(list, false)} className="text-[10px] px-1.5 py-0.5 rounded border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer">{t('modList.groupBy.allOff')}</button>
          </div>
          {open && list.map((m) => renderRow(m, groupBy === 'mine' ? key : undefined))}
        </div>
      );
    });
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-950 text-slate-100 overflow-hidden p-6 font-sans">
      {/* Module Header: what the list is and its numbers on the left, what you do with the whole list on the right. */}
      <div className="flex items-start justify-between gap-4 mb-3">
        <div className="min-w-0">
          <h2 className="pz-page-title text-lg font-bold text-slate-100 flex items-center gap-2 min-w-0">
            <ListOrdered className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="truncate">{simple ? t('simple.modList.title') : t('modList.title')}</span>
            {!simple && <code className="text-[11px] font-mono font-normal normal-case tracking-normal text-slate-500 truncate">Zomboid/mods/default.txt</code>}
            <button type="button" onClick={openModKinds} className="pz-quiet text-[11px] font-normal normal-case tracking-normal text-sky-300 hover:text-sky-200 shrink-0">{t('modKinds.open')}</button>
          </h2>
          {simple && <p className="pz-quiet mt-0.5 text-[11px] text-slate-400 max-w-2xl">{t('simple.modList.blurb')}</p>}
          <div className="pz-quiet flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-slate-400">
            {/* Simple: how many mods and how many are on; the Workshop item counts are Complete's. */}
            {simple ? null : headerStats.workshop !== libraryWorkshopItems ? (
              <span title={t('modList.workshopInProfileTitle', { shown: headerStats.workshop, total: libraryWorkshopItems, name: activeProfile?.name ?? '' })}>
                <b className="text-cyan-400">{headerStats.workshop}</b> {t('modList.statWorkshopOf', { total: libraryWorkshopItems })}
              </span>
            ) : (
              <span title={t('modList.subscriptions')}>
                <b className="text-cyan-400">{headerStats.workshop}</b> {t('modList.statWorkshop')}
              </span>
            )}
            {!simple && <span className="text-slate-700">|</span>}
            <span>
              <b className="text-slate-200">{headerStats.total}</b> {t('modList.statMods')}
            </span>
            <span className="text-slate-700">|</span>
            <span>
              <b className="text-emerald-400">{headerStats.active}</b> {t('modList.statActive')}
            </span>
            {!simple && <>
            <span className="text-slate-700">|</span>
            <span className="flex items-center gap-1" title={t('modList.mapTitle')}>
              <MapPin className="w-3 h-3 text-amber-400" /> <b className="text-amber-400">{headerStats.mapCount}</b> {t('modList.map')}
            </span>
            <span className="flex items-center gap-1" title={t('modList.libraryTitle')}>
              <Package className="w-3 h-3 text-purple-400" /> <b className="text-purple-400">{headerStats.libCount}</b> {t('modList.library')}
            </span>
            <span className="flex items-center gap-1" title={t('modList.scriptTitle')}>
              <ListOrdered className="w-3 h-3 text-cyan-400" /> <b className="text-cyan-400">{headerStats.scriptCount}</b> {t('modList.script')}
            </span>
            </>}
            {/* Simple says the same four in plain words, with what to do in the tip. */}
            {cycleButton(missingUninstalledModIds.length, missingUninstalledCycleIdx, handleCycleMissingUninstalled, simple ? t('simple.modList.missing') : t('modList.missing'), simple ? t('simple.modList.missingTitle') : t('modList.cycleMissing'), 'red')}
            {cycleButton(missingDepModIds.length, missingDepCycleIdx, handleCycleMissingDeps, simple ? t('simple.modList.depsOff') : t('modList.depsOff'), simple ? t('simple.modList.depsOffTitle') : t('modList.cycleOff'), 'red')}
            {cycleButton(conflictModIds.length, conflictCycleIdx, handleCycleConflicts, simple ? t('simple.modList.incompatible') : t('modList.incompatibility'), simple ? t('simple.modList.incompatibleTitle') : t('modList.cycleIncompatible'), 'amber')}
            {cycleButton(orderViolationModIds.length, orderViolationCycleIdx, handleCycleOrderViolations, simple ? t('simple.modList.order') : t('modList.listOrder'), simple ? t('simple.modList.orderTitle') : t('modList.cycleOrder'), 'amber')}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {inMain('presets') && ctl.presets()}
          {inMain('history') && ctl.history()}
          {inMain('refresh') && ctl.refresh()}
          {inMain('autoSort') && ctl.autoSort()}
          <KeptVersions paths={paths} mod={keptVersionsOf} onClose={() => setKeptVersionsOf(null)} onModsChanged={onRefreshMods} toast={showToast} />
          {keep.node}
          {rowKeep.node}
          <LoadRules paths={paths} mod={rulesOf} mods={mods} onClose={() => setRulesOf(null)} onRulesChanged={() => onRulesChanged?.()} toast={showToast} />
          <ModMetaDialog paths={paths} open={metaOf} meta={meta} onChange={setMeta} onClose={() => setMetaOf(null)} />
          {groupNoteOf && (
            <div className="pz-dialog-backdrop fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-6" onClick={() => setGroupNoteOf(null)}>
              <div data-tone="neutral" className="pz-dialog bg-slate-900 border border-slate-700 shadow-2xl w-full max-w-md p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
                <h3 className="pz-dialog-title text-sm font-bold text-slate-100">{t('modList.groupBy.noteTitle', { name: groupNoteOf.name })}</h3>
                <textarea autoFocus value={groupNoteOf.note} onChange={(e) => setGroupNoteOf({ ...groupNoteOf, note: e.target.value })} rows={4} maxLength={500} className="pz-input w-full px-2.5 py-2 bg-slate-950 border border-slate-700 text-xs text-slate-100 resize-none" />
                <div className="flex justify-end gap-2">
                  <button data-tone="neutral" onClick={() => setGroupNoteOf(null)} className="pz-btn px-3 py-1.5 rounded-md border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer">{t('dialogs.meta.close')}</button>
                  <button data-tone="go" onClick={() => void TauriService.setModGroupNote(paths, groupNoteOf.name, groupNoteOf.note).then((m) => { setMeta(m); setGroupNoteOf(null); })} className="pz-btn pz-btn-primary px-3 py-1.5 rounded-md bg-emerald-700 text-xs text-white hover:bg-emerald-600 cursor-pointer">{t('dialogs.meta.saveNote')}</button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Toolbar: what is always used in sight; the rest under "More filters", in the order the checklist lists them. */}
      <Panel data-object="mod-filters" data-part="main" className="flex flex-wrap items-center gap-2 mb-2 px-2 py-1.5" {...filterRowProps(anyFilter, clearFilters)}>
        {inMain('search') && ctl.search()}
        {tabsIn('main').length > 0 && <Filter className="w-3.5 h-3.5 text-slate-500 ml-1" aria-hidden="true" />}
        {tabsIn('main').length > 0 && ctl.tabs(tabsIn('main'))}
        {anyFilter && (
          <button onClick={clearFilters} className="text-[11px] text-cyan-400 hover:text-cyan-300 underline cursor-pointer" title={t('modList.clearFiltersTitle')}>
            {t('modList.clearFilters')}
          </button>
        )}
        {(['sort', 'groupBy', 'groupFilter', 'source', 'tags', 'profileOnly'] as const).filter(inMain).map((c) => (
          <React.Fragment key={c}>{ctl[c]()}</React.Fragment>
        ))}

        <div className="flex-1" />

        {(hiddenInScope > 0 || showHidden) && (
          <button data-tone="look"
            type="button"
            onClick={() => setShowHidden((v) => !v)}
            aria-pressed={showHidden}
            title={showHidden ? t('modList.hide.toggleHideTitle') : t('modList.hide.toggleShowTitle')}
            className={`pz-btn flex items-center gap-1 px-2 py-1 rounded-md text-xs border cursor-pointer transition ${showHidden ? 'bg-slate-800 text-slate-100 border-slate-600' : 'bg-slate-950 text-slate-300 border-slate-800 hover:bg-slate-800'}`}
          >
            {showHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {t('modList.hide.toggle', { count: hiddenInScope })}
          </button>
        )}
        {picked.size > 1 && (
          <span className="flex items-center gap-1.5 text-[11px] text-emerald-300">
            {t('modList.picked.count', { count: picked.size })}
            <button onClick={() => setPicked(new Set())} title={t('modList.picked.clear')} className="p-0.5 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"><X className="w-3 h-3" /></button>
          </span>
        )}
        {inMain('undo') && ctl.undo()}
        {inMain('enableAll') && ctl.enableAll()}
        {!simple && <MoreFiltersButton count={foldedActive} folded={foldedControls.length} />}
        {!simple && <ControlsChecklist />}
      </Panel>
      {!simple && controls.open && foldedControls.length > 0 && (
        <Panel data-object="mod-filters" data-part="more" className="flex flex-wrap items-center gap-2 mb-2 px-2 py-1.5" aria-label={t('modList.fold.more')} {...filterRowProps(anyFilter, clearFilters)}>
          {foldedControls.map((c) => (
            <React.Fragment key={c}>{c === 'stateTabs' || c === 'moreTabs' ? (c === 'moreTabs' || !foldedControls.includes('moreTabs') ? ctl.tabs(tabsIn('fold')) : null) : ctl[c]()}</React.Fragment>
          ))}
        </Panel>
      )}
      {!simple && <FilterChips chips={chips} valueText={chipText} onClear={clearChip} />}

      {/* Main 2-Column Grid: Left Column Reorderable List / Right Column Mod Inspector */}
      <div className="flex-1 grid grid-cols-12 gap-6 min-h-0">
        {/* Left Column (7 cols): Reorderable Mod List */}
        <div data-room="shelving" className="pz-panel pz-surface-solid col-span-12 lg:col-span-8 flex flex-col overflow-hidden shadow">
          <div className="pz-label flex gap-2 pl-5 pr-4 py-2 bg-slate-900 text-slate-500 font-bold text-[10.5px] uppercase tracking-wider border-b border-slate-800 items-center">
            <div className="w-9 shrink-0 text-right">#</div>
            <div className="w-8 shrink-0 text-center">{t('modList.colActive')}</div>
            <div className="flex-1 min-w-0 pl-8">
              {simple ? t('simple.modList.colName') : t('modList.colName')}
              {filteredMods.length !== scopeMods.length && (
                <span className="ml-2 normal-case tracking-normal font-normal text-cyan-400">
                  {t('modList.showingCount', { shown: filteredMods.length, total: scopeMods.length })}
                </span>
              )}
            </div>
            <div className="min-w-[150px] text-right">{t('modList.colActions')}</div>
          </div>

          {activeProfile && orphanMods.length > 0 && dismissedOrphans !== orphanKey && (
            <div className="bg-sky-950/40 border-b border-sky-800/50 px-4 py-2 flex items-center gap-2 text-xs text-sky-200">
              <PackagePlus className="w-4 h-4 shrink-0 text-sky-400" />
              <span
                className="flex-1 min-w-0"
                title={orphanMods.map((m) => m.name).join('\n')}
              >
                {t(simple ? 'simple.modList.orphans' : 'modList.orphans.text', { count: orphanMods.length, name: activeProfile.name })}
              </span>
              <button
                onClick={() => void addOrphansToProfile()}
                className="px-2 py-1 rounded bg-sky-700/60 hover:bg-sky-600/70 text-sky-50 font-medium cursor-pointer"
              >
                {t('modList.orphans.add', { count: orphanMods.length })}
              </button>
              {onlyOrphans ? (
                <button
                  onClick={() => setOnlyOrphans(false)}
                  className="px-2 py-1 rounded hover:bg-sky-900/60 text-sky-300 cursor-pointer"
                >
                  {t('modList.orphans.showAll')}
                </button>
              ) : (
                <button
                  onClick={() => {
                    // Those mods, and only them: the other filters would hide them.
                    setStateFilter('all');
                    setSourceFilter('all');
                    setTagFilter('all');
                    setGroupFilter('all');
                    setSearchQuery('');
                    setOnlyOrphans(true);
                  }}
                  className="px-2 py-1 rounded hover:bg-sky-900/60 text-sky-300 cursor-pointer"
                >
                  {t('modList.orphans.show')}
                </button>
              )}
              <button
                onClick={() => setDismissedOrphans(orphanKey)}
                className="p-1 rounded hover:bg-sky-900/60 text-sky-400 cursor-pointer"
                title={t('modList.orphans.dismiss')}
                aria-label={t('modList.orphans.dismiss')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <StarredList variant="strip" entries={starred} onOpen={handleJumpToMod} onOpenAll={onOpenFavorites} />

          <div data-help="modlist.loadsFirst" className="bg-emerald-950/40 border-b border-emerald-800/40 px-4 py-1.5 flex items-center justify-between text-[11px] font-mono text-emerald-400">
            <span className="flex items-center gap-1.5 font-bold">
              <ArrowUpCircle className="w-3.5 h-3.5" />
              {simple ? t('simple.modList.loadsFirst') : t('modList.loadsFirst')}
            </span>
            <span className="text-[10px] text-emerald-500/80">{t('modList.position', { n: 1 })}</span>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filteredMods.length === 0 ? (
              <div className="pz-quiet p-8 text-center text-slate-500 text-xs">
                {activeProfile && !showEveryMod && scopeMods.length === 0 ? (
                  <>
                    {t('modList.emptyProfile', { name: activeProfile.name })}
                    <button
                      onClick={() => setShowEveryMod(true)}
                      className="ml-2 underline text-emerald-400 hover:text-emerald-300 cursor-pointer"
                    >
                      {t('modList.emptyProfileShowAll')}
                    </button>
                  </>
                ) : searchQuery ? (
                  <>{t('modList.noMatch')} "<b className="text-slate-400">{searchQuery}</b>"</>
                ) : (
                  <>{t('modList.noneFiltered')}</>
                )}
                {anyFilter && (
                  <button
                    onClick={clearFilters}
                    className="ml-2 underline text-emerald-400 hover:text-emerald-300 cursor-pointer"
                  >
                    {t('modList.clearFilters')}
                  </button>
                )}
              </div>
            ) : (
              groupBy === 'none' || simple ? filteredMods.map((m) => renderRow(m)) : renderGrouped()
            )}
          </div>

          <div data-help="modlist.loadsLast" className="bg-amber-950/40 border-t border-amber-800/40 px-4 py-1.5 flex items-center justify-between text-[11px] font-mono text-amber-400">
            <span className="flex items-center gap-1.5 font-bold">
              <ArrowDownCircle className="w-3.5 h-3.5" />
              {simple ? t('simple.modList.loadsLast') : t('modList.loadsLast')}
            </span>
            <span className="text-[10px] text-amber-500/80">{t('modList.position', { n: Math.max(activeRanks.size, 1) })}</span>
          </div>
        </div>

        {/* Right Column (5 cols): the selected group, else the selected mod, its problems and what it needs. */}
        {(() => {
          const g = selectedGroup ? meta.groups.find((x) => x.name === selectedGroup) : undefined;
          if (!g) return null;
          const members = groupMembers(g, mods);
          return (
            <GroupPanel
              paths={paths}
              group={g}
              members={members}
              onSelectMod={(id) => {
                setPicked(new Set());
                setSelectedModId(id);
                // Its row shown and lit in the list, its group's heading opened when folded.
                unfoldFor(id, g.name);
                void goTo({ target: `mod:${id}`, place: 'nav.modList' });
              }}
              onToggleMod={handleToggleSingleMod}
              onSetAll={(on) => setManyOn(members, on)}
              onSetHidden={(hidden) => setGroupHidden(g.name, hidden)}
              onMeta={changeMeta}
              onClose={() => setSelectedGroup(null)}
              renameRequest={renameReq && renameReq.name === g.name ? renameReq.n : undefined}
            />
          );
        })() ?? <ModInspector
          paths={paths}
          mod={selectedMod}
          mods={mods}
          position={selectedMod ? (activeRanks.get(selectedMod.mod_id) ?? 0) - 1 : -1}
          problems={
            selectedMod
              ? {
                  // Places among the mods that are on, as on the rows and in the game.
                  orderViolation: (() => {
                    const v = loadOrderViolationsMap[selectedMod.mod_id]?.[0];
                    return v ? { ...v, requiredModIndex: (activeRanks.get(v.requiredModId) ?? 0) - 1 } : undefined;
                  })(),
                  disabledDependency: missingActiveDependenciesMap[selectedMod.mod_id]?.[0],
                  incompatibility: activeConflictsMap[selectedMod.mod_id]?.[0],
                }
              : {}
          }
          packageBadgeClass={
            selectedMod?.workshop_id && multiModPackageMap[selectedMod.workshop_id]
              ? workshopColorMap[selectedMod.workshop_id]?.badge
              : undefined
          }
          onJumpToMod={handleJumpToMod}
          onJumpToDependency={handleJumpToDependency}
          onFixLoadOrder={handleFixLoadOrderViolation}
          onOpenVersions={setKeptVersionsOf}
          onToggleMod={handleToggleSingleMod}
          onOpenInBrowser={onOpenInBrowser}
          issues={selectedMod ? issuesByMod.get(selectedMod.mod_id) ?? [] : []}
          fixContext={{ paths, mods, onApplyList: triggerReorder, onOpenMerger, onGoToHealth, onOpenInBrowser, onSearchInBrowser, onNote: showToast }}
          catalogEntry={selectedMod ? catalogById?.get(selectedMod.mod_id) : undefined}
          errorStat={selectedMod ? errorStats?.get(selectedMod.name) : undefined}
          loadMs={selectedMod ? loadTimes?.get(selectedMod.mod_id) : undefined}
          gameShare={selectedMod ? gameShares?.get(selectedMod.mod_id) : undefined}
          profileNames={selectedMod ? profilesByMod.get(selectedMod.mod_id) ?? [] : []}
          activeProfileName={activeProfile?.name}
          note={selectedMod ? meta.notes[selectedMod.mod_id] : undefined}
          studioNote={selectedMod ? studioNoteOf(selectedMod.mod_id) : undefined}
          onRemoveStudioNote={selectedMod && isStudioMod(selectedMod.mod_id) ? undefined : (m) => void TauriService.setStudioNote(paths, m.mod_id, '').then(setMeta)}
          nameOf={(id) => mods.find((x) => x.mod_id === id)?.name ?? id}
          groups={selectedMod ? groupsByMod.get(selectedMod.mod_id) ?? [] : []}
          onEditNote={selectedMod && isStudioMod(selectedMod.mod_id) ? undefined : (m) => setMetaOf({ mods: [m], tab: 'note' })}
          onEditGroups={selectedMod && isStudioMod(selectedMod.mod_id) ? undefined : (m) => setMetaOf({ mods: [m], tab: 'groups' })}
          star={selectedMod && !isStudioMod(selectedMod.mod_id) ? <StarButton keep={keep} target={starTarget(selectedMod)} /> : null}
          onPopOut={selectedMod ? () => openModWindow(selectedMod.mod_id, selectedMod.name) : undefined}
          menuItems={selectedMod ? () => detailMenu(selectedMod) : undefined}
        />}
      </div>

      {/* In-App Auto-Sort Notice Modal */}
      {showAutoSortNotice && (
        <div className="pz-dialog-backdrop fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
          <div data-tone="neutral" className="pz-dialog pz-dialog-s bg-slate-900 border border-emerald-500/50 p-6 max-w-md w-full space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 border-b border-slate-800 pb-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <Wand2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="pz-dialog-title text-base font-bold text-slate-100">{t('modList.sortDone')}</h3>
                <p className="pz-quiet text-xs text-slate-400">
                  {lastSortMoved === 0 ? t('modList.sortNothing') : t('modList.sortMoved', { count: lastSortMoved })}
                </p>
              </div>
            </div>

            {lastSortReasons.length > 0 && (
              <div className="pz-card-flat text-xs text-slate-300 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
                <div className="font-bold text-slate-200 mb-1.5">{t('modList.sortWhy')}</div>
                <ul className="space-y-1 max-h-48 overflow-y-auto pr-1">
                  {lastSortReasons.slice(0, 40).map((r, n) => {
                    const name = (id: string) => mods.find((m) => m.mod_id === id)?.name || id;
                    return (
                      <li key={`${r.mod_id}-${r.other}-${n}`} className="leading-snug">
                        {t(`${simple ? 'simple.' : ''}modList.sortReason.${r.kind}`, { mod: name(r.mod_id), other: name(r.other) })}
                      </li>
                    );
                  })}
                  {lastSortReasons.length > 40 && <li className="text-slate-500">{t('modList.sortWhyMore', { count: lastSortReasons.length - 40 })}</li>}
                </ul>
                {lastSortMoved > lastSortReasons.length && <div className="pz-quiet text-[11px] text-slate-500 mt-1.5">{t('modList.sortRoom')}</div>}
              </div>
            )}

            {simple ? (
              <p className="pz-card-flat text-xs text-slate-300 bg-slate-950/60 p-3.5 rounded-xl border border-slate-800 leading-relaxed">{t('simple.modList.sortRule')}</p>
            ) : (
              <ul className="pz-card-flat text-xs text-slate-300 space-y-2 bg-slate-950/60 p-3.5 rounded-xl border border-slate-800 font-sans leading-relaxed">
                <li dangerouslySetInnerHTML={{ __html: tHtml('modList.sortRule1') }} />
                <li>{t('modList.sortRule2')}</li>
                <li className="text-amber-300">{t('modList.sortRule3')}</li>
              </ul>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-slate-800 gap-4">
              <label className="pz-quiet flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={dontShowNoticeChecked}
                  onChange={(e) => setDontShowNoticeChecked(e.target.checked)}
                  className="rounded bg-slate-950 border-slate-700 text-emerald-500 focus-visible:outline-2 focus-visible:outline-emerald-400 focus-visible:outline-offset-2 w-4 h-4 cursor-pointer"
                />
                <span>{t('modList.dontShowAgain')}</span>
              </label>

              {orderBeforeSort && (
                <button data-tone="neutral"
                  onClick={() => {
                    handleUndoSort();
                    setShowAutoSortNotice(false);
                  }}
                  className="pz-btn px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer shrink-0"
                >
                  {t('modList.undo')}
                </button>
              )}
              <button data-tone="go"
                onClick={() => {
                  if (dontShowNoticeChecked) {
                    localStorage.setItem('pz_hide_autosort_notice', 'true');
                  }
                  setShowAutoSortNotice(false);
                }}
                className="pz-btn pz-btn-primary px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow transition cursor-pointer shrink-0"
              >
                {t('modList.understood')}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
