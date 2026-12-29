import { authorWithEvidence } from '../doctor/useGameplay';
import { LauncherWatch } from './LauncherWatch';
import { GuardianPanel } from './GuardianPanel';
import { GuardianLiveDoctor } from '../guardianLive/LiveView';
import { GuardianScanPanel } from './GuardianScan';
import { pickChoice, SAVED_KEY } from '../builds/gameBuilds';
import { reviewJava } from '../common/javaReview';
import './pilot.css';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { busyAttr, findingAttrs } from '../../theme/stateAttrs';
import { JudgedBuildBar } from '../builds/JudgedBuildBar';
import { judgedShown } from '../builds/judged';
import { ModStar } from '../common/Starred';
import { MenuItem, menuSubjectProps } from '../common/ContextMenu';
import { ArrowRight, ClipboardList, CheckCircle2, Film, Gamepad2, Gauge, GitMerge, HardDrive, HeartPulse, ListChecks, Loader2, MemoryStick, MessageSquare, RefreshCw, Rocket, Server, ShieldCheck, Stethoscope, Timer, Wand2, X } from 'lucide-react';
import { HealthFix, HealthIssue, HealthReport, IssueState, ModInfo, CatalogModSummary, SaveSummary, GameMemory, HuntEstimate, TranslatedErrorCard } from '../../types';
import { STATE_STYLE, UNDO_ACTIONS, dismissShown, fixesShownFor, issueStateOf, scopeOfIssue, SCOPE_CHIP } from '../../utils/issueState';
import { StudioPathsUI } from '../settings/SettingsModule';
import { TauriService } from '../../services/tauri';
import { loadCommunityIndex } from '../../services/communityIndex';
import { playUi } from '../../services/uiSound';
import { applyFix, mayLead } from '../../utils/healthFix';
import { effectKey, fixLabel, issueKey, offeredFixes } from './healthFixes';
import { useHealthFixes } from './useHealthFixes';
import { enableWithRequirements } from '../../utils/planner';
import { healthVerdict } from '../../utils/healthVerdict';
import type { HealthChanges } from '../../utils/healthChanges';
import type { HealthListTarget } from '../../utils/healthList';
import { useServerList } from './useServerList';
import { SECTIONS, SECTION_TABS, useHealthTabs } from './useHealthTabs';
import { DiagSection, ServerLivePanel, RunningLines } from './DiagnosticsPanels';
import { GuidedGoals } from '../doctor/GuidedGoals';
import { doctorConflict } from '../doctor/doctorSnapshot';
import { DoctorHistory } from '../doctor/DoctorHistory';
import { NextStepShows } from './nextStepShown';
import { HuntLive } from './HuntLive';
import { usePlayReport } from './usePlayReport';
import { huntKept } from './huntKept';
import { huntShown } from '../../utils/huntAfterNo';
import { outOfIdeasFrom } from '../../utils/doctor';
import { homeBlocks, homeMode } from '../../utils/diagHome';
import { ProfilePhotos } from './ProfilePhotos';
import { AuditPanel } from './AuditPanel';
import { pickCollectionMods } from '../../utils/collectionPick';
import { certaintyOf } from '../../utils/certainty';
import { useTranslation } from 'react-i18next';
import { useModeText } from '../../hooks/useModeText';
import { issueText, plainIssueText } from '../../i18n/backendText';
import { RichText } from '../common/RichText';
import { tHtml } from '../../i18n/html';
import { GameTimePanel } from './GameTimePanel';
import { FramesPanel } from './FramesPanel';
import { BootTimePanel } from './BootTimePanel';
import { PerformancePanel } from './PerformancePanel';
import { MemoryPanel } from './MemoryPanel';
import { DiskPanel } from './DiskPanel';
import { useUiMode } from '../../hooks/useUiMode';
import { fixShownIn, setUiMode, simpleFindings } from '../../utils/uiMode';
import { YOUR_CALL_CODES, safeFixPlan } from '../../utils/fixAll';
import { Button, Panel } from '../../theme/ui';
import { revealNow, sayNotFound } from '../common/goTo';
import { STATE_TONE, TONE } from '../../theme/ui-browse';
import { ask } from '../common/ask';
import { FoldGroup, useFolds } from '../common/FoldGroup';
import { caseLabels } from './caseLabels';
import { runsBy } from '../../utils/foldGroups';
import { MoreDetails } from '../common/MoreDetails';
import { CycleSection } from '../whatsnew/cycle/CycleSection';
import { AfterStep } from '../whatsnew/cycle/AfterStep';
import { currentStep, progress } from '../whatsnew/cycle/cycle';
import { openCycle as focusCycle } from '../whatsnew/cycle/cycleFocus';
import { useGameBuilds } from '../builds/useGameBuilds';
import { useUpdateCycle } from '../whatsnew/cycle/useUpdateCycle';
import { useDeveloper } from '../../hooks/useDeveloper';
import { useChecks, Check } from '../../services/didItWork';
import { PaperGuard } from './PaperGuard';
import { LuaLimitCard } from './LuaLimitCard';
import { CompanionDogs } from './CompanionDogs';
import { StorageFamily } from './StorageFamily';
import { GROUP_ORDER, STATE_OF_GROUP, diagGroups, foldForced, foldToggled, groupCount, groupFolded, todoCount, DiagGroup, DiagGroups, WaitCard } from '../../utils/diagGroups';
import { modsVerdict, nextStep, openCycle, preReleaseCall, topVerdict } from '../../utils/diagNext';
import { PreReleaseCard } from './PreReleaseCard';
import { bannerState, clock, fixUndo, nextIdeaFor, recentlyFixed, stillReason, stillThere } from '../../utils/fixCheck';
import { DiagVerdict } from './DiagVerdict';
import { NextStepCard, NextStepView } from './NextStepCard';
import { FindingGroups } from './FindingGroups';
import { useCardReview } from './useCardReview';
import { DraftPreview, type Draft } from './DraftPreview';
import { assistantDraft } from './healthDraft';
import { draftWords } from './draftWords';
import { WaitingAuthorCard } from './WaitingAuthorCard';
import { DidItWork } from './DidItWork';
import { PathsMissing } from '../common/PathsMissing';

/** Two mods that cannot run together: in Simple the row offers to switch off either one. */
const PICK_ONE_CODES = new Set(['incompatible', 'community_incompatible']);

interface HealthModuleProps {
  paths: StudioPathsUI;
  mods: ModInfo[];
  /** Latest report from useModHealth (shared with the Mod List and the sidebar badge). */
  report: HealthReport | null;
  checking: boolean;
  /** The step of the check under way (useModHealth): said in words above the page. */
  checkStage?: 'quick' | 'full' | 'scripts' | null;
  onRecheck: () => void;
  onRefreshCards: () => Promise<HealthReport | null>;
  /** When the profile's last full check ended (ms), and what changed since (null: nothing known). */
  checkedAt?: number | null;
  changes?: HealthChanges | null;
  /** Replaces the whole list (order + enabled flags) and persists it. */
  onApplyModList: (mods: ModInfo[]) => void;
  /** Mods were added/removed on disk (compatible copies, patch packages): rescan the list. */
  onModsChanged: () => void;
  /** Opens the Mod Merger on this conflicting file. */
  onOpenMerger: (relativePath: string) => void;
  /** Rebuild a patch package for the list as it is now (the Merger's Update patch). */
  /** Resolves to the package published (the active profile's own when that one was built for another profile), or false. */
  onUpdatePatch?: (packageFolderName: string) => Promise<string | false>;
  /** Opens a Workshop item / a Workshop search in Explore Mods. */
  onOpenInBrowser?: (workshopId: string) => void;
  onSearchInBrowser?: (text: string) => void;
  /** The issue a Mod List chip pointed at: scrolled to and lit up once. */
  focusIssue?: HealthIssue | null;
  onFocusHandled?: () => void;
  /** The active profile's name, for the list selector. */
  profileName?: string | null;
  /** The active profile's id, for its photos. */
  profileId?: string | null;
  /** The installed mods as the game sees them (when Steam last updated each), for the photos. */
  catalog?: CatalogModSummary[];
  /** A tab another screen sends the player to (the header's Doctor and meter, the Doctor's steps). */
  focusTab?: HealthTab | null;
  onFocusTabHandled?: () => void;
  /** The Doctor, shown on the front page. */
  errorCards?: TranslatedErrorCard[];
  /** Opens the Servers screen (to start a server). */
  onGoServers?: () => void;
  /** For the Doctor's chat: show a mod in the Mod List, switch one on or off. */
  onShowInModList?: (modId: string) => void;
  onToggleMod?: (modId: string) => void;
  /** A screen by its guide page's name (profiles, saves, monitor, mod-list, ...). */
  onOpenPage?: (page: string) => void;
}



/**
 * The screen in tabs. The first one is "what to do now": what breaks the game, then what is worth
 * doing, and folded below them what the Studio already fixed and what is only worth knowing. Every
 * row on every tab says one of those four states (`issueStateOf`), the same words the Mod List
 * uses. Conflicts (which mod's file or item wins) and Security keep tabs of their own.
 */
export type HealthTab = 'home' | 'problems' | 'conflicts' | 'security' | 'audit' | 'modtime' | 'performance' | 'memory' | 'boot' | 'frames' | 'disk' | 'server';
/** The tabs that are lists of findings. */
type ListTab = 'problems' | 'conflicts' | 'security';
const isListTab = (tab: HealthTab): tab is ListTab => tab === 'problems' || tab === 'conflicts' || tab === 'security';
const SECTION_ICON: Record<DiagSection | 'home', React.ElementType> = { home: Stethoscope, mods: HeartPulse, game: Gamepad2, server: Server };
const TAB_ICON: Record<HealthTab, React.ElementType> = {
  home: Stethoscope,
  problems: ListChecks,
  conflicts: GitMerge,
  security: ShieldCheck,
  audit: ClipboardList,
  modtime: Timer,
  performance: Gauge,
  memory: MemoryStick,
  boot: Rocket,
  frames: Film,
  disk: HardDrive,
  server: Server,
};
/** Rows of one code that are the same thing for several mods: one card with one button. */
const GROUP_CODES = new Set(['compatible_copy_unneeded', 'compatible_copy', 'workshop_copy_by_hand', 'workshop_copy_stale', 'workshop_copy_kept']);
/** The sections the player folded, by tab and section. */
const COLLAPSED_KEY = 'pz_health_collapsed';


type SectionItem = { kind: 'one'; issue: HealthIssue } | { kind: 'group'; code: string; issues: HealthIssue[] };
/**
 * Which rows are one card: copies across mods by code; a mod's known issues by mod (the index
 * lists one row per broken require, with the same fix).
 */
const groupKey = (i: HealthIssue): string | null =>
  // Java patches of several mods on one class: one card for the shared methods, one for the rest.
  i.code === 'java_patch_overlap' ? `${i.code}|${i.params?.variant === 'class' ? 'class' : 'method'}`
  // A copy a server keeps in use says so on its own row.
  : GROUP_CODES.has(i.code) && !(i.code.startsWith('compatible_copy') && i.params?.variant?.startsWith('server')) ? i.code : i.code === 'community_known_issue' && i.mod_id ? `${i.code}|${i.mod_id}` : null;
const groupItems = (issues: HealthIssue[]): SectionItem[] => {
  const groups = new Map<string, HealthIssue[]>();
  issues.forEach((i) => {
    const key = groupKey(i);
    if (key) groups.set(key, [...(groups.get(key) ?? []), i]);
  });
  const placed = new Set<string>();
  const out: SectionItem[] = [];
  issues.forEach((i) => {
    const key = groupKey(i);
    const group = key ? groups.get(key) : undefined;
    if (key && group && group.length > 1) {
      if (!placed.has(key)) out.push({ kind: 'group', code: i.code, issues: group });
      placed.add(key);
    } else {
      out.push({ kind: 'one', issue: i });
    }
  });
  return out;
};

export const HealthModule: React.FC<HealthModuleProps> = ({ paths, mods, report: profileReport, checking: profileChecking, checkStage: profileStage = null, onRecheck: profileRecheck, onRefreshCards, checkedAt: profileCheckedAt = null, changes: profileChanges = null, onApplyModList, onModsChanged, onOpenMerger, onUpdatePatch, onOpenInBrowser, onSearchInBrowser, focusIssue = null, onFocusHandled, profileName = null, profileId = null, catalog = [], focusTab = null, onFocusTabHandled, errorCards = [], onGoServers, onShowInModList, onToggleMod, onOpenPage }) => {
  const { t, i18n } = useTranslation();
  const { tm } = useModeText();
  const { refreshServerCards, servers, listTarget, setListTarget, serverIds, report, checking, checkStage, onRecheck, serverDiff, serverBusy, writeProfileToServer, takeOffServer } = useServerList({
    t, paths, mods, profileReport, profileChecking, profileStage, profileRecheck, profileName, say: (what) => say(what), nameOf: (id) => nameOf(id),
  });
  const onServer = listTarget.kind === 'server';
  const guardianIds = useMemo(() => mods.filter(m => m.enabled).map(m => m.mod_id), [mods]);
  const diag = useMemo(() => diagGroups(report?.issues ?? []), [report]);
  const checks = useChecks(paths, profileId);
  const cycle = useUpdateCycle(paths, true);
  const builds = useGameBuilds(paths, true, 30000, 3000);
  const playReport = usePlayReport(paths, mods, profileReport, builds.view);
  const selectedBuild = pickChoice(builds.view, localStorage.getItem(SAVED_KEY));
  const playVerdict = useMemo(() => (playReport ? modsVerdict(playReport.issues) : null), [playReport]);
  const dev = useDeveloper();
  const [notNow, setNotNow] = useState<ReadonlySet<string>>(new Set());
  const [doctorOut, setDoctorOut] = useState(false);
  const [huntDone, setHuntDone] = useState<number | null>(huntKept.done);
  const [huntShowing, setHuntShowing] = useState<Check | null>(huntKept.hunt);
  const anyNo = checks.some((c) => c.answer === 'no');
  useEffect(() => {
    if (!anyNo) return;
    let live = true;
    void TauriService.bisectEnded(paths).then((at) => {
      if (!live) return;
      huntKept.setDone(at);
      setHuntDone(at);
    });
    return () => {
      live = false;
    };
  }, [anyNo, paths, checks, mods]);
  const huntMods = useMemo(() => mods.filter((m) => m.enabled), [mods]);
  const huntModsKey = huntMods.map((m) => `${m.mod_id}>${(m.dependencies ?? []).join('+')}`).join('|');
  const [huntEstimate, setHuntEstimate] = useState<HuntEstimate | null>(null);
  useEffect(() => {
    let live = true;
    void TauriService.bisectEstimate(huntMods).then((e) => live && setHuntEstimate(e));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [huntModsKey]);
  const [gameMemory, setGameMemory] = useState<GameMemory | null>(null);
  useEffect(() => {
    let live = true;
    void TauriService.gameMemory(paths).then((m) => live && setGameMemory(m));
    return () => {
      live = false;
    };
  }, [paths, checks]);
  const scope = useMemo(() => profileId ? { id: profileId, name: profileName || profileId, dir: paths.user_zomboid_dir } : undefined, [profileId, profileName, paths.user_zomboid_dir]);
  const huntHandlers = useMemo(() => ({ onShowInModList, onToggleMod, onModsChanged, scope }), [onShowInModList, onToggleMod, onModsChanged, scope]);
  /**
   * Alternatives of one Workshop item switched on together (a profile made from a collection
   * before the Studio picked one of each): the ones to switch off, keeping one per group as a
   * new collection profile would (utils/collectionPick).
   */
  const variantsOn = useMemo(() => {
    const on = mods.filter((m) => m.enabled && m.workshop_id);
    const items = [...new Set(on.map((m) => m.workshop_id as string))];
    return pickCollectionMods(items, on);
  }, [mods]);
  const keepOneVariant = async () => {
    if (!(await ask(t('health.variants.confirm', { count: variantsOn.off.length, list: variantsOn.choices.map((c) => t('app.collection.alternativeLine', { picked: c.picked, left: c.left.join(', ') })).join('\n') })))) return;
    const off = new Set(variantsOn.off);
    onApplyModList(mods.map((m) => (off.has(m.mod_id) ? { ...m, enabled: false } : m)));
    say(t('health.variants.done', { count: off.size }));
  };

  // A Mod List chip points at the profile's issue: its list comes back in front.
  useEffect(() => {
    if (focusIssue) setListTarget({ kind: 'profile' });
  }, [focusIssue, setListTarget]);
  // Opening this screen checks again, and the check lands in steps (the quick one, the full one,
  // the script conflicts), each moving the issues around. Scrolling on every step made the page
  // jump, and waiting for the last one took seconds: it scrolls once, as soon as the issue is on
  // the page (the report shown already has it), and waits for the check only when it is not there yet.
  const scrolledFor = useRef<HealthIssue | null>(null);
  /** The verdict's "Go": the same way to an issue as a Mod List chip. */
  const [ownFocus, setOwnFocus] = useState<HealthIssue | null>(null);
  const target = focusIssue ?? ownFocus;
  /**
   * Simple mode: the mods part is one list of what needs something done, each row with its one
   * button; the other parts' tabs, the worth-doing and nothing-to-do rows are counted, not shown.
   */
  const simple = useUiMode()[0] === 'simple';
  const [simpleCalls, setSimpleCalls] = useState(false);
  /** The row another screen pointed at stays on Simple's list even when it is not to act on. */
  const [simpleKeep, setSimpleKeep] = useState<string | null>(null);
  const focusDone = () => {
    setOwnFocus(null);
    onFocusHandled?.();
  };
  const unlight = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(unlight.current), []);
  useEffect(() => {
    if (!target) {
      scrolledFor.current = null;
      return;
    }
    if (!report || scrolledFor.current === target) return;
    const settle = window.setTimeout(() => {
      const key = issueKey(target);
      const el =
        document.querySelector<HTMLElement>(`[data-issue-key="${CSS.escape(key)}"]`) ??
        document.querySelector<HTMLElement>(`[data-issue-code="${CSS.escape(`${target.code}|${target.mod_id ?? ''}`)}"]`);
      if (!el) {
        // Not on the page yet: the check under way may bring it. Gone once it is done.
        if (checking) return;
        scrolledFor.current = target;
        sayNotFound({});
        focusDone();
        return;
      }
      scrolledFor.current = target;
      const container = el.closest('details');
      if (container) container.open = true;
      revealNow(el);
      window.clearTimeout(unlight.current);
      unlight.current = window.setTimeout(focusDone, 2500);
    }, 250);
    return () => window.clearTimeout(settle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, report, checking]);
  const nameOf = (id: string) => mods.find((m) => m.mod_id === id)?.name ?? id;
  const {
    doneAt, done, setDone, say,
    compatBusy, compatResult, setCompatResult, mergeBusy, mergeResult, setMergeResult,
    mergeFiles, removeCompatibleCopies, adoptCopies, recopyAll,
    markPending, unmarkPending, isPending, noteFixes, authorSuggestion,
    handleFix, handleFixes, undoFix,
  } = useHealthFixes({ paths, mods, report, checking, checks, onServer, profileCheckedAt, nameOf, onRecheck, onModsChanged, onApplyModList, onOpenMerger, onUpdatePatch, onOpenInBrowser, onSearchInBrowser });
  const anyStill = checks.some((c) => c.target.kind === 'fix' && c.recheck === 'still');
  const [saves, setSaves] = useState<SaveSummary[]>([]);
  useEffect(() => {
    if (!anyStill) return;
    let live = true;
    void TauriService.savesOverview(paths).then((o) => live && setSaves(o?.saves ?? []));
    return () => {
      live = false;
    };
  }, [anyStill, paths]);
  /**
   * "Is this up to date?": when the last full check ended, and what changed since that a new one
   * would read (opening Mod Health does not check by itself: a full check reads every mod's files).
   */
  const [nowTick, setNowTick] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const lastAt = onServer ? null : profileCheckedAt;
  const checkedWhen = lastAt
    ? `${new Date(lastAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (${
        nowTick - lastAt < 60000 ? t('health.lastCheck.justNow') : t('health.lastCheck.minutesAgo', { count: Math.round((nowTick - lastAt) / 60000) })
      })`
    : '';
  const changes = onServer ? null : profileChanges;
  const review = useCardReview(onServer ? refreshServerCards : onRefreshCards, checking, listTarget.kind === 'server' ? 'server:' + listTarget.name : 'profile:' + profileId, changes);
  const changesSaid = changes
    ? [
        changes.list && t('health.lastCheck.list'),
        changes.updated.length > 0 && t('health.lastCheck.updated', { count: changes.updated.length }),
        changes.build && t('health.lastCheck.build'),
        changes.played && t('health.lastCheck.played'),
      ]
        .filter(Boolean)
        .join(', ')
    : '';
  const pendingChip = (
    <span className="flex items-center gap-1.5 px-2 py-1 rounded text-[11px] font-bold text-sky-200 border border-sky-800 bg-sky-950/60 shrink-0">
      <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
      {t('health.pendingFix')}
    </span>
  );
  /**
   * Whose problem it is, as a small chip: the mod's (same for everyone), this list's, this PC's,
   * or the player's own mod (one they are making).
   */
  const scopeChip = (code: string, ownMod = false, cls?: HealthIssue['class']) => {
    const scope = scopeOfIssue({ code, own_mod: ownMod, class: cls });
    return scope ? (
      <span className={`shrink-0 text-[9px] font-bold uppercase tracking-wide px-1.5 py-px rounded border ${SCOPE_CHIP[scope]}`} title={t(`health.scope.${scope}.title`)}>
        {t(`health.scope.${scope}.word`)}
      </span>
    ) : null;
  };
  /** How sure the finding is (seen in the log / the game's rule / a suspicion), as a small chip. */
  const certaintyChip = (issue: HealthIssue) => {
    const c = certaintyOf(issue);
    const tone = c === 'seen' ? 'border-red-700/70 text-red-300' : c === 'verified' ? 'border-amber-700/70 text-amber-300' : c === 'rule' ? 'border-line-soft text-ink-3' : 'border-violet-700/60 text-violet-300';
    return (
      <span className={`shrink-0 text-[9px] font-bold uppercase tracking-wide px-1.5 py-px rounded border ${tone}`} title={t(`health.certainty.${c}.title`)}>
        {t(`health.certainty.${c}.word`)}
      </span>
    );
  };
  const checkedIssue = (c: Check) => (report?.issues ?? []).find((i) => issueKey(i) === c.target.extra?.issue_key);
  const nextIdeaOf = (c: Check) => {
    const issue = checkedIssue(c);
    return nextIdeaFor(issue, issue ? fixesOf(issue).fixes : []);
  };
  const nextIdea = (c: Check) => {
    const issue = checkedIssue(c);
    if (issue && nextIdeaOf(c) === 'other_fix') setOwnFocus(issue);
    else onOpenPage?.('monitor');
  };

  /** A finding's words: Simple says the mods by their names alone, Complete as written (names and ids). */
  const shownText = (issue: HealthIssue) => issue.params?.variant === 'server_range' ? issueText(issue) : plainIssueText(issue, nameOf, simple);

  const [draft, setDraft] = useState<Draft | null>(null);
  const words = draftWords(i18n.language);
  const previewForAssistant = (issue: HealthIssue) => {
    const state = issueStateOf(issue);
    const choices = fixesShownFor(state, fixesOf(issue).fixes).map((fix) => labelOf(issue, fix));
    const text = assistantDraft(issue, report, mods, onServer, i18n.language,
      t(`health.state.${state}.title`), t(`health.certainty.${certaintyOf(issue)}.word`), issueText(issue), choices);
    setDraft({ kind: 'assistant', text });
  };
  const previewForAuthor = (modId: string) => setDraft({ kind: 'author', load: async () => authorWithEvidence(paths, modId, await authorSuggestion(modId), t) });
  /** Names and ids a message may mention, set in bold. */
  const modWords = useMemo(() => mods.flatMap((m) => [m.name, m.mod_id]), [mods]);

  /** "Fix all": the safe fixes of the rows on screen (in Simple, only the ones to act on it shows). */
  const handleFixAllSafe = async () => {
    const { enabling, moving, fixes, issues } = fixPlan;
    if (simple) {
      // Simple: one press is enough. A mod switched on brings what it needs in turn (all the way
      // down, each before what needs it), so a second round of "needs a mod that is off" never
      // follows the first.
      let next = enableWithRequirements(mods, fixes.flatMap((f) => (f.action === 'enable_mod' ? [f.mod_id] : [])));
      for (const fix of fixes) if (fix.action === 'move_before') next = applyFix(next, fix) ?? next;
      const wasOn = new Set(mods.filter((m) => m.enabled).map((m) => m.mod_id));
      const turnedOn = next.filter((m) => m.enabled && !wasOn.has(m.mod_id)).length;
      const what = [turnedOn > 0 && t('health.willEnable', { count: turnedOn }), moving > 0 && t('health.willMove', { count: moving })].filter(Boolean);
      if (!(await ask(t('health.confirmFixAll', { what: what.join(t('health.and')) })))) return;
      markPending(issues);
      onApplyModList(next);
      // Remembered: each switch-on that left the mod on and each move made.
      const on = new Set(next.filter((m) => m.enabled).map((m) => m.mod_id));
      say(t('health.changesMade', { count: turnedOn + moving }));
      noteFixes(fixes.filter((f) => (f.action === 'enable_mod' ? on.has(f.mod_id) && !wasOn.has(f.mod_id) : f.action === 'move_before')), issues);
      if (turnedOn + moving > 0) playUi('stinger-win');
      return;
    }
    const parts = [enabling > 0 && t('health.willEnable', { count: enabling }), moving > 0 && t('health.willMove', { count: moving })].filter(Boolean);
    if (!(await ask(t('health.confirmFixAll', { what: parts.join(t('health.and')) })))) return;
    if (handleFixes(fixes, issues) > 0) playUi('stinger-win');
  };

  // Kept apart from the list fixes: merging rewrites the mod list on its own (enables the package).
  const mergeablePaths = useMemo(() => {
    if (!report) return [] as string[];
    const all = report.issues.flatMap((i) => i.fixes.flatMap((f) => (f.action === 'merge_files' ? f.relative_paths : [])));
    return Array.from(new Set(all));
  }, [report]);

  const tabOf = (i: HealthIssue): ListTab =>
    i.code.startsWith('security_') ? 'security' : doctorConflict(i) ? 'conflicts' : 'problems';
  const byTab = useMemo(() => {
    const out: Record<ListTab, HealthIssue[]> = { problems: [], conflicts: [], security: [] };
    diag.shown.forEach((i) => out[tabOf(i)].push(i));
    return out;
  }, [diag]);
  const { tab, setTab, section, pickTab, openSection } = useHealthTabs({ focusTab, onFocusTabHandled, simple });
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '{}') as Record<string, boolean>;
    } catch {
      return {};
    }
  });
  /** What the Studio already fixed and what is only worth knowing start folded: nothing to do there. */
  const kindFolds = useFolds('pz_health_kind_folds');
  const kindLabel = (code: string) => t(`modList.health.labels.${code}`, { defaultValue: code.replace(/_/g, ' ') });
  const isFolded = (key: string, group: DiagGroup) => (foldForced(simple, simpleCalls, group) ? false : groupFolded(collapsed, key, group, dev));
  const toggleFold = (key: string, group: DiagGroup) => {
    const forced = foldForced(simple, simpleCalls, group);
    setCollapsed((prev) => {
      const next = foldToggled(prev, key, group, dev, forced);
      if (!next) return prev;
      try {
        localStorage.setItem(COLLAPSED_KEY, JSON.stringify(next));
      } catch {
        // only a convenience
      }
      return next;
    });
  };
  // A Mod List chip points at one issue: its tab first, and its section open, so the row is there
  // to scroll to (not saved: the player's own folding stays as it was).
  useEffect(() => {
    if (!target) return;
    const focusTab = simple ? 'problems' : tabOf(target);
    if (simple) setSimpleKeep(issueKey(target));
    setTab(focusTab);
    kindFolds.reveal(`${focusTab}:${issueStateOf(target)}:${target.code}`);
    setCollapsed((prev) => ({ ...prev, [`${focusTab}:${issueStateOf(target)}`]: false }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  /** The whole list in one line, and the one thing to do now. */
  const verdict = useMemo(() => (report ? healthVerdict(diag.shown) : null), [report, diag]);
  /** What wants something done on a tab: the rows that act or are worth acting on. */
  const toDo = (issues: HealthIssue[]) => issues.filter((i) => ['act', 'recommended'].includes(issueStateOf(i)));
  const actCount = (issues: HealthIssue[]) => issues.filter((i) => issueStateOf(i) === 'act').length;
  const tabCount: Partial<Record<HealthTab, number>> = {
    problems: todoCount(byTab.problems),
    conflicts: todoCount(byTab.conflicts),
    security: todoCount(byTab.security),
  };

  /**
   * The rows of the tab in front, in sections by state, most pressing first: act, worth doing,
   * worth knowing, already fixed by the Studio. The same four on every tab.
   */
  const simpleList = useMemo(() => simpleFindings(diag.shown, simpleKeep, issueKey), [diag, simpleKeep]);
  /** What "Fix N problems automatically" counts and applies: in Simple only the rows it shows, never the hidden optional ones. */
  const fixPlan = useMemo(() => {
    const shown = new Set(simpleList.shown);
    return safeFixPlan(diag.shown, simple ? (i) => shown.has(i) : undefined);
  }, [diag, simple, simpleList]);
  const sections = useMemo(() => ({
    problems: { ...diagGroups(byTab.problems), waits: diag.waits },
    conflicts: diagGroups(byTab.conflicts),
    security: diagGroups(byTab.security),
  }), [byTab, diag.waits]);
  const [destination, setDestination] = useState<DiagGroup | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const jump = (id: ListTab, group: DiagGroup) => {
    setCollapsed(prev => ({ ...prev, [id + ':' + STATE_OF_GROUP[group]]: false }));
    setDestination(group);
    pickTab(id);
  };
  useEffect(() => {
    if (!destination || !isListTab(tab)) return;
    const frame = requestAnimationFrame(() => {
      const node = listRef.current?.querySelector<HTMLElement>('[data-group="' + destination + '"]');
      if (node) revealNow(node);
      node?.querySelector('button')?.focus({ preventScroll: true });
      setDestination(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [destination, tab]);
  const listGroups = useMemo(() => {
    if (!isListTab(tab)) return null;
    return simple ? diagGroups(simpleList.shown) : sections[tab];
  }, [sections, tab, simple, simpleList]);

  const fixesOf = (issue: HealthIssue) => offeredFixes(issue, mods, listTarget);
  const labelOf = (issue: HealthIssue, fix: HealthFix) =>
    YOUR_CALL_CODES.has(issue.code) && fix.action === 'move_before' ? t('health.useVersionInstead', { name: nameOf(fix.before) })
      : fix.action === 'replace_in_list' && nameOf(fix.mod_id) !== fix.mod_id ? t('health.fix.replaceNamed', { name: nameOf(fix.mod_id) })
      : issue.code === 'zb_excluded' && fix.action === 'disable_mod' && issue.fixes.length > 1 ? t('health.fix.offWithUsers', { name: nameOf(fix.mod_id), count: issue.fixes.length - 1 })
      : fix.action === 'enable_mod' ? t('health.fix.enable', { id: nameOf(fix.mod_id) })
      : fix.action === 'disable_mod' ? t('health.fix.disable', { id: nameOf(fix.mod_id) })
      : fix.action === 'move_before' ? t('health.fix.moveBefore', { id: nameOf(fix.mod_id), before: nameOf(fix.before) })
      : simple && fix.action === 'make_compatible_copy' ? tm('health.fix.makeCopy')
      : fixLabel(fix);

  /**
   * One row: the state in words, the mod, what is going on, what the first button changes (said
   * before it is pressed) and the buttons. On a row the Studio already fixed, a button only undoes
   * what it did: quiet, and called so.
   */
  const renderIssue = (issue: HealthIssue, state: IssueState, key: string) => {
    const style = STATE_STYLE[state];
    const Icon = style.icon;
    const { applicable, enableThenMove, fixes: everyFix } = fixesOf(issue);
    // Simple has no Merger: when choosing there is the main fix, the row says so in words and the
    // button stays in Complete, so it never leads to a screen Simple does not show.
    const mergerMain = simple && everyFix[0]?.action === 'open_in_merger';
    const allFixes = simple ? everyFix.filter((f) => fixShownIn('simple', f)) : everyFix;
    const undoOnly = state === 'handled' || state === 'info';
    // On a mod the player is making, "switch it off" is never the thing to do first: it stays, quiet.
    const primary = allFixes.find((f) => !(undoOnly && UNDO_ACTIONS.has(f.action)) && mayLead(issue, f));
    // Two mods that do not go together: which one stays is the player's call, so Simple offers
    // both "switch off" buttons. Anything else: the one button (the first fix); the others are in Complete.
    const pickOne = simple && PICK_ONE_CODES.has(issue.code) && allFixes.filter((f) => f.action === 'disable_mod').length > 1;
    // A row whose fix is not "switch it off" (subscribe, make a copy) keeps that way out beside it:
    // a beginner may rather not use the mod than fix it.
    const offInstead = simple && !pickOne && primary && primary.action !== 'disable_mod' && !issue.own_mod
      ? allFixes.find((f) => f.action === 'disable_mod' && f.mod_id === issue.mod_id)
      : undefined;
    const fixes = fixesShownFor(state, simple ? (pickOne ? allFixes.filter((f) => f.action === 'disable_mod') : primary ? [primary, ...(offInstead ? [offInstead] : [])] : allFixes.slice(0, 1)) : allFixes);
    return (
      <div
        key={key}
        data-issue-key={issueKey(issue)}
        data-issue-code={`${issue.code}|${issue.mod_id ?? ''}`}
        {...findingAttrs([issue], state)}
        {...menuSubjectProps('card', issue.mod_id ? nameOf(issue.mod_id) : t(`health.state.${state}.word`), (): MenuItem[] => [
          // The row's own buttons, the same words and the same doing; then the mod and the text for an assistant.
          ...(isPending(issue) ? [] : fixes.map((fix, i): MenuItem => ({
            label: undoOnly && UNDO_ACTIONS.has(fix.action) ? t('health.undoPrefix', { what: labelOf(issue, fix) }) : labelOf(issue, fix),
            title: t(effectKey(fix)),
            icon: i === 0 ? Wand2 : undefined,
            tone: i === 0 && !(undoOnly && UNDO_ACTIONS.has(fix.action)) ? 'go' : undefined,
            disabled: fix.action === 'merge_files' && mergeBusy,
            onSelect: () => (enableThenMove ? handleFixes(applicable, [issue]) : handleFix(fix, issue)),
          }))),
          ...(issue.mod_id && onShowInModList ? [{ label: t('modItem.showInModList'), icon: ListChecks, separatorBefore: true, onSelect: () => onShowInModList(issue.mod_id!) }] : []),
          ...(!simple ? [{ label: t('assistant.copy'), icon: MessageSquare, onSelect: () => previewForAssistant(issue) }] : []),
        ])}
        className={`group/row pz-card pz-card-s ${STATE_TONE[state]} flex items-start gap-3 p-3 border ${style.card} ${isPending(issue) ? 'opacity-60' : ''}`}
      >
        <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${style.iconColor}`} aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className={`pz-label pz-stamp-s shrink-0 text-[10px] font-bold uppercase tracking-wide ${style.label}`}>{t(`health.state.${state}.word`)}</span>
            {!simple && scopeChip(issue.code, issue.own_mod, issue.class)}
            {!simple && certaintyChip(issue)}
            {issue.mod_id && (
              <span className="pz-row-name text-[13px] font-bold text-slate-100 truncate" title={simple ? undefined : issue.mod_id}>
                {nameOf(issue.mod_id)}
              </span>
            )}
            <span className={`pz-row-problem text-[12px] font-semibold ${state === 'info' ? 'text-slate-300' : 'text-amber-200'} truncate shrink-0 max-w-[45%]`}>{kindLabel(issue.params?.variant === 'server_range' ? 'workshop_copy_stale' : issue.code)}</span>
            {(() => {
              const m = issue.mod_id && !issue.mod_id.startsWith('Z_PZModStudio_') ? mods.find((x) => x.mod_id === issue.mod_id && !x.not_installed) : undefined;
              return m ? <ModStar userZomboidDir={paths.user_zomboid_dir} mod={m} /> : null;
            })()}
          </div>
          <RichText text={shownText(issue)} mods={modWords} foldAt={200} className="text-xs text-slate-300 leading-relaxed" />
          {issue.params?.variant === 'server_range' && <MoreDetails>{[...new Set(report?.issues.filter(i => i.code === 'dependency_unavailable' && i.params?.culprit === issue.params?.mod).map(i => nameOf(i.mod_id ?? '')))].join(', ')}</MoreDetails>}
          {!simple && issueText(issue) !== shownText(issue) && <MoreDetails>{issueText(issue)}</MoreDetails>}
          {(() => {
            const still = isPending(issue) ? null : stillThere(checks, issueKey(issue));
            const undo = still && fixUndo(still);
            const why = still && stillReason(still, saves, certaintyOf(issue) === 'seen');
            return still ? (
              <div data-object="still-there" className="pz-body flex flex-wrap items-center gap-2 mt-1 text-[11px] text-amber-200">
                <span>
                  {t('diag.check.still', { time: clock(still.checked_at) })}{' '}
                  {why?.kind === 'gameOpen' ? t('diag.check.stillGameOpen') : why?.kind === 'saveList' ? t('diag.check.stillSave', { save: why.save }) : t(fixes.length > 1 ? 'diag.check.tryNext' : 'diag.check.tryDoctor')}
                </span>
                {undo && (
                  <button type="button" data-tone="neutral" onClick={() => undoFix(undo)} className="pz-btn pz-pill-s px-2 py-0.5 rounded text-[11px] text-slate-100 border border-slate-700 hover:bg-slate-800 cursor-pointer">
                    {t('diag.check.undo')}
                  </button>
                )}
              </div>
            ) : null;
          })()}
          {primary && fixes.includes(primary) && !isPending(issue) && (
            <div className="pz-quiet flex items-start gap-1.5 mt-1 text-[11px] text-slate-400">
              <ArrowRight className="w-3 h-3 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{pickOne ? t('simple.health.pickOne') : tm(effectKey(primary))}</span>
            </div>
          )}
          {mergerMain && (
            <div className="pz-quiet flex items-start gap-1.5 mt-1 text-[11px] text-slate-400">
              <ArrowRight className="w-3 h-3 mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                {t('simple.health.mergerExplain')}{' '}
                <button type="button" onClick={() => setUiMode('advanced')} className="text-sky-300 hover:text-sky-200 underline cursor-pointer">
                  {t('simple.health.mergerInComplete')}
                </button>
              </span>
            </div>
          )}
          {!simple && <div className="pz-row-more flex items-center gap-2 mt-0.5 opacity-0 group-hover/row:opacity-100 focus-within:opacity-100 transition-opacity">
            {dev && <span className="pz-mono text-[10px] font-mono text-slate-500">{issue.code}</span>}
            <button
              type="button"
              onClick={() => previewForAssistant(issue)}
              className="flex items-center gap-1 text-[10px] text-slate-500 hover:text-slate-200 cursor-pointer"
              title={words.open}
            >
              <MessageSquare className="w-3 h-3" aria-hidden="true" /> {t('assistant.copy')}
            </button>
            {issue.code === 'compatible_copy' && issue.mod_id && !issue.own_mod && (
              <button type="button" title={words.author} className="text-[10px] text-info-300 hover:text-ink-1 cursor-pointer"
                onClick={() => previewForAuthor(issue.mod_id!)}>
                {t('health.authorNote.button')}
              </button>
            )}
          </div>}
          {!simple && issue.details && issue.details.length > 0 && (
            <details className="mt-1.5">
              <summary className="text-[11px] text-sky-300 cursor-pointer select-none">{t('health.byFile', { count: issue.details.length })}</summary>
              <div className="mt-1.5 flex flex-col gap-1.5">
                {issue.details.map((d) => (
                  <div key={`${d.mod_id}:${d.file}`} className="rounded border border-slate-800 bg-slate-950/60 px-2 py-1.5">
                    <div className="pz-body text-[11px] text-slate-300">
                      <b className="text-slate-100">{d.mod_name}</b> <span className="font-mono text-slate-400">{d.file}</span>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {d.declares.map((thing) => (
                        <button
                          key={thing.definition}
                          type="button"
                          onClick={() => onOpenMerger(thing.merged_path)}
                          title={`${thing.definition}: ${thing.state === 'merged' ? t('health.thingMerged') : thing.state === 'stale' ? t('health.thingStale') : t('health.thingPending')}${t('health.thingClick')}`}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                            thing.state === 'merged'
                              ? 'border-emerald-800 text-emerald-300 bg-emerald-950/40'
                              : thing.state === 'stale'
                              ? 'border-amber-800 text-amber-300 bg-amber-950/40'
                              : 'border-slate-700 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {thing.definition}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
        {onServer && issue.code === 'missing_mod' && issue.mod_id && (
          <button data-tone="go"
            type="button"
            onClick={() => takeOffServer(issue.mod_id!)}
            disabled={serverBusy}
            className="pz-btn pz-btn-primary pz-go-s shrink-0 px-2 py-1 rounded text-[11px] font-bold bg-sky-700 hover:bg-sky-600 text-white border border-sky-600 cursor-pointer disabled:opacity-60"
          >
            {t('health.list.takeOff')}
          </button>
        )}
        {isPending(issue) ? (
          pendingChip
        ) : fixes.length > 0 && (
          <div className="flex flex-wrap justify-end gap-1.5 shrink-0 max-w-[45%]">
            {fixes.map((fix, i) => {
              const quiet = undoOnly && UNDO_ACTIONS.has(fix.action);
              return (
                <button data-tone={!quiet && fix === primary && (state === 'act' || state === 'recommended') ? 'go' : 'neutral'}
                  key={i}
                  type="button"
                  onClick={() => (enableThenMove ? handleFixes(applicable, [issue]) : handleFix(fix, issue))}
                  disabled={fix.action === 'merge_files' && mergeBusy}
                  title={t(effectKey(fix))}
                  className={
                    quiet
                      ? 'px-2 py-1 rounded text-[11px] text-slate-400 hover:text-slate-200 border border-slate-700/70 hover:bg-slate-800/60 cursor-pointer'
                      : fix === primary && (state === 'act' || state === 'recommended')
                      ? 'pz-btn pz-btn-primary pz-go-s px-2 py-1 rounded text-[11px] font-bold bg-sky-700 hover:bg-sky-600 text-white border border-sky-600 cursor-pointer'
                      : 'pz-btn pz-pill-s px-2 py-1 rounded text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 cursor-pointer'
                  }
                >
                  {quiet ? t('health.undoPrefix', { what: labelOf(issue, fix) }) : labelOf(issue, fix)}
                </button>
              );
            })}
          </div>
        )}
        {review.findings([issue])}
      </div>
    );
  };

  /**
   * Several rows of one code that are the same thing for several mods: one card with their names
   * and one button for all (copies the originals no longer need), or the list with an undo each
   * (copies the Studio keeps running).
   */
  const renderGroup = (code: string, issues: HealthIssue[], state: IssueState, key: string) => {
    const style = STATE_STYLE[state];
    const Icon = style.icon;
    if (code === 'community_known_issue') {
      // One mod's known issues: what each one is, with its own "no longer happens", and the fix
      // they share once (a compatible copy fixes them all).
      const shared: HealthFix[] = [];
      issues.forEach((i) =>
        fixesOf(i).fixes.forEach((f) => {
          if (f.action !== 'dismiss_known_issue' && !shared.some((s) => JSON.stringify(s) === JSON.stringify(f))) shared.push(f);
        })
      );
      const modId = issues[0].mod_id ?? '';
      const groupFixes = fixesShownFor(state, shared);
      return (
        <div
          key={key}
          {...findingAttrs(issues, state)}
          className={`pz-card pz-card-s ${STATE_TONE[state]} flex items-start gap-3 p-3 border ${style.card}`}
        >
          <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${style.iconColor}`} aria-hidden="true" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className={`pz-label pz-stamp-s shrink-0 text-[10px] font-bold uppercase tracking-wide ${style.label}`}>{t(`health.state.${state}.word`)}</span>
              {scopeChip(code, issues.every((i) => i.own_mod), issues[0]?.class)}
              <span className="text-[12.5px] font-bold text-slate-100 truncate">{nameOf(modId)}</span>
            </div>
            <div className="pz-body text-xs text-slate-300">{t('health.group.community_known_issue.title', { count: issues.length })}</div>
            <ul className="mt-1 flex flex-col gap-1">
              {issues.map((i, n) => {
                const dismiss = dismissShown(issueStateOf(i), i.fixes);
                return (
                  <li key={n} data-issue-key={issueKey(i)} data-issue-code={`${i.code}|${i.mod_id ?? ''}`} className="flex items-start justify-between gap-2 rounded border border-slate-800/80 bg-slate-950/40 px-2 py-1">
                    <RichText text={shownText(i)} mods={modWords} foldAt={200} className="text-[11px] text-slate-300 leading-relaxed min-w-0" />
                    {isPending(i) ? (
                      pendingChip
                    ) : dismiss && (
                      <button
                        type="button"
                        onClick={() => handleFix(dismiss, i)}
                        title={t(effectKey(dismiss))}
                        className="px-2 py-0.5 rounded text-[10px] text-slate-400 hover:text-slate-200 border border-slate-700/70 hover:bg-slate-800/60 cursor-pointer shrink-0"
                      >
                        {fixLabel(dismiss)}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            {groupFixes[0] && (
              <div className="pz-quiet flex items-start gap-1.5 mt-1 text-[11px] text-slate-400">
                <ArrowRight className="w-3 h-3 mt-0.5 shrink-0" aria-hidden="true" />
                <span>{t(effectKey(groupFixes[0]))}</span>
              </div>
            )}
          </div>
          {issues.some(isPending) ? (
            pendingChip
          ) : groupFixes.length > 0 && (
            <div className="flex flex-wrap justify-end gap-1.5 shrink-0 max-w-[45%]">
              {groupFixes.map((fix, n) => (
                <button data-tone={n === 0 ? 'go' : 'neutral'}
                  key={n}
                  type="button"
                  onClick={() => handleFix(fix, issues[0])}
                  title={t(effectKey(fix))}
                  className={
                    n === 0
                      ? 'pz-btn pz-btn-primary pz-go-s px-2 py-1 rounded text-[11px] font-bold bg-sky-700 hover:bg-sky-600 text-white border border-sky-600 cursor-pointer'
                      : 'pz-btn pz-pill-s px-2 py-1 rounded text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 cursor-pointer'
                  }
                >
                  {labelOf(issues[0], fix)}
                </button>
              ))}
            </div>
          )}
          {review.findings(issues)}
        </div>
      );
    }
    if (code === 'java_patch_overlap') {
      // Where the Java of several mods changes the same class of the game: what each row says,
      // folded, under one sentence that says what an overlap is and is not.
      const kind = issues[0].params?.variant === 'class' ? 'class' : 'method';
      return (
        <div key={key} {...findingAttrs(issues, state)} className={`pz-card pz-card-s ${STATE_TONE[state]} flex items-start gap-3 p-3 border ${style.card}`}>
          <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${style.iconColor}`} aria-hidden="true" />
          <div className="flex-1 min-w-0">
            <span className={`pz-label pz-stamp-s inline-block text-[10px] font-bold uppercase tracking-wide ${style.label}`}>{t(`health.state.${state}.word`)}</span> {scopeChip(code)}
            <div className="text-[12.5px] font-bold text-slate-100">{t(`health.group.java_patch_overlap.${kind}Title`, { count: issues.length })}</div>
            <div className="pz-body text-xs text-slate-300 leading-relaxed">{t(`health.group.java_patch_overlap.${kind}Body`)}</div>
            <details className="mt-1.5">
              <summary className="text-[11px] text-sky-300 hover:text-sky-200 cursor-pointer select-none">{t('health.group.java_patch_overlap.show', { count: issues.length })}</summary>
              <ul className="mt-1.5 flex flex-col gap-1">
                {issues.map((i, n) => (
                  <li key={n} data-issue-key={issueKey(i)} data-issue-code={`${i.code}|${i.mod_id ?? ''}`} className="rounded border border-slate-800/80 bg-slate-950/40 px-2 py-1">
                    <div className="text-[11px] font-mono text-slate-200 break-all">
                      {i.params?.class}
                      {i.params?.methods ? <span className="text-slate-400"> · {i.params.methods}</span> : null}
                    </div>
                    <div className="pz-quiet text-[11px] text-slate-400 leading-relaxed">
                      {kind === 'class' ? i.params?.detail : i.params?.mods}
                      {i.params?.replaceKey ? t('backendText.fragments.java_patch_replace') : ''}
                      {i.params?.byCodeKey ? t('backendText.fragments.java_patch_by_code') : ''}
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          </div>
          {review.findings(issues)}
        </div>
      );
    }
    // The one action the whole card takes, on every mod in it: the copies the originals no longer
    // need go, the copies made by hand are kept by the Studio, the outgrown ones copied again.
    const bulkAction: HealthFix['action'] | null =
      code === 'compatible_copy_unneeded' ? 'remove_compatible_copy' : code === 'workshop_copy_by_hand' ? 'adopt_workshop_copy' : code === 'workshop_copy_stale' ? 'recopy_workshop' : null;
    const bulkFixes = bulkAction ? issues.flatMap((i) => i.fixes.filter((f) => f.action === bulkAction)) : [];
    const folders = bulkFixes.flatMap((f) => (f.action === 'remove_compatible_copy' || f.action === 'adopt_workshop_copy' ? [f.folder] : []));
    const runBulk = () => {
      // Remembered for the rows whose copy really went, was kept or was copied again.
      const remember = (done: string[] | null) => {
        if (done === null) return unmarkPending(issues);
        const of = (f: HealthFix) => (f.action === 'recopy_workshop' ? f.mod_id : f.action === 'remove_compatible_copy' || f.action === 'adopt_workshop_copy' ? f.folder : '');
        noteFixes(bulkFixes.filter((f) => done.includes(of(f))), issues);
      };
      if (bulkAction === 'remove_compatible_copy') void removeCompatibleCopies(folders, () => markPending(issues)).then(remember);
      else {
        markPending(issues);
        if (bulkAction === 'adopt_workshop_copy') void adoptCopies(folders).then(remember);
        else if (bulkAction === 'recopy_workshop') void recopyAll(bulkFixes.flatMap((f) => (f.action === 'recopy_workshop' ? [f.mod_id] : []))).then(remember);
      }
    };
    const firstFix = bulkFixes[0];
    const bulk = bulkAction !== null;
    const [, cases, show, hide] = caseLabels(i18n.language);
    return (
      <div
        key={key}
        {...findingAttrs(issues, state)}
        className={`pz-card pz-card-s ${STATE_TONE[state]} flex items-start gap-3 p-3 border ${style.card}`}
      >
        <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${style.iconColor}`} aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <span className={`pz-label pz-stamp-s inline-block text-[10px] font-bold uppercase tracking-wide ${style.label}`}>{t(`health.state.${state}.word`)}</span> {scopeChip(code)}
          <div className="text-[12.5px] font-bold text-slate-100">{t(`health.group.${code}.title`, { count: issues.length })}</div>
          <div className="pz-body text-xs text-slate-300 leading-relaxed">{t(`health.group.${code}.body`)}</div>
          <details className="group/cases mt-1.5">
            <summary className="text-xs text-info-300 cursor-pointer">
              <span className="group-open/cases:hidden">{show}</span><span className="hidden group-open/cases:inline">{hide}</span> · {cases} {issues.length}
            </summary>
          {bulk ? (
            <>
              <ul className="mt-1.5 flex flex-col gap-1">
                {issues.map((i, n) => (
                  <li key={n} data-issue-key={issueKey(i)} data-issue-code={`${i.code}|${i.mod_id ?? ''}`} className="pz-body text-xs text-ink-2 border-b border-line-soft px-1 py-1 break-words">{nameOf(i.mod_id ?? '')}</li>
                ))}
              </ul>
              {(() => {
                const servers = Array.from(new Set(issues.flatMap((i) => (i.params?.servers ? i.params.servers.split(', ') : []))));
                return servers.length > 0 ? <div className="text-[11px] text-amber-200/90 mt-1">{t('health.group.usedByServers', { servers: servers.join(', ') })}</div> : null;
              })()}
            </>
          ) : (
            <ul className="mt-1.5 flex flex-col gap-1">
              {issues.map((i, n) => {
                const fix = i.fixes.find((f) => f.action === 'remove_compatible_copy');
                return (
                  <li
                    key={`${i.mod_id}-${n}`}
                    data-issue-key={issueKey(i)}
                    data-issue-code={`${i.code}|${i.mod_id ?? ''}`}
                    className={`pz-body flex items-center justify-between gap-2 text-xs text-slate-200 rounded px-1`}
                  >
                    <span className="truncate">{nameOf(i.mod_id ?? '')}</span>
                    {i.code === 'compatible_copy' && i.mod_id && !i.own_mod && (
                      <button
                        type="button"
                        onClick={() => previewForAuthor(i.mod_id!)}
                        title={words.author}
                        className="ml-auto px-2 py-0.5 rounded text-[10px] text-sky-300 hover:text-sky-100 border border-sky-800/70 hover:bg-sky-900/40 cursor-pointer shrink-0"
                      >
                        {t('health.authorNote.button')}
                      </button>
                    )}
                    {isPending(i) ? (
                      pendingChip
                    ) : fix && (
                      <button
                        type="button"
                        onClick={() => handleFix(fix, i)}
                        title={t(effectKey(fix))}
                        className="px-2 py-0.5 rounded text-[10px] text-slate-400 hover:text-slate-200 border border-slate-700/70 hover:bg-slate-800/60 cursor-pointer shrink-0"
                      >
                        {t('health.undoPrefix', { what: fixLabel(fix) })}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          </details>
          {bulk && firstFix && (
            <div className="pz-quiet flex items-start gap-1.5 mt-1 text-[11px] text-slate-400">
              <ArrowRight className="w-3 h-3 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{t(effectKey(firstFix))}</span>
            </div>
          )}
        </div>
        {bulk && bulkFixes.length > 0 && (
          <button data-tone="go"
            type="button"
            onClick={runBulk}
            disabled={compatBusy}
            aria-busy={compatBusy || undefined}
            title={firstFix ? t(effectKey(firstFix)) : undefined}
            className="pz-btn pz-btn-primary pz-go-s flex items-center gap-1.5 px-2 py-1 rounded text-[11px] font-bold bg-sky-700 hover:bg-sky-600 text-white border border-sky-600 cursor-pointer shrink-0 disabled:opacity-60"
          >
            {compatBusy && <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />}
            {t(`health.group.${code}.button`, { count: bulkFixes.length })}
          </button>
        )}
        {review.findings(issues)}
      </div>
    );
  };

  const findingRows = (issues: HealthIssue[]) => runsBy(groupItems(issues), (item) => (item.kind === 'one' ? item.issue.code : null));
  const renderRows = (issues: HealthIssue[], state: IssueState, key: string) =>
    findingRows(issues).map((run, idx) => {
      const one = (item: SectionItem, n: number) =>
        item.kind === 'group' ? renderGroup(item.code, item.issues, state, `${item.code}-${n}`) : renderIssue(item.issue, state, `${item.issue.code}-${item.issue.mod_id}-${n}`);
      if (run.kind === 'one') return one(run.item, idx);
      const id = `${key}:${run.key}`;
      const names = run.items.flatMap((i) => (i.kind === 'one' && i.issue.mod_id ? [nameOf(i.issue.mod_id)] : []));
      return (
        <FoldGroup key={id} title={kindLabel(run.key)} count={run.items.length} names={names.slice(0, 6)} folded={kindFolds.folded(id, true)} onToggle={() => kindFolds.toggle(id, true)} className="pl-3 border-l-2 border-slate-700/60">
          {run.items.map((item, n) => one(item, idx * 1000 + n))}
        </FoldGroup>
      );
    });
  const fixedNow = recentlyFixed(checks, nowTick).filter((c) => (report?.issues ?? []).every((i) => issueKey(i) !== c.target.extra?.issue_key));
  const categories = ['problems', 'conflicts', 'security'] as const;
  const casesFor = (id: ListTab, g: DiagGroup) => groupCount(sections[id], g) + (id === 'problems' && g === 'handled' ? fixedNow.length : 0);
  const groupProps = (scope: string, data: DiagGroups, only?: DiagGroup[]) => ({
    scope,
    data,
    only,
    countRows: (issues: HealthIssue[]) => findingRows(issues).length,
    renderItems: renderRows,
    renderWait: (w: WaitCard) => <WaitingAuthorCard paths={paths} wait={w} nameOf={nameOf} profileId={profileId} catalog={catalog} recheck={review.findings([w.culprit, ...w.dependents])} />,
    calls: scope === 'home' && preCall ? [<PreReleaseCard key={preCall.cycle.key} call={preCall} recheck={review.button('cycle', async () => {
      const next = await cycle.read();
      if (!next) return 'failed';
      const call = preReleaseCall(next);
      return !call ? 'gone' : call.cycle.key === preCall.cycle.key && call.notReady === preCall.notReady ? 'same' : 'updated';
    })} onOpenSteps={() => showCycles(preCall.cycle.key)} />] : [],
    fixed: scope === 'problems' || scope === 'home' ? fixedNow : [],
    fixedLabel: (c: Check) => `${nameOf(c.target.extra?.about ?? c.target.mod_id)}: ${kindLabel(c.target.code)}`,
    onUndo: undoFix,
    fixSafe: (scope === 'problems' || scope === 'home') && !onServer && fixPlan.fixes.length > 0
      ? { count: fixPlan.issues.length, label: t(simple ? 'simple.health.fixAll' : 'diag.fixSafe', { count: fixPlan.issues.length }), title: simple ? t('simple.health.fixAllTitle') : t('health.fixAllTitle'), onClick: () => void handleFixAllSafe() }
      : null,
    isFolded,
    onToggle: toggleFold,
  });

  const cycleNow = openCycle(cycle.view);
  const preCall = preReleaseCall(cycle.view);
  const homeOptional = groupCount(diag, 'yourCall') + (preCall ? 1 : 0);
  const homeNothing = groupCount(diag, 'goodToKnow') + groupCount(diag, 'handled');
  const top = topVerdict(playVerdict, cycleNow, profileChecking);
  const storedOutOfIdeas = outOfIdeasFrom(checks, { issues: profileReport?.issues ?? [], cards: errorCards, outOfMemory: gameMemory?.out_of_memory.length ?? 0, windowsLow: gameMemory?.windows_low_memory.length ?? 0 });
  const hunt = huntShown(checks, { otherFix: (c) => nextIdeaOf(c) === 'other_fix', doctorOutOfIdeas: doctorOut || storedOutOfIdeas, huntDoneFrom: huntDone }, huntEstimate != null, huntShowing);
  const step = nextStep(cycleNow, diag.groups.doNow, notNow, issueKey, hunt);
  const huntStepNow = step?.kind === 'hunt' ? step.check : null;
  useEffect(() => {
    huntKept.setHunt(huntStepNow);
    setHuntShowing(huntStepNow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [huntStepNow?.id]);
  const nextShows = { act: step?.kind === 'issue', hunt: step?.kind === 'hunt', onOutOfIdeas: setDoctorOut };
  const showCycles = (key: string) => {
    pickTab('home');
    focusCycle(key);
  };
  const stepView: NextStepView | null = (() => {
    if (!step) return null;
    if (step.kind === 'cycle') {
      const now = currentStep(step.cycle);
      return {
        key: step.key,
        counter: t('whatsNew.cycle.progress', progress(step.cycle)),
        title: t(`whatsNew.cycle.step.${step.stepId}`),
        body: t('diag.next.cycleHere', { version: step.cycle.version ?? '' }),
        live: now && cycle.view ? <AfterStep cycle={step.cycle} step={now} view={cycle.view} builds={builds.view} paths={paths} nameOf={nameOf} onChanged={() => void cycle.read()} /> : undefined,
        why: t('diag.next.cycleWhy.update'),
        tone: 'amber',
      };
    }
    if (step.kind === 'hunt') {
      return {
        key: step.key,
        title: t('diag.next.hunt.title'),
        body: t(step.check.target.kind === 'step' ? 'diag.next.hunt.afterDoctor' : 'diag.next.hunt.afterFix', { count: huntEstimate?.launches ?? 0, mods: huntEstimate?.candidates ?? 0 }),
        live: <HuntLive paths={paths} mods={mods} handlers={huntHandlers} cardKey={step.key} />,
        why: t('diag.next.hunt.why'),
        tone: 'amber',
      };
    }
    const issue = step.issue;
    const { applicable, enableThenMove, fixes } = fixesOf(issue);
    const primary = (simple ? fixes.filter((f) => fixShownIn('simple', f)) : fixes).find((f) => mayLead(issue, f));
    return {
      key: step.key,
      counter: t('diag.next.of', { n: step.index, total: step.total }),
      title: `${issue.mod_id ? `${nameOf(issue.mod_id)}: ` : ''}${kindLabel(issue.params?.variant === 'server_range' ? 'workshop_copy_stale' : issue.code)}`,
      body: shownText(issue),
      effect: primary ? tm(effectKey(primary)) : undefined,
      doLabel: primary ? labelOf(issue, primary) : t('diag.next.show'),
      onDo: () => {
        if (!primary) setOwnFocus(issue);
        else if (enableThenMove) handleFixes(applicable, [issue]);
        else handleFix(primary, issue);
      },
      why: `${t('health.state.act.hint')} ${t(`health.certainty.${certaintyOf(issue)}.title`)}`,
      tone: 'red',
    };
  })();
  const lastFix = doneAt > 0 ? checks.filter((c) => c.target.kind === 'fix' && c.at >= doneAt).sort((a, b) => b.at - a.at)[0] : undefined;
  const stepResult = !lastFix ? null
    : lastFix.recheck === 'fixed' ? t('diag.check.fixedLeft', { time: clock(lastFix.checked_at), count: diag.groups.doNow.length })
    : lastFix.recheck === 'still' ? t('diag.check.still', { time: clock(lastFix.checked_at) })
    : t('diag.check.checking');
  const banner = bannerState(checks, doneAt || Number.MAX_SAFE_INTEGER);

  if (!paths.is_valid) {
    return <PathsMissing />;
  }

  /** The tabs of the part in front (none on the front page). */
  const renderSubTabs = () => (
  <div role="tablist" className="pz-tabs pz-subtabs diag-secondary flex flex-wrap items-end gap-1 border-b border-line-hi">
    {(section === 'home' || (simple && section === 'mods') ? [] : SECTION_TABS[section]).map((id) => {
      const Icon = TAB_ICON[id];
      const count = tabCount[id];
      const active = tab === id;
      const issuesHere = id === 'problems' || id === 'conflicts' || id === 'security' ? byTab[id] : [];
      const badge = actCount(issuesHere) > 0 ? STATE_STYLE.act.badge : STATE_STYLE.recommended.badge;
      return (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={active}
          onClick={() => pickTab(id)}
          data-help={
            (
              {
                problems: 'health.tab.problems',
                conflicts: 'health.tab.conflicts',
                security: 'health.tab.security',
                audit: 'health.tab.audit',
                modtime: 'health.tab.modtime',
                memory: 'health.tab.memory',
                boot: 'health.tab.boot',
                frames: 'health.tab.frames',
                disk: 'health.tab.disk',
              } as Partial<Record<HealthTab, string>>
            )[id]
          }
          className={`pz-tab-s flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-t-lg border border-b-0 -mb-px cursor-pointer ${
            active ? 'bg-slate-900 border-slate-700 text-slate-100' : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Icon className="w-3.5 h-3.5" aria-hidden="true" />
          {t(`health.tabs.${id}`)}
          {!!count && <span className={`pz-chip px-1.5 text-[10px] font-mono ${badge}`}>{count}</span>}
        </button>
      );
    })}
  </div>
  );

  return (
    <div className="pz-renew diag-pilot flex-1 flex flex-col min-h-0 overflow-y-auto p-6 gap-4 font-sans">
      {draft && <DraftPreview draft={draft} onClose={() => setDraft(null)} />}
      {review.notice}
      <Panel className="overflow-hidden shrink-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
          <DiagVerdict
            verdict={top}
            sub={
              <>
                {!simple && !cycleNow && <span>{t('diag.verdict.noUpdate')}</span>}
                {top.kind === 'cycle' && top.stops > 0 && <span className="text-bad">{t('diag.verdict.cycleStops', { count: top.stops })}</span>}
                {(report?.incomplete ?? []).length > 0 && (
                  <span className="flex items-center gap-1 text-sky-200">
                    <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                    {t('health.verdict.incomplete')}
                  </span>
                )}
              </>
            }
          />
              {report && (
                <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
                  {judgedShown(report.judged) ? (
                    <JudgedBuildBar judged={report.judged} onChanged={onRecheck} />
                  ) : (
                    <span className="px-2 py-0.5 rounded border border-slate-700 text-slate-300">
                      {t('health.gameBuild', { build: report.game_version ?? t('health.unknown') })}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded border border-slate-700 text-slate-300">{t('health.activeCount', { count: report.active_count })}</span>
                  {!simple && report.community && report.community.mods > 0 && (
                    <span
                      className="px-2 py-0.5 rounded border border-slate-700 text-slate-300"
                      title={t('health.communityTitle', { rules: report.community.rules, pairs: report.community.pairs, mods: report.community.mods, updated: report.community.index_updated ? t('health.indexUpdated', { date: report.community.index_updated }) : '' })}
                    >
                      {t('health.community', { rules: report.community.rules + report.community.pairs, mods: report.community.mods })}
                    </span>
                  )}
                  {!simple && !!report.community?.dismissed && (
                    <button
                      type="button"
                      onClick={() => {
                        void (async () => {
                          try {
                            const n = await TauriService.restoreIndexIssues(paths);
                            void loadCommunityIndex(paths, true);
                            say(t('health.dismissedRestored', { count: n }));
                            onRecheck();
                          } catch {
                            // Already shown by TauriService.
                          }
                        })();
                      }}
                      title={t('health.dismissedTitle')}
                      className="px-2 py-0.5 rounded border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer"
                    >
                      {t('health.dismissedCount', { count: report.community.dismissed })}
                    </button>
                  )}
                </div>
              )}

          <div className="ml-auto flex items-center gap-2 min-w-0">
            <span role="status" className={`text-[11px] truncate ${checking ? 'text-sky-200' : changesSaid ? 'text-amber-200' : 'text-slate-400'}`} title={checking ? t(`health.checking.${checkStage ?? 'full'}`) : undefined}>
              {checking
                ? t(`health.checking.short.${checkStage ?? 'full'}`)
                : changesSaid
                  ? t('health.lastCheck.changed', { when: checkedWhen, what: changesSaid })
                  : checkedWhen
                    ? t('health.lastCheck.same', { when: checkedWhen })
                    : null}
            </span>
            <button data-tone="go"
              type="button"
              data-help="health.recheck"
              onClick={onRecheck}
              disabled={checking}
              {...busyAttr(checking)}
              className={`pz-btn pz-btn-primary flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0 ${
                changesSaid && !checking ? 'pz-btn pz-btn-primary pz-go-s bg-sky-700 hover:bg-sky-600 text-white' : 'pz-btn pz-pill-s bg-slate-800 hover:bg-slate-700 text-slate-200'
              }`}
            >
              {checking ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />}
              {checking ? t('health.checking.button') : t('health.checkAgain')}
            </button>
          </div>
        </div>
        <div className="h-0.5 bg-transparent overflow-hidden" aria-hidden="true">
          {checking && <div className="h-full w-1/3 rounded-full bg-sky-400 animate-indeterminate" />}
        </div>
      </Panel>

      <NextStepCard step={stepView} result={stepResult} busy={step?.kind === 'issue' && isPending(step.issue)} onNotNow={(key) => setNotNow((prev) => new Set([...prev, key]))} />

      {compatBusy && (
        <div className="pz-body pz-card pz-card-s flex items-center gap-2 p-3 border border-slate-800 bg-slate-900/60 text-xs text-slate-300">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> {t('health.makingCopy')}
        </div>
      )}
      {mergeBusy && (
        <div className="pz-body pz-card pz-card-s flex items-center gap-2 p-3 border border-slate-800 bg-slate-900/60 text-xs text-slate-300">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> {t('health.merging')}
        </div>
      )}
      {mergeResult && (
        <div className={`pz-card pz-card-s ${TONE.violet} flex flex-col gap-2 p-4 rounded-xl border border-indigo-800/60 bg-indigo-950/20 text-xs`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-indigo-200 font-bold">
              <CheckCircle2 className="w-4 h-4 text-indigo-300" aria-hidden="true" />
              {t('health.mergedInto', { count: mergeResult.merged.length, package: mergeResult.package_folder })}
            </div>
            <button type="button" onClick={() => setMergeResult(null)} className="text-slate-500 hover:text-slate-300 cursor-pointer text-[11px]">{t('health.close')}</button>
          </div>
          {mergeResult.merged.length > 0 && (
            <ul className="list-disc pl-5 text-slate-300 space-y-0.5 font-mono">
              {mergeResult.merged.map((p) => <li key={p}>{p}</li>)}
            </ul>
          )}
          {mergeResult.skipped.length > 0 && (
            <>
              <div className="text-amber-300 font-bold mt-1">{t('health.needDecision')}</div>
              <ul className="list-disc pl-5 text-amber-200/90 space-y-0.5 font-mono">
                {mergeResult.skipped.map((p) => (
                  <li key={p}>
                    {p}{' '}
                    <button type="button" onClick={() => onOpenMerger(p)} className="underline text-amber-100 cursor-pointer">{t('health.openInMerger')}</button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="text-slate-400">
            {t('health.packageWins')}
          </div>
        </div>
      )}
      {compatResult && (
        <div className={`pz-card pz-card-s ${TONE.green} flex flex-col gap-2 p-4 rounded-xl border border-emerald-800/60 bg-emerald-950/20 text-xs`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-200 font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              {simple ? t('simple.health.copyReady', { name: nameOf(compatResult.mod_id) }) : t('health.copyReady', { mod: compatResult.mod_id, folder: compatResult.folder })}
            </div>
            <button type="button" onClick={() => setCompatResult(null)} className="text-slate-500 hover:text-slate-300 cursor-pointer text-[11px]">{t('health.close')}</button>
          </div>
          {/* Simple: what to do next in one line; what the copy changed, file by file, stays folded. */}
          {simple && <div className="text-slate-300">{t('simple.health.copyNext')}</div>}
          {simple && compatResult.warnings.length > 0 && <div className="text-amber-200">{t('simple.health.copyMayBreak', { count: compatResult.warnings.length })}</div>}
          {simple ? (
            <details className="text-slate-400">
              <summary className="cursor-pointer select-none text-[11px] text-sky-300">{t('simple.health.copyDetails')}</summary>
              <ul className="list-disc pl-5 mt-1 space-y-0.5">
                {[...compatResult.changes, ...compatResult.warnings].map((c, i) => <li key={i}><RichText text={c} foldAt={240} /></li>)}
              </ul>
            </details>
          ) : (<>
          <ul className="list-disc pl-5 text-slate-300 space-y-0.5">
            {compatResult.changes.map((c, i) => <li key={i}><RichText text={c} foldAt={240} /></li>)}
          </ul>
          {compatResult.warnings.length > 0 ? (
            <>
              <div className="text-amber-300 font-bold mt-1">{t('health.mayBreak')}</div>
              <ul className="list-disc pl-5 text-amber-200/90 space-y-0.5">
                {compatResult.warnings.map((w, i) => <li key={i}><RichText text={w} foldAt={240} /></li>)}
              </ul>
            </>
          ) : (
            <div className="text-slate-400">{t('health.noLeftovers')}</div>
          )}
          <div className="text-slate-400" dangerouslySetInnerHTML={{ __html: tHtml('health.startFromStudio') }} />
          </>)}
        </div>
      )}

      {done && (
        <div className={`pz-card pz-card-s ${TONE.green} flex items-start gap-2 px-4 py-3 border border-emerald-700/70 bg-emerald-950/40 text-emerald-100 text-xs`}>
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex-1 min-w-0">
            <div className="font-bold">{done}</div>
            <div className="text-emerald-300/80">{banner === 'checking' ? t('diag.done.checking') : banner === 'still' ? t('diag.done.still') : banner === 'fixed' ? t('diag.done.fixed') : simple ? t('simple.health.checksAgain') : t('health.nothingMore')}</div>
          </div>
          <button type="button" onClick={() => setDone(null)} className="text-emerald-400/70 hover:text-emerald-200 cursor-pointer" aria-label={t('health.close')}>
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* The parts: front page, mods, the game, the server */}
      {!(simple && section === 'home') && <div role="tablist" data-bank="sections" className="pz-tabs flex flex-wrap items-end gap-1 border-b border-line-hi">
        {(simple ? (['home', 'mods', ...(section === 'game' || section === 'server' ? [section] : [])] as const) : (['home', ...SECTIONS] as const)).map((sec) => {
          const Icon = SECTION_ICON[sec];
          const active = section === sec;
          const todo = sec === 'mods' ? (simple ? actCount(diag.shown) : todoCount(diag.shown)) : 0;
          return (
            <button
              key={sec}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => openSection(sec)}
              data-help={{ home: 'health.part.overview', mods: 'health.part.mods', game: 'health.part.game', server: 'health.part.server' }[sec]}
              className={`pz-seg pz-seg-s flex items-center gap-2 px-3 py-2 text-xs font-bold border border-b-0 -mb-px cursor-pointer ${active ? 'bg-slate-900 border-slate-700 text-slate-100' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              {t(`diag.sections.${sec}`)}
              {todo > 0 && <span className={`pz-chip px-1.5 text-[10px] font-mono ${actCount(diag.shown) > 0 ? STATE_STYLE.act.badge : STATE_STYLE.recommended.badge}`}>{todo}</span>}
            </button>
          );
        })}
      </div>}

      {(section === 'home' || tab === 'memory') && <LauncherWatch settings={tab === 'memory' && section === 'game'} revision={JSON.stringify([profileId, profileCheckedAt, paths.pz_install_dir, section, tab])} />}
      {section === 'home' && <GuardianScanPanel userZomboidDir={paths.user_zomboid_dir} />}
      {section === 'home' && !onServer && profileId && onOpenPage && <GuardianLiveDoctor onOpen={() => onOpenPage('guardianLive')} />}
      {section === 'home' && !onServer && profileId && <GuardianPanel userZomboidDir={paths.user_zomboid_dir}
        trial={selectedBuild?.kind === 'steam' && selectedBuild.data === 'normal' && !selectedBuild.problem}
        profileId={profileId} mods={guardianIds} revision={JSON.stringify([profileCheckedAt, paths.pz_install_dir, paths.workshop_dir])}
        onReviewJava={() => void reviewJava({ paths, ids: guardianIds, manual: true })} />}
      {section === 'home' && (
        <>
          <NextStepShows.Provider value={nextShows}>
          <div className="pz-grid diag-board">
          {homeBlocks(homeMode(simple, dev)).map((block) => (
            <React.Fragment key={block}>
              {block === 'groups' && simple && <FindingGroups {...groupProps('home', diag, simpleCalls ? ['doNow', 'yourCall'] : ['doNow'])} />}
              {block === 'groups' && !simple && <>
                {preCall && groupProps('home', diag).calls}
                {report && <div className="diag-summary">
                  <h3 className="text-xs font-bold text-ink-3">{t('viewRuntime.summary')} · {caseLabels(i18n.language)[1]}</h3>
                  <div className="pz-metrics">
                    {GROUP_ORDER.map(g => {
                      const state = STATE_OF_GROUP[g];
                      const style = STATE_STYLE[state];
                      const Icon = style.icon;
                      const ids = categories.filter(id => casesFor(id, g));
                      const count = ids.reduce((sum, id) => sum + casesFor(id, g), 0);
                      return <div key={g} className={['pz-metric pz-card pz-card-s min-w-0 border p-3', style.card].join(' ')}>
                        <div className="flex items-center gap-2 text-xs font-bold"><Icon aria-hidden="true" className={'w-4 h-4 shrink-0 ' + style.iconColor} />
                          <span className={style.label}>{t('health.state.' + state + '.title')}</span>
                          <strong className="ml-auto text-xl tabular-nums">{count}</strong>
                        </div>
                      </div>;
                    })}
                  </div>
                  <div className="pz-categories">
                    {categories.map(id => {
                      const Icon = TAB_ICON[id];
                      return <div key={id} className="pz-card pz-card-s min-w-0 border border-line-hi p-2">
                        <button type="button" data-tone="neutral" onClick={() => pickTab(id)} className="pz-btn pz-btn-quiet flex w-full items-center gap-2 p-2 text-left text-xs font-bold">
                          <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />{t('health.tabs.' + id)}
                          <span className="ml-auto">{GROUP_ORDER.reduce((sum, g) => sum + casesFor(id,g), 0)} ›</span>
                        </button>
                        <div className="flex flex-wrap gap-1">
                          {GROUP_ORDER.filter(g => casesFor(id,g)).map(g => {
                            const state = STATE_OF_GROUP[g];
                            return <button type="button" key={g} data-tone="neutral" onClick={() => jump(id,g)}
                              className={'pz-btn pz-pill-s px-2 py-1 text-xs ' + STATE_STYLE[state].chip}>
                              {t('health.state.' + state + '.title')} · {casesFor(id,g)} ›
                            </button>;
                          })}
                        </div>
                      </div>;
                    })}
                  </div>
                </div>}
              </>}
              {block === 'groups' && simple && diag.waits.map((w) => <React.Fragment key={w.modId}>{groupProps('home', diag).renderWait(w)}</React.Fragment>)}
              {block === 'callCount' && (homeOptional > 0 || homeNothing > 0) && (
                <div data-object="call-count" className="pz-quiet pz-card pz-card-s flex flex-wrap items-center gap-2 px-3 py-2 border border-line-soft bg-surface-base/50 text-[11px] text-ink-4">
                  <span className="flex-1 min-w-[240px]">{[homeOptional > 0 && t('diag.simple.optional', { count: homeOptional }), homeNothing > 0 && t('diag.simple.nothing', { count: homeNothing })].filter(Boolean).join(' · ')}</span>
                  {homeOptional > 0 && (
                    <Button size="sm" aria-expanded={simpleCalls} onClick={() => setSimpleCalls(!simpleCalls)}>{t(simpleCalls ? 'diag.simple.hideOptional' : 'diag.simple.showOptional')}</Button>
                  )}
                </div>
              )}
              {block === 'didItWork' && <DidItWork paths={paths} checks={checks} nameOf={nameOf} onUndo={undoFix} onNextIdea={nextIdea} nextIdeaOf={nextIdeaOf} ruleIds={dev} />}
              {block === 'cycles' && <CycleSection paths={paths} nameOf={nameOf} cycle={cycle} builds={builds.view} nextKey={step?.kind === 'cycle' ? step.key : null} />}
              {block === 'running' && <RunningLines paths={paths} onOpen={openSection} />}
              {block === 'doctor' && !onServer && scope && <GuidedGoals simple={simple} key={JSON.stringify([scope.dir, scope.id])} storage={JSON.stringify([scope.dir, scope.id])} mods={mods} report={profileReport ?? null} checked={profileCheckedAt} busy={profileChecking} inspect={setOwnFocus} recheck={profileRecheck} open={onOpenPage} />}
              {block === 'doctor' && !onServer && scope && <DoctorHistory key={'history:' + scope.id} scope={scope} refresh={onModsChanged} />}
              {block === 'doctor' && !onServer && profileId && mods.some(m => m.enabled && (m.mod_id === 'CompanionDogs' || m.mod_id.startsWith('PZMS_Dogs4222_'))) &&
                <CompanionDogs key={'dogs:' + profileId} profile={profileId} stamp={profileCheckedAt} changed={onModsChanged} />}
              {block === 'doctor' && !onServer && profileId &&
                <StorageFamily key={'storage:' + profileId} profile={profileId} changed={onModsChanged} />}
              {block === 'doctor' && !onServer && mods.some(m => m.enabled && ['Viewpoint','ViewpointAtmospherics','ViewpointInteractionOverhaul','VPInteractionOnly','ViewpointLivingProps','FishingView','ViewpointTrueWeathers'].includes(m.mod_id)) &&
                <details className="rounded border border-line-soft p-2 text-sm">
                  <summary className="cursor-pointer font-bold">{t('viewRuntime.tools')}</summary>
                  {profileId && mods.some(m => m.enabled && m.mod_id === 'ViewpointAtmospherics') && <PaperGuard key={'paper-' + profileId} profile={profileId} changed={onModsChanged} />}
                  <LuaLimitCard only={mods.some(m => m.enabled && m.mod_id === 'VPInteractionOnly')} key={profileId ?? ''} profile={profileId} active={mods.some(m => m.enabled && m.mod_id === 'ViewpointInteractionOverhaul')} stamp={profileCheckedAt} changed={onModsChanged} />
                </details>}
            </React.Fragment>
          ))}
          </div>
          </NextStepShows.Provider>
        </>
      )}

      {section === 'mods' && (
        <>
      <div className="flex flex-wrap items-start justify-between gap-2">
      {servers.length > 0 && !(simple && listTarget.kind === 'profile') && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]" role="group" data-menu-subject="choice">
          <span className="text-slate-400 mr-1">{t('health.list.checking')}</span>
          {[{ kind: 'profile' } as HealthListTarget, ...servers.map((s) => ({ kind: 'server', name: s.name }) as HealthListTarget)].map((target) => {
            const on = target.kind === listTarget.kind && (target.kind === 'profile' || (listTarget.kind === 'server' && listTarget.name === target.name));
            return (
              <button
                key={target.kind === 'profile' ? '-profile' : target.name}
                type="button"
                onClick={() => setListTarget(target)}
                aria-pressed={on}
                className={`pz-seg pz-seg-s px-2.5 py-1 rounded-full border cursor-pointer ${on ? 'bg-sky-800 border-sky-600 text-white font-bold' : 'border-slate-700 text-slate-300 hover:bg-slate-800'}`}
              >
                {target.kind === 'profile' ? t('health.list.profile', { name: profileName ?? '-' }) : t('health.list.server', { name: target.name })}
              </button>
            );
          })}
        </div>
      )}
      {!onServer && profileId && !simple && (
        <details className="diag-photos ml-auto">
          <summary data-tone="neutral" className="pz-btn pz-pill-s cursor-pointer px-3 py-1 text-xs font-bold">{t('photos.title')}</summary>
          <ProfilePhotos paths={paths} profile={{ id: profileId, name: profileName ?? profileId }} mods={mods} catalog={catalog} report={report} nameOf={nameOf} />
        </details>
      )}
      </div>
      {onServer && (
        <div className="pz-body pz-note pz-surface-paper rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-[11px] text-slate-300 leading-relaxed">
          {t('health.list.serverNote', { name: listTarget.name, count: serverIds?.length ?? 0 })}
          {serverDiff && (
            <div className="mt-2 flex flex-wrap items-start gap-2">
              <div className="flex-1 min-w-[240px]">
                {serverDiff.onlyProfile.length === 0 && serverDiff.onlyServer.length === 0 ? (
                  <span className="text-emerald-300">{t('health.list.same', { profileName: profileName ?? '-' })}</span>
                ) : (
                  <>
                    <div className="text-amber-200">{t('health.list.differs', { profileName: profileName ?? '-', onlyProfile: serverDiff.onlyProfile.length, onlyServer: serverDiff.onlyServer.length })}</div>
                    {serverDiff.onlyServer.length > 0 && (
                      <div className="text-slate-400 mt-0.5">{t('health.list.onlyServer', { names: serverDiff.onlyServer.slice(0, 10).map(nameOf).join(', ') + (serverDiff.onlyServer.length > 10 ? '…' : '') })}</div>
                    )}
                    {serverDiff.onlyProfile.length > 0 && (
                      <div className="text-slate-400 mt-0.5">{t('health.list.onlyProfile', { names: serverDiff.onlyProfile.slice(0, 10).map(nameOf).join(', ') + (serverDiff.onlyProfile.length > 10 ? '…' : '') })}</div>
                    )}
                  </>
                )}
              </div>
              {(serverDiff.onlyProfile.length > 0 || serverDiff.onlyServer.length > 0) && (
                <button data-tone="go"
                  type="button"
                  onClick={writeProfileToServer}
                  disabled={serverBusy}
                  className="pz-btn pz-btn-primary pz-go-s shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-bold bg-sky-700 hover:bg-sky-600 text-white cursor-pointer disabled:opacity-60"
                >
                  {serverBusy && <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />}
                  {t('health.list.writeProfile', { profileName: profileName ?? '-' })}
                </button>
              )}
            </div>
          )}
        </div>
      )}


      {!onServer && variantsOn.off.length > 0 && (
        <div className={`pz-card pz-card-s ${TONE.amber} flex flex-wrap items-center gap-2 border border-amber-800/60 bg-amber-950/20 px-3 py-2 text-[11px] text-amber-100`}>
          <span className="flex-1 min-w-[240px]">{t('health.variants.line', { count: variantsOn.off.length, items: variantsOn.choices.length })}</span>
          <button data-tone="go" type="button" onClick={keepOneVariant} className="pz-btn pz-btn-primary pz-go-s px-2.5 py-1 rounded font-bold bg-amber-700 hover:bg-amber-600 text-white cursor-pointer">
            {t('health.variants.button')}
          </button>
        </div>
      )}



      {renderSubTabs()}

      {isListTab(tab) && (
        <div className="flex items-center justify-between gap-3">
          <p className="pz-quiet text-xs text-slate-400 max-w-3xl">{simple ? t('simple.health.intro') : t(`health.tabs.${tab}Intro`)}</p>
          {tab === 'conflicts' && mergeablePaths.length > 1 && (
            <button data-tone="go"
              type="button"
              onClick={() => mergeFiles(mergeablePaths)}
              disabled={mergeBusy}
              className="pz-btn pz-btn-primary pz-go-s flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer disabled:opacity-60 shrink-0"
              title={t('health.mergeAllTitle')}
            >
              <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
              {t('health.mergeAll', { count: mergeablePaths.length })}
            </button>
          )}
        </div>
      )}

      {/* The first check of a list has nothing to show yet: say it is under way, not an empty list. */}
      {!report && checking && isListTab(tab) && (
        <div role="status" className={`pz-card pz-card-s ${TONE.sky} flex items-center gap-3 p-5 rounded-xl border border-sky-900/60 bg-sky-950/20 text-sky-100 text-sm`}>
          <Loader2 className="w-5 h-5 animate-spin text-sky-300 shrink-0" aria-hidden="true" />
          <div>
            <div className="font-bold">{t('health.firstCheck.title')}</div>
            <div className="text-[11px] text-sky-200/80 mt-0.5">{t('health.firstCheck.body', { count: mods.filter((m) => m.enabled).length })}</div>
          </div>
        </div>
      )}

      {/* On the first tab, an "in order" verdict above already says it: the same green line twice reads as noise. */}
      {simple && report && isListTab(tab) && simpleList.shown.length === 0 && (
        <div className={`pz-card pz-card-s ${TONE.green} flex items-center gap-3 p-5 rounded-xl border border-emerald-800/60 bg-emerald-950/30 text-emerald-200 text-sm`}>
          <CheckCircle2 className="w-5 h-5 text-emerald-400" aria-hidden="true" />
          {t('simple.health.nothingToAct')}
        </div>
      )}
      {!simple && report && isListTab(tab) && toDo(byTab[tab]).length === 0 && !(tab === 'problems' && verdict?.level === 'ok') && (
        <div className={`pz-card pz-card-s ${TONE.green} flex items-center gap-3 p-5 rounded-xl border border-emerald-800/60 bg-emerald-950/30 text-emerald-200 text-sm`}>
          <CheckCircle2 className="w-5 h-5 text-emerald-400" aria-hidden="true" />
          {tab === 'problems' ? t('health.noProblems', { count: report.active_count }) : t(`health.tabs.${tab}Empty`)}
        </div>
      )}

      {listGroups && <div ref={listRef}><FindingGroups {...groupProps(tab, listGroups)} /></div>}
      {simple && report && isListTab(tab) && (simpleList.optional > 0 || simpleList.nothingToDo > 0) && (
        <div className="pz-quiet pz-card pz-card-s flex flex-wrap items-center gap-2 px-3 py-2 border border-slate-800 bg-slate-900/50 text-[11px] text-slate-400">
          <span className="flex-1 min-w-[240px]">
            {[
              simpleList.optional > 0 && t('simple.health.optionalHidden', { count: simpleList.optional }),
              simpleList.nothingToDo > 0 && t('simple.health.nothingToDoHidden', { count: simpleList.nothingToDo }),
            ]
              .filter(Boolean)
              .join(' ')}
          </span>
          <button data-tone="neutral" type="button" onClick={() => setUiMode('advanced')} className="pz-btn pz-pill-s px-2.5 py-1 rounded border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer">
            {t('simple.health.showAll')}
          </button>
        </div>
      )}
      {tab === 'modtime' && <GameTimePanel paths={paths} mods={mods} onModsChanged={onModsChanged} />}
      {tab === 'audit' && report && <AuditPanel mods={mods} issues={report.issues} nameOf={nameOf} onGo={(issue) => setOwnFocus(issue)} />}
        </>
      )}

      {section === 'game' && renderSubTabs()}
      {tab === 'performance' && <PerformancePanel paths={paths} mods={mods} onModsChanged={onModsChanged} />}
      {tab === 'memory' && <MemoryPanel paths={paths} />}
      {tab === 'boot' && <BootTimePanel paths={paths} />}
      {tab === 'frames' && <FramesPanel paths={paths} mods={mods} />}
      {tab === 'disk' && <DiskPanel paths={paths} onModsChanged={onModsChanged} onOpenInBrowser={onOpenInBrowser} />}
      {tab === 'server' && <ServerLivePanel paths={paths} onGoServers={onGoServers} />}
    </div>
  );
};
