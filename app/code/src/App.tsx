import { doctorBrief, prelaunchText } from './utils/brain';
import { playBlockers } from './utils/playGate';
import { HelpButton } from './components/common/HelpPanel';
import { QuickSearch } from './components/quick/QuickSearch';
import { HELP_REVEAL_EVENT } from './components/common/helpPlaces';
import { goTo } from './components/common/goTo';
import React, { useState, useEffect, useCallback, useRef, useMemo, lazy, Suspense } from 'react';
import { ActiveTab, VfsConflict, ModInfo, TranslatedErrorCard, GameLaunchMode, LaunchTarget, AppProfile, ModErrorStat, HealthIssue, AuthorLink, profileBuildMajor, profileMembers, STUDIO_LINK_MOD_ID, PZServerConfig } from './types';
import { fixReach, reachLines } from './utils/fixReach';
import { pickCollectionMods } from './utils/collectionPick';
import { publishPlan } from './utils/publishPlan';
import { Doctor } from './components/doctor/Doctor';
import { ask, askText, inform } from './components/common/ask';

/** Mod Health's ways of saying the active patch package no longer matches the mods or the list. */
const PATCH_STALE_CODES = new Set(['file_conflict_stale', 'package_file_stale', 'translation_stale', 'script_definition_stale', 'package_built_for_other_list']);
import { DeveloperModule } from './components/dev/DeveloperModule';
import { StudioHeader } from './components/layout/StudioHeader';
import { UpdateNotice } from './components/layout/UpdateNotice';
import { StudioSidebar } from './components/layout/StudioSidebar';
import { LoadOrderModule } from './components/load_order/LoadOrderModule';
import { SandboxModule } from './components/sandbox/SandboxModule';
import { parseNoticePayload, splitNoticePlayer, type NoticeError } from './utils/noticeCard';
import { SettingsModule, StudioPathsUI } from './components/settings/SettingsModule';
import { TauriService, reportBackendError, reportNotice, BISECT_LIST_HELD } from './services/tauri';
import type { MasterPatchResultUI } from './services/tauri';
import { startLiveConsole } from './services/liveConsole';
import { errorShape } from './utils/errorShape';

import { ServerModule } from './components/server/ServerModule';
import { JoinServers } from './components/server/JoinServers';
import { InstanceModule } from './components/instances/InstanceModule';
import { ChangeScope, onChange, noteChange } from './services/changes';
import { SavesModule } from './components/saves/SavesModule';
import { WhatsNewModule } from './components/whatsnew/WhatsNewModule';
import { useCycleNotice } from './components/whatsnew/cycle/useCycleNotice';
import { SEEN_EVENT, readSeen, updateKey } from './utils/seenUpdates';
import { MapsModule } from './components/maps/MapsModule';
import { ChangePreview } from './components/common/ChangePreview';
import { TogglePlan, applyPlan, enableWithRequirements, planIsSimple, planToggle } from './utils/planner';
import { SplashScreen } from './components/layout/SplashScreen';
import { advance, phaseProgress, rollNames, type InitPhase, type RolledName } from './components/layout/splashProgress';
import { WelcomeTour } from './components/onboarding/WelcomeTour';
import { TourOffer } from './components/onboarding/TourOffer';
import { SHOW_WELCOME_EVENT, readTourStart } from './components/onboarding/tour';
import { BackendErrorToasts } from './components/layout/BackendErrorToasts';
import { TextSizeKeys } from './components/layout/TextSizeKeys';
import { SteamDownloadsBar } from './components/layout/SteamDownloadsBar';
import { JobsPill } from './components/layout/JobsPill';
import { Taskbar } from './components/layout/taskbar/Taskbar';
import { WindowLayer } from './components/windows/WindowLayer';
import { openWorkshopWindow } from './components/windows/open';
import { requestPinFocus } from './services/pins';
import { useTaskbar } from './services/taskbar';
import { HealthModule, HealthTab } from './components/health/HealthModule';
import { useModHealth } from './hooks/useModHealth';
import { BrowseModule } from './components/browse/BrowseModule';
import { issuesByModOf, linkModsText, modTagsOf } from './components/load_order/modFacets';
import { syncFavouritesWithGame } from './services/modLists';
import { useStarredEntries } from './components/common/Starred';
import { mergeLinks } from './components/common/SupportLinks';
import { ContextMenuProvider } from './components/common/ContextMenu';
import { HubScreen } from './components/hub/HubScreen';
import { OLD_START_KEY, START_KEY, moduleKey, readStart, startStep } from './utils/startScreen';
import { activateAtStart, orderForProfile } from './services/startProfile';
import { StartNote, StartNoteData } from './components/hub/StartNote';
import { SimpleOffer } from './components/layout/SimpleOffer';
import { KeptVersionsOffer } from './components/layout/KeptVersionsOffer';
import { StudioHomeOffer } from './components/studioHome/StudioHomeOffer';
import { useUiMode } from './hooks/useUiMode';
import { useRunStateAttrs } from './hooks/useRunState';
import { GameLiveProvider } from './hooks/useGameLive';
import { installGlobalKeys } from './services/globalKeys';
import { setLayoutProfile } from './services/layoutStore';
import { LiveStrip } from './components/common/LiveStrip';
import { NoticeStrip } from './components/layout/NoticeStrip';
import { readUiMode, shouldOfferSimple, tabAfterSwitch } from './utils/uiMode';
import { readDevChoice } from './utils/devMode';

// The Merger bundles the Monaco editor (~4 MB): load it only when its tab is opened.
const MergerModule = lazy(() => import('./components/merger/MergerModule').then((m) => ({ default: m.MergerModule })));
/** The list set aside by Developer > launch with only this mod, until it is put back. */
const DEV_LAUNCH_KEY = 'pzms_dev_launch';

import { Sparkles, CheckCircle2, AlertTriangle, Info, Globe, Server, Star } from 'lucide-react';
import i18next from 'i18next';
import { tHtml } from './i18n/html';
import { issueText } from './i18n/backendText';
import { labelFor } from './components/load_order/RowHealth';
import { issueStateOf } from './utils/issueState';
import { DownloadsProvider } from './services/downloads';
import { BusyAttrs } from './components/layout/BusyAttrs';
import { DownloadsModule } from './components/downloads/DownloadsModule';
import { useTrayJobs } from './services/jobs';
import { OPEN_COPIES_EVENT } from './services/studioCopies';
import { Backdrop } from './theme/Backdrop';
import { ScreenBackdrop } from './components/layout/ScreenBackdrop';
import { ScreenMain } from './components/layout/ScreenMain';
import { PageHeader } from './theme/ui';
import { GameBuildsDialog } from './components/builds/GameBuildsDialog';
import { BuildsApi, errText } from './components/builds/buildsApi';
import { ModKindsHost } from './components/common/ModKindsDialog';
import { FolderMapHost } from './components/common/FolderMapDialog';
import { BuildChoice, LAUNCHED_EVENT, SAVED_KEY, choiceLabel, needsBuildRoute, openGameBuilds, pickChoice, problemCode, problemText } from './components/builds/gameBuilds';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('PROFILES');
  /** Why the Hub opened instead of the module chosen in Settings > App. */
  const [startNote, setStartNote] = useState<StartNoteData | null>(null);
  useEffect(() => {
    if (activeTab !== 'HOME') setStartNote(null);
  }, [activeTab]);
  // Ctrl+1…9 / Alt+Home / Ctrl+Enter / "/" (every key: utils/shortcuts.ts).
  useEffect(() => installGlobalKeys(() => show('HOME')), []);
  /** Simple or Complete (Settings, or the switch at the foot of the sidebar). */
  const [uiMode] = useUiMode();
  const [conflicts, setConflicts] = useState<VfsConflict[]>([]);
  const [mods, setMods] = useState<ModInfo[]>([]);
  const [activeProfile, setActiveProfile] = useState<AppProfile | null>(null);
  // Work layouts can be kept per profile.
  useEffect(() => setLayoutProfile(activeProfile?.id ?? null), [activeProfile?.id]);
  /** Every saved profile, so the Mod List can say which of them a mod belongs to. */
  const [profiles, setProfiles] = useState<AppProfile[]>([]);
  const [openedPackageFolder, setOpenedPackageFolder] = useState<string | null>(null);
  /** Conflicting file the Merger should open on (set from Mod Health). */
  const [mergerFocusPath, setMergerFocusPath] = useState<string | null>(null);
  /** A mod (and maybe the file the log named) the Monitor sends to the Merger to patch. */
  const [mergerPatchFocus, setMergerPatchFocus] = useState<{
    modId: string;
    fileHint?: string | null;
    fix?: { from: string; to: string } | null;
  } | null>(null);
  /** Workshop item Browse Mods should open on (set from the Mod List). */
  const [browseFocusWorkshopId, setBrowseFocusWorkshopId] = useState<string | null>(null);
  const [browseFocusSearch, setBrowseFocusSearch] = useState<string | null>(null);
  const [errorCards, setErrorCards] = useState<TranslatedErrorCard[]>([]);
  /** The error the game's notice showed when "See in the Studio" was pressed: the Monitor lights up its card. */
  const [monitorFocus, setMonitorFocus] = useState<{ error: NoticeError | null; token: number; player2?: boolean } | null>(null);
  const [autoMergeResultModal, setAutoMergeResultModal] = useState<{
    patch_mod_dir: string;
    total_conflicts: number;
    files_written: number;
    polyfill_shim_written: boolean;
  } | null>(null);

  // Loading Screen & Startup State
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [initStatusMessage, setInitStatusMessage] = useState<string>(() => i18next.t('app.init.start'));
  const [initProgress, setInitProgress] = useState<number>(0);
  const [initNames, setInitNames] = useState<RolledName[]>([]);
  const showPhase = useCallback((phase: InitPhase, done?: number, total?: number) => setInitProgress((p) => advance(p, phaseProgress(phase, done, total))), []);

  // Studio Directory Paths State (Persistent Profile)
  const [paths, setPaths] = useState<StudioPathsUI>({
    pz_install_dir: '',
    workshop_dir: '',
    user_zomboid_dir: '',
    mod_list_ini_path: '',
    is_valid: false,
  });

  // Game-exact health check of the active list, shared by Mod List, Mod Health and the sidebar.
  const health = useModHealth(paths, mods);
  // html[data-game] / html[data-server]: where the game and the server are, for the looks.
  useRunStateAttrs(paths);

  /** Mods on in the list updated since the last session or waiting in Steam (offline count). */
  const [whatsNewCount, setWhatsNewCount] = useState(0);
  // "Since you last played" moves with every session, so the count is read again when the game
  // enters or leaves a save and when the window comes back; counted once, it kept a badge for
  // updates the player had already played with while the page itself showed nothing.
  const [whatsNewTick, setWhatsNewTick] = useState(0);
  useEffect(() => {
    const bump = () => setWhatsNewTick((n) => n + 1);
    const off = TauriService.listenLinkGameState(bump);
    window.addEventListener('focus', bump);
    window.addEventListener(SEEN_EVENT, bump);
    return () => {
      window.removeEventListener('focus', bump);
      window.removeEventListener(SEEN_EVENT, bump);
      void off.then((u) => u());
    };
  }, []);
  useEffect(() => {
    if (!paths.is_valid || !paths.user_zomboid_dir) return;
    // Updates marked as seen on the page stay there but leave the count.
    void TauriService.whatsNew(paths, false, null).then((w) => {
      const seen = readSeen();
      setWhatsNewCount(w ? w.items.filter((i) => i.active && !seen.has(updateKey(i))).length : 0);
    });
  }, [paths, mods, whatsNewTick]);
  // A new game build (pre-release out, now stable, game updated) is told once and counted too.
  const openCycles = useCycleNotice(paths, whatsNewTick);

  // ZombieBuddy's list of Java mods over the game's menu: hidden unless the player asked to see it
  // (Settings, with developer features). A value they set in the game themselves is left alone.
  useEffect(() => {
    if (!paths.is_valid || !paths.user_zomboid_dir) return;
    void TauriService.zbWatermark(paths, localStorage.getItem('pz_zb_watermark_show') === 'true', true)
      .then((state) => {
        // Said once, the first time the Studio hides it: it is another mod's option.
        if (state.changed && state.opacity === 0 && !localStorage.getItem('pz_zb_watermark_told')) {
          localStorage.setItem('pz_zb_watermark_told', '1');
          reportNotice(i18next.t('notices.zbListHidden'));
        }
      })
      .catch(() => undefined);
  }, [paths]);

  /**
   * Mod Health's warnings go to the game too: the Studio Link mod marks those mods in the game's
   * Mods screen, with the text on hover, in the language the Studio speaks. Only what Mod Health
   * itself puts under "what to do now" (act: error, recommended: warning): the game's card said
   * "29 warnings" while Mod Health said "nothing to do", counting what is only to know or what
   * the Studio already settled.
   */
  const healthIssues = health.report?.issues;
  useEffect(() => {
    if (!paths.is_valid || !paths.user_zomboid_dir || !healthIssues) return;
    const plain = (text: string) => text.replace(/`|\*\*/g, '').replace(/\s+/g, ' ').trim();
    // The issue code goes last (the Link reads it since 1.19.2): a file two mods ship is said there
    // as "Overrides" on the mod whose copy the game uses and "Overridden" on each of the others.
    const lines: [string, string, string, string][] = healthIssues
      .filter((i) => i.mod_id && ['act', 'recommended'].includes(issueStateOf(i)))
      .flatMap((i): [string, string, string, string][] => {
        const severity = issueStateOf(i) === 'act' ? 'error' : 'warning';
        if (i.code !== 'file_conflict') return [[severity, i.mod_id as string, plain(`${labelFor(i)}: ${issueText(i)}`), i.code]];
        const text = plain(issueText(i));
        return [[severity, i.mod_id as string, text, i.code], ...i.related.map((id): [string, string, string, string] => [severity, id, text, 'file_conflict_overridden'])];
      });
    void TauriService.writeLinkHealth(paths, lines);
  }, [paths, healthIssues, i18next.language]);

  /**
   * The Doctor's first words go to the game too: the Studio Link puts them on the main menu's card
   * (the last session that went badly, the warning before playing, errors that repeat). Written
   * again whenever the health check runs, so the card says what the app knew last, also when the
   * app is closed while the game runs.
   */
  useEffect(() => {
    if (!paths.is_valid || !paths.user_zomboid_dir || !healthIssues) return;
    const active = mods.filter((m) => m.enabled).map((m) => m.mod_id);
    const names = new Map(mods.map((m) => [m.mod_id, m.name]));
    void TauriService.brainOverview(paths, active).then((o) => {
      if (o) void TauriService.writeLinkDoctor(paths, doctorBrief(o, active, (id) => names.get(id) ?? o.names[id] ?? id, i18next.t));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paths, healthIssues, i18next.language]);

  /**
   * What each mod did to the last session's log, by the name the game writes. Read when the
   * paths are known and again when the game starts a new session, so the Mod List's row can say
   * "threw 413 times last session" without the Monitor open.
   */
  const [errorStats, setErrorStats] = useState<Map<string, ModErrorStat>>(new Map());
  /** Mod id -> how long its files took to load last session, read with the error stats. */
  const [loadTimes, setLoadTimes] = useState<Map<string, number>>(new Map());
  /** Each mod's share of the game's time in the last profiler measurement (%), when there is one. */
  const [gameShares, setGameShares] = useState<Map<string, number>>(new Map());

  /**
   * One list of favourites: the app's stars and the game's (its Mods screen keeps its own). Synced
   * when the mods are scanned, when the window comes back to the front and every 10 seconds, so a
   * star put in the game shows here soon after.
   */
  useEffect(() => {
    if (!paths.is_valid || !paths.user_zomboid_dir || mods.length === 0) return;
    const installed = mods
      .filter((m) => !m.not_installed)
      .map((m) => ({ mod_id: m.mod_id, workshop_id: m.workshop_id ?? null, name: m.name }));
    const run = () => void syncFavouritesWithGame(paths.user_zomboid_dir, installed);
    run();
    const timer = window.setInterval(run, 10000);
    window.addEventListener('focus', run);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', run);
    };
  }, [paths, mods]);

  /**
   * Where to support each installed mod's author, as the Mod List's inspector shows it: the links
   * in its changelog, then those in its Workshop description. Read again when the installed mods
   * change; the game's Mods screen shows them too.
   */
  const [supportByMod, setSupportByMod] = useState<Map<string, AuthorLink[]>>(new Map());
  const installedKey = mods.filter((m) => !m.not_installed).map((m) => m.mod_id).join('|');
  useEffect(() => {
    if (!paths.is_valid || !paths.user_zomboid_dir || !installedKey) return;
    let cancelled = false;
    const installed = mods.filter((m) => !m.not_installed);
    // The same ids, in the same order, as the inspector asks for: Steam's answer is shared.
    const ids = [...new Set(mods.map((m) => m.workshop_id).filter((id): id is string => !!id))].sort();
    void (async () => {
      const fromWorkshop = new Map<string, AuthorLink[]>();
      try {
        for (const item of await TauriService.workshopDetails(ids)) if (item.support?.length) fromWorkshop.set(item.workshop_id, item.support);
      } catch {
        // Offline: the changelogs' links still go.
      }
      const logs = await Promise.all(installed.map((m) => TauriService.modChangelog(paths, m.mod_id)));
      const out = new Map<string, AuthorLink[]>();
      installed.forEach((m, i) => {
        const links = mergeLinks(logs[i]?.links ?? [], m.workshop_id ? fromWorkshop.get(m.workshop_id) : undefined);
        if (links.length > 0) out.set(m.mod_id, links);
      });
      if (!cancelled) setSupportByMod(out);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paths, installedKey]);

  /**
   * The game's Mods screen has the app's filters while the app is used: each mod's origin, whether
   * it is a library and its tags, in the language the Studio speaks.
   */
  useEffect(() => {
    if (!paths.is_valid || !paths.user_zomboid_dir || mods.length === 0) return;
    const tags = modTagsOf(mods, errorStats, loadTimes, health.catalogById, issuesByModOf(healthIssues), gameShares);
    void TauriService.writeLinkMods(paths, linkModsText(mods, health.catalogById, tags, supportByMod));
  }, [paths, mods, healthIssues, health.catalogById, errorStats, loadTimes, gameShares, supportByMod, i18next.language]);
  const loadErrorStats = useCallback(async () => {
    if (!paths.is_valid) return;
    const list = await TauriService.modErrorStats(paths);
    setErrorStats(new Map(list.map((s) => [s.mod_name, s])));
    const times = await TauriService.modLoadTimes(paths);
    setLoadTimes(new Map(times.mods.map((t) => [t.mod_id, t.millis])));
    const profile = (await TauriService.profilerStatus(paths)).report;
    setGameShares(
      new Map(
        (profile && profile.window_ms > 0 ? profile.mods : []).flatMap((m) => (m.mod_id ? [[m.mod_id, (m.ms / profile!.window_ms) * 100] as [string, number]] : []))
      )
    );
  }, [paths]);
  useEffect(() => {
    void loadErrorStats();
  }, [loadErrorStats]);

  // Opening Mod Health does not check again by itself (a full check reads every file of every mod:
  // seconds on a long list, minutes on a PC short of memory). It says when it last checked and what
  // changed since (a mod updated, the game updated, a session played), read without opening files.
  useEffect(() => {
    if (activeTab === 'HEALTH') void health.lookForChanges();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);
  /** The issue a row's chip sent the player to: Mod Health scrolls to it and lights it up. */
  const [healthFocus, setHealthFocus] = useState<HealthIssue | null>(null);
  /** A Diagnóstico tab another screen sends the player to (the Doctor's steps, the header). */
  const [healthTabFocus, setHealthTabFocus] = useState<HealthTab | null>(null);
  // The live strip's click: the Monitor with its Live panel open and in view.
  const [liveFocus, setLiveFocus] = useState<number | null>(null);

  /** Whether the profiles were read once (until then "none active" is not known yet). */
  const [profilesRead, setProfilesRead] = useState(false);
  /** The welcome tour: once by itself on a new install, offered once to a PC that saw the old one, again from Help. */
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  /** The splash waits for a key or a click: the tour opens once it has left. */
  const [splashGone, setSplashGone] = useState(false);
  // Not waiting for the profiles: with no Zomboid folder found they are never read, and that
  // player needs the tour most.
  useEffect(() => {
    if (!isInitializing && splashGone && readTourStart() === 'open') setWelcomeOpen(true);
  }, [isInitializing, splashGone]);
  useEffect(() => {
    const open = () => setWelcomeOpen(true);
    window.addEventListener(SHOW_WELCOME_EVENT, open);
    return () => window.removeEventListener(SHOW_WELCOME_EVENT, open);
  }, []);
  // A help reference asks for a screen whose part is not in front.
  useEffect(() => {
    const go = (e: Event) => {
      const screen = (e as CustomEvent<{ screen?: ActiveTab }>).detail?.screen;
      if (screen) setActiveTab(screen);
    };
    window.addEventListener(HELP_REVEAL_EVENT, go);
    return () => window.removeEventListener(HELP_REVEAL_EVENT, go);
  }, []);
  // "How to delete it" under a copy: the Studio's copies, in Diagnostics > Disk.
  useEffect(() => {
    const go = () => {
      showHealthTab('disk');
    };
    window.addEventListener(OPEN_COPIES_EVENT, go);
    return () => window.removeEventListener(OPEN_COPIES_EVENT, go);
  }, []);
  const refreshActiveProfile = useCallback(async (customUserDir?: string): Promise<AppProfile | null> => {
    const userDir = customUserDir || paths.user_zomboid_dir;
    if (userDir) {
      try {
        const list: AppProfile[] = await TauriService.listInstances(userDir);
        const active = list.find((i) => i.is_active) || null;
        setProfiles(list);
        setActiveProfile(active);
        setProfilesRead(true);
        return active;
      } catch (err) {
        console.error('Error listing profiles:', err);
        return null;
      }
    }
    return null;
  }, [paths.user_zomboid_dir]);

  // Every screen but the Hub, Profiles and Settings is about a profile (the sidebar locks them
  // without one): with none active, whatever was open goes back to the Hub.
  useEffect(() => {
    if (profilesRead && !activeProfile && activeTab !== 'PROFILES' && activeTab !== 'SETTINGS' && activeTab !== 'HOME') show('HOME');
  }, [profilesRead, activeProfile, activeTab]);
  // Switching Simple / Complete keeps the screen in front when the new mode shows it, else goes
  // to that mode's front page.
  const shownMode = useRef(uiMode);
  useEffect(() => {
    if (shownMode.current === uiMode) return;
    shownMode.current = uiMode;
    setActiveTab((tab) => tabAfterSwitch(tab, uiMode));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uiMode]);

  // Load saved profile or auto-detect paths from Rust backend on initial load
  useEffect(() => {
    const initPaths = async () => {
      try {
        setInitStatusMessage(i18next.t('app.init.paths'));
        showPhase('paths');
        const savedProfile = await TauriService.loadSavedPathsProfile();
        setPaths(savedProfile);

        if (savedProfile.is_valid) {
          setInitStatusMessage(i18next.t('app.init.reading'));
          showPhase('profiles');
          const active = await refreshActiveProfile(savedProfile.user_zomboid_dir);

          setInitStatusMessage(i18next.t('app.init.looking'));
          showPhase('mods');
          let rolled = 0;
          const stopWatching = await TauriService.listenScanProgress((tick) => {
            showPhase('mods', tick.done, tick.total);
            if (tick.total > 0) setInitStatusMessage(i18next.t('app.init.counted', { done: Math.min(tick.done, tick.total), total: tick.total }));
            if (tick.names.length === 0) return;
            const first = rolled;
            rolled += tick.names.length;
            setInitNames((list) => rollNames(list, tick.names, first));
          }).catch(() => null);
          const allSubscribedMods = await TauriService.scanAllInstalledMods(savedProfile).finally(() => stopWatching?.());
          if (allSubscribedMods.length > 0) {
            setMods([...allSubscribedMods]);
            setInitStatusMessage(i18next.t('app.init.loaded', { count: allSubscribedMods.length }));
          }
          setConflicts([]);
          showPhase('opening');

          // The Hub, or the module of a profile chosen in Settings (switched on first when needed).
          const choice = readStart(localStorage.getItem(START_KEY), localStorage.getItem(OLD_START_KEY));
          const list = choice.kind === 'module' && choice.profile !== 'active' ? await TauriService.listInstances(savedProfile.user_zomboid_dir).catch(() => [] as AppProfile[]) : [];
          const named = list.find((p) => choice.kind === 'module' && p.id === choice.profile);
          const step = startStep(choice, {
            mode: readUiMode(),
            developer: readDevChoice(),
            activeId: active?.id ?? null,
            profileIds: list.map((p) => p.id),
            gameRunning: named && !named.is_active ? (await TauriService.gameStatus()) !== null : false,
          });
          const noteFor = (reason: StartNoteData['reason'], error?: string): StartNoteData | null =>
            choice.kind === 'module' ? { reason, module: moduleKey(choice.module), name: named?.name ?? choice.profileName, error } : null;
          if ('reason' in step) {
            setStartNote(noteFor(step.reason));
            show('HOME');
          } else if (step.activate && named) {
            setInitStatusMessage(i18next.t('settings.startAt.switching', { name: named.name }));
            const done = await activateAtStart(savedProfile, named, allSubscribedMods);
            if ('mods' in done) {
              setMods(done.mods);
              await refreshActiveProfile(savedProfile.user_zomboid_dir);
              show(step.tab);
            } else {
              setStartNote(noteFor(done.reason, done.error));
              show('HOME');
            }
          } else {
            show(step.tab);
          }
        } else {
          setInitStatusMessage(i18next.t('app.init.setup'));
          showPhase('opening');
        }

        setInitStatusMessage(i18next.t('app.init.done'));
        showPhase('ready');
      } catch (e) {
        console.error('Initialization error:', e);
      } finally {
        // Long enough for the bar to be seen full; someone who skipped the intro is waiting.
        setTimeout(() => {
          setIsInitializing(false);
        }, 150);
      }
    };
    initPaths();
    // The console keeps streaming from the start, whichever tab is in front.
    startLiveConsole();
  }, []);


  // Listen to realtime sandbox logs & error cards from Rust watcher
  useEffect(() => {
    let unlistenErrorCards: (() => void) | undefined;

    TauriService.listenSandboxErrorCards((card) => {
      setErrorCards((prev) => {
        // A card that comes again with the same id says more than it did (a mod's texts the game
        // could not format, one more of them): it takes the place of the one shown.
        const shownAt = prev.findIndex((c) => c.id === card.id);
        if (shownAt >= 0) return prev.map((c, i) => (i === shownAt ? card : c));
        // One card per problem: the same shape of line again is the same problem. The title
        // alone used to decide, which folded three different lines of one mod into one card.
        // Two mods with the same shape of line are two problems (a bare % in each one's texts).
        const shape = errorShape(card.raw_error);
        const isDuplicate = prev.some(
          (c) =>
            ((c.log ?? '') === (card.log ?? '') && c.title === card.title && errorShape(c.raw_error) === shape && (c.mod_name ?? '') === (card.mod_name ?? '')) ||
            ((c.log ?? '') === (card.log ?? '') && c.polyfill_rule_id_suggestion && c.polyfill_rule_id_suggestion === card.polyfill_rule_id_suggestion)
        );
        if (isDuplicate) return prev;

        return [card, ...prev];
      });
    }).then((unlisten) => {
      unlistenErrorCards = unlisten;
    });

    // A relaunch writes a fresh console.txt: the cards are this session's, so the last one's go.
    let unlistenSession: (() => void) | undefined;
    TauriService.listenSandboxSessionStarted(() => {
      // The game's log started over: its cards go, the server's and player 2's stay.
      setErrorCards((prev) => prev.filter((c) => c.log));
      void loadErrorStats();
    }).then((unlisten) => {
      unlistenSession = unlisten;
    });
    let unlistenOtherSession: (() => void) | undefined;
    TauriService.listenLogSessionStarted((log) => setErrorCards((prev) => prev.filter((c) => c.log !== log))).then((unlisten) => {
      unlistenOtherSession = unlisten;
    });

    return () => {
      if (unlistenErrorCards) unlistenErrorCards();
      if (unlistenSession) unlistenSession();
      if (unlistenOtherSession) unlistenOtherSession();
    };
  }, []);

  // Accepting the game's Mods screen changes the active profile: show it the way the game left it.
  const pathsRef = useRef(paths);
  pathsRef.current = paths;
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    // A background job of the Studio panicked: shown like any failure, with where it happened.
    let unlistenPanic: (() => void) | null = null;
    TauriService.listenStudioPanic((text) => reportBackendError('Studio background job', text)).then((u) => {
      unlistenPanic = u;
    });
    // A launch-file change the game kept from happening while it ran, made once it closed.
    let unlistenAgents: (() => void) | null = null;
    TauriService.listenJavaAgentsSynced((changes) => {
      if (changes.removed.length === 0 && changes.restored.length === 0) return;
      reportNotice(i18next.t('notices.javaAgentsLater', {
        on: changes.restored.join(', ') || '-',
        off: changes.removed.join(', ') || '-',
      }));
    }).then((u) => {
      unlistenAgents = u;
    });
    // The game's error notice: "See in the Studio" opens the Monitor, which has the error's card.
    let unlistenNavigate: (() => void) | null = null;
    TauriService.listenStudioNavigate((asked) => {
      // Player 2's game of a multiplayer test: its console and cards, not player 1's.
      const { player2, payload: screen } = splitNoticePlayer(asked);
      if (screen === 'monitor') {
        show('MONITOR');
        if (player2) setMonitorFocus({ error: null, token: Date.now(), player2 });
      }
      // Link 1.21.3+: the error the notice showed comes after plain "monitor", for its card.
      const noticed = parseNoticePayload(screen);
      if (noticed) {
        setMonitorFocus({ error: noticed, token: Date.now(), player2 });
        show('MONITOR');
      }
      // Joining a server failed over a mod's version: What's new has its updates.
      if (screen === 'whats-new') show('WHATS_NEW');
    }).then((u) => {
      unlistenNavigate = u;
    });
    // The game's Mods screen, the MCP server, a script or Steam changed the profiles, notes or
    // installed mods: every screen reads its lists again, as after a change made in the app.
    TauriService.listenProfileChangedInGame(async () => {
      const current = pathsRef.current;
      if (!current.is_valid) return;
      await refreshActiveProfile(current.user_zomboid_dir);
      const scanned = await TauriService.scanAllInstalledMods(current);
      if (scanned.length > 0) setMods([...scanned]);
      noteChange('other');
    }).then((u) => {
      unlisten = u;
    });
    return () => {
      if (unlisten) unlisten();
      if (unlistenAgents) unlistenAgents();
      if (unlistenPanic) unlistenPanic();
      if (unlistenNavigate) unlistenNavigate();
    };
  }, [refreshActiveProfile]);



  /** `packageFolder` is the package the Merger has open, whose saved merges should be shown. */
  const handleRescan = async (packageFolder?: string) => {
    if (paths.is_valid) {
      const scannedConflicts = await TauriService.scanConflicts(paths, packageFolder ?? openedPackageFolder);
      setConflicts(scannedConflicts);
      const allSubscribedMods = await TauriService.scanAllInstalledMods(paths);
      if (allSubscribedMods.length > 0) {
        setMods([...allSubscribedMods]);
      }
    }
  };

  const handleRefreshMods = async () => {
    if (paths.is_valid) {
      const allSubscribedMods = await TauriService.scanAllInstalledMods(paths);
      setMods([...allSubscribedMods]);
    }
  };

  // A write anywhere (services/changes.ts): the mods and the profiles are read again a moment
  // later, so every screen shows what the button just did without being opened again. Through
  // a ref, since the listener lives as long as the app and these two change with the paths.
  const refreshAfterChange = useRef<{ mods: () => Promise<void>; profiles: () => Promise<unknown> }>({ mods: async () => undefined, profiles: async () => undefined });
  refreshAfterChange.current = { mods: handleRefreshMods, profiles: refreshActiveProfile };
  useEffect(() => {
    const pending = new Set<ChangeScope>();
    let timer: number | undefined;
    return onChange((scope) => {
      pending.add(scope);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const scopes = [...pending];
        pending.clear();
        if (scopes.includes('mods')) void refreshAfterChange.current.mods();
        if (scopes.includes('profiles') || scopes.includes('mods')) void refreshAfterChange.current.profiles();
      }, 300);
    });
  }, []);

  /**
   * Workshop items subscribed from Browse that Steam is still downloading, with the profile that
   * was active then. Steam downloads in the background, so the list is read again every few
   * seconds until each item lands; its mods then join that profile, switched off (an item can
   * hold several mods, and which to switch on is the player's call). After 20 minutes the Studio
   * stops waiting; anything that lands later is in "Showing everything".
   *
   * A collection turned into a profile of its own names that profile instead (`enable`: what lands
   * goes in switched on, the profile on or not), and waits longer: hundreds of items take Steam hours.
   */
  // Kept across a restart: Steam goes on downloading with the Studio closed, and what landed
  // meanwhile still joins its profile on the next start (the first scan finds it).
  const [awaitedItems, setAwaitedItems] = useState<Map<string, { profileId: string | null; since: number; enable?: boolean; patienceMs?: number }>>(() => {
    try {
      return new Map(JSON.parse(localStorage.getItem('pz_awaited_workshop_items') ?? '[]'));
    } catch {
      return new Map();
    }
  });
  useEffect(() => {
    if (awaitedItems.size === 0) localStorage.removeItem('pz_awaited_workshop_items');
    else localStorage.setItem('pz_awaited_workshop_items', JSON.stringify([...awaitedItems]));
  }, [awaitedItems]);
  /** How many items each profile of its own was waiting for in all: "120 of 286 arrived" at the bottom. */
  const [batchTotals, setBatchTotals] = useState<Record<string, number>>(() => {
    try {
      return JSON.parse(localStorage.getItem('pz_awaited_batches') ?? '{}');
    } catch {
      return {};
    }
  });
  useEffect(() => {
    // A batch with nothing left to wait for is over.
    const waiting = new Set([...awaitedItems.values()].map((w) => w.profileId));
    const kept = Object.fromEntries(Object.entries(batchTotals).filter(([pid]) => waiting.has(pid)));
    if (Object.keys(kept).length !== Object.keys(batchTotals).length) setBatchTotals(kept);
    localStorage.setItem('pz_awaited_batches', JSON.stringify(kept));
  }, [awaitedItems, batchTotals]);
  const downloadBatches = useMemo(
    () =>
      Object.entries(batchTotals).map(([pid, total]) => ({
        profileId: pid,
        name: profiles.find((p) => p.id === pid)?.name ?? pid,
        total,
        left: [...awaitedItems.values()].filter((w) => w.profileId === pid).length,
      })),
    [batchTotals, awaitedItems, profiles]
  );
  /** Opens the Downloads page (from the bar, or a mod's own download badge). */
  const openDownloads = useCallback(() => show('DOWNLOADS'), []);
  /** Items taken out on the Downloads page: nothing waits for them any more. */
  const stopWaitingFor = useCallback((workshopIds: string[]) => {
    setAwaitedItems((prev) => new Map([...prev].filter(([id]) => !workshopIds.includes(id))));
  }, []);
  /** Stops waiting for what a profile still waits on (the player's call, from the downloads bar). */
  const stopWaiting = useCallback((profileId: string) => {
    setAwaitedItems((prev) => new Map([...prev].filter(([, w]) => w.profileId !== profileId)));
  }, []);
  // Waited for since before the Studio skipped them: a collection inside a collection, an item
  // Steam no longer has. Neither lands as a mod, so they are let go once, at start.
  const checkedAwaited = useRef(false);
  useEffect(() => {
    if (checkedAwaited.current || awaitedItems.size === 0) return;
    checkedAwaited.current = true;
    TauriService.workshopDetails([...awaitedItems.keys()])
      .then((details) => {
        const never = new Set(details.filter((d) => d.is_collection || !d.found || d.banned).map((d) => d.workshop_id));
        if (never.size > 0) setAwaitedItems((prev) => new Map([...prev].filter(([id]) => !never.has(id))));
      })
      .catch(() => undefined);
  }, [awaitedItems]);
  const handleSubscribed = useCallback(
    (workshopIds: string[], target?: { profileId: string; enable: boolean }) => {
      if (target) setBatchTotals((prev) => ({ ...prev, [target.profileId]: (prev[target.profileId] ?? 0) + workshopIds.length }));
      setAwaitedItems((prev) => {
        const next = new Map(prev);
        for (const id of workshopIds)
          next.set(id, target
            ? { profileId: target.profileId, since: Date.now(), enable: target.enable, patienceMs: 6 * 60 * 60 * 1000 }
            : { profileId: activeProfile?.id ?? null, since: Date.now() });
        return next;
      });
    },
    [activeProfile]
  );
  useEffect(() => {
    if (awaitedItems.size === 0 || !paths.is_valid) return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      const scanned = await TauriService.scanAllInstalledMods(paths).catch(() => null);
      if (cancelled || !scanned) return;
      const landed = new Map<string, string[]>(); // profile id -> mod ids that arrived
      const switchOn = new Set<string>(); // profiles whose arrivals go in switched on
      // Of an item's mods that rule each other out (alternatives), only one goes on (collectionPick).
      const leftOff = new Set<string>();
      const done: string[] = [];
      for (const [itemId, wait] of awaitedItems) {
        const arrived = scanned.filter((m) => m.workshop_id === itemId).map((m) => m.mod_id);
        if (arrived.length > 0) {
          done.push(itemId);
          if (wait.profileId) landed.set(wait.profileId, [...(landed.get(wait.profileId) ?? []), ...arrived]);
          if (wait.profileId && wait.enable) {
            switchOn.add(wait.profileId);
            pickCollectionMods([itemId], scanned).off.forEach((id) => leftOff.add(id));
          }
        } else if (Date.now() - wait.since > (wait.patienceMs ?? 20 * 60 * 1000)) {
          done.push(itemId);
        }
      }
      if (done.length === 0) return;
      setMods([...scanned]);
      const fresh: AppProfile[] = await TauriService.listInstances(paths.user_zomboid_dir).catch(() => []);
      for (const [profileId, modIds] of landed) {
        const profile = fresh.find((p) => p.id === profileId);
        if (!profile) continue;
        const members = profileMembers(profile);
        const added = modIds.filter((id) => !members.includes(id));
        if (switchOn.has(profileId) && !profile.is_active) {
          // A collection's own profile: what arrives is part of it, switched on, at the end of its order.
          const on = modIds.filter((id) => !profile.active_mod_ids.includes(id) && !leftOff.has(id));
          if (on.length > 0 || added.length > 0) {
            await TauriService.updateInstance(paths.user_zomboid_dir, {
              ...profile,
              // Every mod that arrived belongs to the profile; the alternatives left off stay in it, off.
              members: [...members, ...added],
              active_mod_ids: [...profile.active_mod_ids, ...on],
              load_order: [...profile.load_order, ...modIds.filter((id) => !profile.load_order.includes(id))],
            }).catch(() => null);
          }
          continue;
        }
        if (added.length > 0) {
          await TauriService.setProfileMembers(paths.user_zomboid_dir, profileId, [...members, ...added]).catch(() => null);
        }
        // In the profile that is on, what arrived goes on too, with what it needs before it.
        if (profile.is_active) {
          const updated = enableWithRequirements(scanned, modIds.filter((id) => !leftOff.has(id)));
          if (updated.some((m, i) => m.enabled !== scanned[i]?.enabled || m.mod_id !== scanned[i]?.mod_id)) {
            setMods(updated);
            autoPersistProfileChanges(updated);
          }
        }
      }
      void refreshActiveProfile();
      setAwaitedItems((prev) => {
        const next = new Map(prev);
        for (const id of done) next.delete(id);
        return next;
      });
      // Reading every installed mod is not free: with hundreds on the way, less often.
    }, awaitedItems.size > 50 ? 15000 : 6000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [awaitedItems, paths, refreshActiveProfile]);

  /**
   * Turns a Workshop collection into a profile: the mods you have installed from its items, kept
   * in the order your list already has them, so switching to the profile is one click. Items you
   * are not subscribed to cannot go in — there is nothing on disk to switch on — so they are
   * counted and named instead, and the collection's own Subscribe button is the way to get them.
   */
  /** Which half of the Servers screen is shown: joining someone's server, or hosting one. */
  const [serversView, setServersView] = useState<'PUBLIC' | 'MINE' | 'HOST'>('PUBLIC');

  /** A profile with the mods a server loaded, in its order. */
  /** Explore Mods, on one Workshop item / on a Workshop search. */
  const openInBrowser = (workshopId: string) => openWorkshopWindow('workshop', workshopId);
  /** Explore Mods, on My lists > Favorites (the starred mods of every profile). */
  const [browseFavorites, setBrowseFavorites] = useState(0);
  const openFavorites = () => {
    setBrowseFavorites((n) => n + 1);
    show('BROWSE');
  };
  const searchInBrowser = (text: string) => {
    setBrowseFocusSearch(text);
    show('BROWSE');
  };

  const handleMakeProfileFromServer = async (name: string, modIds: string[], announcedOf?: number, server?: { address: string; name: string }) => {
    const installed = new Set(mods.map((m) => m.mod_id));
    const missing = modIds.filter((id) => !installed.has(id));
    const partial = announcedOf ? i18next.t('join.profilePartial', { count: modIds.length, total: announcedOf }) : '';
    const ok = (await ask(i18next.t(announcedOf ? 'join.profileConfirmAnnounced' : 'join.profileConfirm', { name, count: modIds.length, missing: (missing.length > 0 ? i18next.t('join.profileMissing', { count: missing.length }) : '') + partial })));
    if (!ok) return;
    try {
      const made = await TauriService.createInstance(paths.user_zomboid_dir, name, i18next.t('join.profileDescription'), modIds, modIds);
      // The server's pane then says it has a profile of its own.
      if (server && made?.id) await TauriService.setServerMadeProfile(paths, server.address, server.name, made.id);
      await refreshActiveProfile();
      show('PROFILES');
    } catch (err) {
      reportBackendError('Making the profile', err);
    }
  };

/**
   * A Workshop collection as a profile of its own, made now: the mods already installed from its
   * items go in switched on, in the collection's order; the profile on stays on. Returns the new
   * profile's id (Browse then subscribes to what is missing, which lands in it), or null.
   */
  const handleCollectionProfile = async (name: string, workshopIds: string[], collectionId?: string): Promise<string | null> => {
    const byItem = new Map<string, string[]>();
    for (const m of mods) if (m.workshop_id) byItem.set(m.workshop_id, [...(byItem.get(m.workshop_id) ?? []), m.mod_id]);
    // On: every mod of the items, but one of each group of alternatives (collectionPick).
    const pick = pickCollectionMods(workshopIds, mods);
    const ids = pick.on;
    const missing = workshopIds.filter((w) => !byItem.has(w)).length;
    // A profile made from this collection before (its description names it): taken up again, not made twice.
    const before = collectionId ? profiles.find((p) => (p.description ?? '').includes(collectionId)) : undefined;
    if (before) {
      if (missing === 0) {
        reportNotice(i18next.t('app.collection.allThere', { name: before.name }));
        return null;
      }
      return (await ask(i18next.t('app.collection.resume', { name: before.name, count: missing }))) ? before.id : null;
    }
    const wanted = (await askText(
      i18next.t('app.collection.confirmNew', {
        installed: ids.length,
        missing: missing > 0 ? i18next.t('app.collection.missingNew', { count: missing }) : '',
        active: activeProfile?.name ?? '-',
      }),
      name
    ));
    if (wanted === null || !wanted.trim()) return null;
    try {
      const made = await TauriService.createInstance(
        paths.user_zomboid_dir,
        wanted.trim(),
        collectionId ? `${i18next.t('app.collection.description')} · ${collectionId}` : i18next.t('app.collection.description'),
        ids,
        [...ids, ...pick.off]
      );
      if (made?.id && pick.off.length > 0) {
        // The alternatives left off belong to the profile too, switched off, for the player to swap.
        await TauriService.setProfileMembers(paths.user_zomboid_dir, made.id, [...ids, ...pick.off]).catch(() => null);
        void inform(
          i18next.t('app.collection.alternatives', {
            count: pick.choices.length,
            list: pick.choices.map((c) => i18next.t('app.collection.alternativeLine', { picked: c.picked, left: c.left.join(', ') })).join('\n'),
          })
        );
      }
      await refreshActiveProfile();
      return made?.id ?? null;
    } catch (err) {
      reportBackendError('Making the profile', err);
      return null;
    }
  };

  const handleMakeProfileFromCollection = async (name: string, workshopIds: string[]) => {
    const wanted = new Set(workshopIds);
    const included = mods.filter((m) => m.workshop_id && wanted.has(m.workshop_id));
    const haveItem = new Set(included.map((m) => m.workshop_id as string));
    const missing = workshopIds.filter((id) => !haveItem.has(id));

    if (included.length === 0) {
      void inform(i18next.t('app.collection.noneInstalled', { count: workshopIds.length, name }));
      return;
    }
    const ok = (await ask(i18next.t('app.collection.confirm', { name, count: included.length, missing: missing.length > 0 ? i18next.t('app.collection.missing', { count: missing.length }) : '' })));
    if (!ok) return;

    try {
      const ids = included.map((m) => m.mod_id);
      await TauriService.createInstance(paths.user_zomboid_dir, name, i18next.t('app.collection.description'), ids, ids);
      await refreshActiveProfile();
      show('PROFILES');
    } catch (err) {
      reportBackendError('Making the profile', err);
    }
  };

  // Auto-refresh mod list when switching to MOD_LIST tab to reflect external additions/unsubscriptions
  useEffect(() => {
    if (activeTab === 'MOD_LIST' && paths.is_valid) {
      handleRefreshMods();
    }
  }, [activeTab]);

  const handleLoadMockups = (mockups: VfsConflict[]) => {
    setConflicts(mockups);
  };

  const handleLoadModMockups = (mockMods: ModInfo[]) => {
    setMods(mockMods);
  };

  // Auto-Merge All conflicts into the selected package (or the default one) on disk.
  // Returns whether the package was written, so callers only report success when it was.
  /** After a publish: the files left out because two mods change the same lines and nobody chose yet. */
  const tellWaiting = (waiting: VfsConflict[]) => {
    if (waiting.length === 0) return;
    const names = waiting.slice(0, 12).map((c) => `• ${c.relative_path} (${c.competing_mods.map((m) => m.mod_name).join(' / ')})`).join('\n');
    void inform(i18next.t('merger.waiting', { count: waiting.length, list: names + (waiting.length > 12 ? '\n…' : '') }));
  };

/**
   * The patch made new again for the list as it is now: its conflicts read afresh (the decisions
   * kept with the package come back as they were), then published with what is decided or merges
   * by itself; what now needs a choice is said, and left out.
   */
  /**
   * After a publish: a package belongs to the profile it was built for, so when the one asked for
   * was another profile's the backend published this profile's own instead. The Merger follows
   * it. Returns the folder published.
   */
  const followPublished = (asked: string | undefined, result: MasterPatchResultUI): string => {
    const folder = result.package_folder || asked || 'Z_PZModStudio_MergedPatch';
    if (result.instead_of) setOpenedPackageFolder((open) => (open === result.instead_of ? folder : open));
    return folder;
  };

  /** Resolves to the package folder published, or false when nothing was. */
  const handleUpdatePatch = async (packageFolderName: string): Promise<string | false> => {
    if (!paths.is_valid) return false;
    try {
      const fresh = await TauriService.scanConflicts(paths, packageFolderName);
      setConflicts(fresh);
      // A decided file a mod changed since (Mod Health's file_conflict_stale) is asked again.
      const stalePaths = new Set((health.report?.issues ?? []).filter((i) => i.code === 'file_conflict_stale').map((i) => i.params?.path ?? '').filter(Boolean));
      const plan = publishPlan(fresh, { stalePaths });
      const result = await TauriService.generateMasterPatch({
        workshop_dir: paths.workshop_dir,
        pz_install_dir: paths.pz_install_dir,
        user_zomboid_dir: paths.user_zomboid_dir,
        mod_list_ini_path: paths.mod_list_ini_path,
        merged_files: plan.ship,
        package_folder_name: packageFolderName,
      });
      if (!result.success) return false;
      const waitingIds = new Set(plan.waiting.map((c) => c.id));
      setConflicts(fresh.map((c) => (waitingIds.has(c.id) ? c : { ...c, status: 'RESOLVED' as const })));
      tellWaiting(plan.waiting);
      await handleRefreshMods();
      void health.recheck();
      return followPublished(packageFolderName, result);
    } catch {
      return false;
    }
  };

  const handleAutoMergeAll = async (packageFolderName?: string): Promise<string | false> => {
    if (!paths.is_valid) {
      void inform(i18next.t('app.pathsFirst'));
      return false;
    }

    try {

      // Only what was decided or merges without a decision (publishPlan): the rest waits for a choice.
      const plan = publishPlan(conflicts);
      const mergedFiles = plan.ship;

      const result = await TauriService.generateMasterPatch({
        workshop_dir: paths.workshop_dir,
        pz_install_dir: paths.pz_install_dir,
        user_zomboid_dir: paths.user_zomboid_dir,
        mod_list_ini_path: paths.mod_list_ini_path,
        merged_files: mergedFiles,
        // None named: the backend picks the active profile's package.
        package_folder_name: packageFolderName || undefined,
      });
      if (!result.success) return false;
      tellWaiting(plan.waiting);

      setAutoMergeResultModal({
        patch_mod_dir: result.patch_mod_dir,
        total_conflicts: conflicts.length,
        files_written: result.files_written,
        polyfill_shim_written: result.polyfill_shim_written,
      });

      await handleRefreshMods();
      return followPublished(packageFolderName, result);
    } catch {
      // Already shown to the user by TauriService.
      return false;
    }
  };

  // Writes the merge package to disk and puts it in the mod list the game reads.
  const handleOptimizeAndResolve = async (packageFolderName?: string): Promise<string | false> => {
    const totalCount = conflicts.length;

    // Call Rust to generate synthetic Master Patch mod on disk
    if (paths.is_valid && paths.user_zomboid_dir) {
      // Only what was decided or merges without a decision (publishPlan): the rest waits for a choice.
      const plan = publishPlan(conflicts);
      const mergedFilesPayload = plan.ship;


      let result;
      try {
        result = await TauriService.generateMasterPatch({
          workshop_dir: paths.workshop_dir,
          pz_install_dir: paths.pz_install_dir,
          user_zomboid_dir: paths.user_zomboid_dir,
          mod_list_ini_path: paths.mod_list_ini_path,
          merged_files: mergedFilesPayload,
          package_folder_name: packageFolderName,
        });
      } catch {
        return false; // Already shown to the user by TauriService; conflicts stay unresolved.
      }
      if (!result.success) return false;

      // What went in is settled; what waits for a choice stays as it was.
      const waitingIds = new Set(plan.waiting.map((c) => c.id));
      setConflicts((prev) => prev.map((c) => (waitingIds.has(c.id) ? c : { ...c, status: 'RESOLVED' as const })));
      tellWaiting(plan.waiting);

      // Refresh installed mods so the newly published package appears in the Mod List tab immediately
      const allSubscribedMods = await TauriService.scanAllInstalledMods(paths);
      if (allSubscribedMods.length > 0) {
        setMods([...allSubscribedMods]);
      }

      setAutoMergeResultModal({
        patch_mod_dir: result.patch_mod_dir,
        total_conflicts: totalCount,
        files_written: result.files_written,
        polyfill_shim_written: result.polyfill_shim_written,
      });
      return followPublished(packageFolderName, result);
    }
    return false;
  };

  const [pendingLaunchMode, setPendingLaunchMode] = useState<GameLaunchMode | null>(null);
  /** Where the launch going on goes (the launcher's Custom): read by executeLaunch, which a
   * warning dialog may call later. */
  const launchTargetRef = useRef<LaunchTarget>({ kind: 'menu' });
  /** The build the launch going on starts when it is not Steam's stable install (a frozen copy). */
  const launchBuildRef = useRef<BuildChoice | null>(null);
  // Read again on every launch: Settings can switch them while the app is open.
  const [skipNoMergeWarning, setSkipNoMergeWarning] = useState<boolean>(() => localStorage.getItem('pz_skip_no_merge_warning') === 'true');
  const [skipDefinitionWarning, setSkipDefinitionWarning] = useState<boolean>(() => localStorage.getItem('pz_skip_definition_warning') === 'true');

  /** Files the active mods share that the active package does not merge, or merges from older copies. */
  const unmergedFiles = (health.report?.issues ?? []).filter((i) => i.code === 'file_conflict' || i.code === 'file_conflict_stale');
  /** Items, recipes or texts two active mods define differently, with no package settling which wins
   * (or settled before a mod changed). Not broken, the last mod decides: so a softer notice. */
  // Only what asks for something stops Play: a merge made from older copies of the mods. A plain
  // difference (the last mod wins, nothing breaks) is good to know in Diagnostics, not a stop.
  const unsettledDefinitions = (health.report?.issues ?? []).filter((i) =>
    ['script_definition_stale', 'translation_stale'].includes(i.code));

  const executeLaunch = async (mode: GameLaunchMode = 'DEBUG_FULLSCREEN', onlyIds?: string[]) => {
    try {
      // A search for the guilty mod owns the game's list: Play launches its trial as it is, and a
      // launch with a list of its own waits until the search is stopped.
      const hunt = await TauriService.bisectState(paths);
      if (hunt && hunt.phase !== 'Done') {
        if (onlyIds) {
          reportBackendError(i18next.t('monitor.bisect.title'), BISECT_LIST_HELD);
          return;
        }
      } else {
        // A caller that has just changed the list passes it: `mods` here is still the old render's.
        const activeModIds = onlyIds ?? mods.filter((m) => m.enabled).map((m) => m.mod_id);
        await TauriService.writeModListIni(paths.mod_list_ini_path, activeModIds);
      }

      // The save the Link loads at the main menu (Custom), or none: a request left from an
      // earlier launch must not load a save now.
      const target = launchTargetRef.current;
      try {
        await TauriService.setLaunchSave(paths, target.kind === 'save' ? target.id : null);
      } catch (err) {
        if (target.kind === 'save') {
          reportBackendError(i18next.t('header.target.saveFailed', { name: target.label }), err);
          return;
        }
      }

      const build = launchBuildRef.current;
      if (build) {
        await startBuild(build, mode);
      } else {
        await TauriService.launchSandbox({
          pz_install_dir: paths.pz_install_dir,
          user_zomboid_dir: paths.user_zomboid_dir,
          test_mode: mode,
        });
      }

      // The profile now carries the build it was played on, for the day the game is updated
      // (Steam's install only: a frozen copy is not the installed build).
      if (activeProfile && !build) {
        await TauriService.markProfilePlayed(paths.user_zomboid_dir, activeProfile.id);
        void refreshActiveProfile();
      }

      // Simple keeps the player where they are: the Monitor is a Complete screen.
      if ((mode.includes('DEBUG') || mode === 'MONITORED' || mode === 'WINDOWED') && readUiMode() !== 'simple') {
        show('MONITOR');
      }
    } catch {
      // The failed step (saving the mod list or launching) was already shown by TauriService;
      // the game is not started with a mod list that was not saved.
    }
  };

  /** Starts one build through game_builds; a failure is told and stops the launch. */
  const startBuild = async (build: BuildChoice, mode: GameLaunchMode) => {
    try {
      await BuildsApi.launch(paths, build.key, mode);
      window.dispatchEvent(new Event(LAUNCHED_EVENT));
    } catch (err) {
      reportBackendError(i18next.t('builds.play.failed', { name: choiceLabel(build, i18next.t) }), problemText(errText(err), i18next.t));
      throw err;
    }
  };

  const handleRunSandbox = async (mode: GameLaunchMode = 'DEBUG_FULLSCREEN', target: LaunchTarget = { kind: 'menu' }) => {
    launchTargetRef.current = target;
    // Which build Play starts: the pre-release only ever with its own data folder, a frozen
    // stable with the Zomboid folder. Without a choice it is Steam's install, as always.
    const build = await BuildsApi.view(paths).then((v) => pickChoice(v, localStorage.getItem(SAVED_KEY))).catch(() => null);
    launchBuildRef.current = null;
    if (build?.problem) {
      reportNotice(problemText(build.problem, i18next.t));
      openGameBuilds(problemCode(build.problem) === 'data_missing' ? 'data' : '');
      return;
    }
    if (needsBuildRoute(build) && target.kind === 'server') {
      reportNotice(i18next.t('builds.play.menuOnly'));
      return;
    }
    if (build && build.data === 'prerelease') {
      // Nothing of the stable profile applies there: its list was built when the folder was made.
      if (target.kind !== 'menu') {
        reportNotice(i18next.t('builds.play.menuOnly'));
        return;
      }
      await startBuild(build, mode).catch(() => undefined);
      return;
    }
    if (needsBuildRoute(build)) launchBuildRef.current = build;
    // A server loads its own mods: none of the list's checks apply. Joined the way Servers does
    // (kept password, username, Favorites), in the launcher's mode.
    if (target.kind === 'server') {
      try {
        await TauriService.joinServer(paths, target.address, target.name, null, null, mode);
        if (mode.includes('DEBUG') && readUiMode() !== 'simple') show('MONITOR');
      } catch (err) {
        reportBackendError(i18next.t('header.target.serverFailed', { name: target.name }), err);
      }
      return;
    }
    // A profile last played on another major build: its saves will not open on this one, and the
    // player may be about to find that out the hard way. One question before the game starts.
    const installed = health.report?.game_version ?? null;
    const profileMajor = profileBuildMajor(activeProfile);
    if (installed && profileMajor && profileMajor !== installed.split('.')[0]) {
      const why = activeProfile?.target_build
        ? i18next.t('app.build.setFor', { name: activeProfile.name, build: profileMajor })
        : i18next.t('app.build.lastPlayed', { name: activeProfile!.name, build: activeProfile!.last_played_build });
      const ok = await ask({
        title: i18next.t('dialogs.ask.beforePlay'),
        body: i18next.t('app.build.confirm', { why, installed, profile: profileMajor, major: installed.split('.')[0] }),
        confirm: i18next.t('dialogs.ask.playAnyway'),
      });
      if (!ok) return;
    }

    // The brain: when the last sessions with (nearly) this list failed to start or ran out of
    // memory, say so and what is different from the last one that got into a save.
    const warn = await TauriService.brainPrelaunch(paths, mods.filter((m) => m.enabled).map((m) => m.mod_id));
    if (warn) {
      const names = new Map(mods.map((m) => [m.mod_id, m.name]));
      const text = prelaunchText(warn, (id) => names.get(id) ?? id, i18next.t);
      if (!(await ask({ title: i18next.t('dialogs.ask.beforePlay'), body: `${text}\n\n${i18next.t('brain.prelaunch.confirm')}`, confirm: i18next.t('dialogs.ask.playAnyway') }))) return;
    }

    const blockers = playBlockers(health.report?.issues ?? []);
    if (blockers.length > 0) {
      const lines = blockers.slice(0, 3).map((i) => `• ${issueText(i)}`).join('\n');
      const more = blockers.length > 3 ? `\n${i18next.t('app.launch.mustActMore', { count: blockers.length - 3 })}` : '';
      const body = `${i18next.t('app.launch.mustAct', { count: blockers.length })}\n\n${lines}${more}`;
      if (!(await ask({ title: i18next.t('dialogs.ask.beforePlay'), body, confirm: i18next.t('dialogs.ask.playAnyway'), danger: true }))) return;
    }

    // Check if there is an active CLOSED/PACKAGED synthetic merge package (excluding Carrier and Bridge)
    const hasActiveClosedMergePackage = mods.some(
      (m) => m.enabled && m.mod_id.startsWith('Z_PZModStudio_') && m.is_packaged === true && m.mod_id !== 'Z_PZModStudio_Bridge' && !m.mod_id.includes('Carrier')
    );

    const openDraftPackages = mods.filter(
      (m) => m.mod_id.startsWith('Z_PZModStudio_') && m.mod_id !== 'Z_PZModStudio_Bridge' && !m.mod_id.includes('Carrier') && m.is_packaged === false
    );

    // A package being edited is switched off: what it fixes is not in the game until it is published.
    if (!hasActiveClosedMergePackage && openDraftPackages.length > 0) {
      setPendingLaunchMode(mode);
      return;
    }
    // Files or definitions two mods share are worth merging, never a reason to stop Play: the game
    // runs and the last mod wins. Diagnostics shows them under "Worth doing".
    await executeLaunch(mode);
  };

  const handleResolveConflict = async (
    conflictId: string,
    resolvedCode: string,
    packageFolderName?: string,
    relativePath?: string
  ): Promise<boolean> => {
    // RESOLVED only once the draft is on disk: a failed write shows its red toast and the row
    // stays as it was, so the Merger never says "saved" for an edit a publish would not carry.
    const markResolved = () =>
      setConflicts((prev) =>
        prev.map((c) =>
          c.id === conflictId ? { ...c, merged_output: resolvedCode, status: 'RESOLVED' as const } : c
        )
      );

    // A mod's own file opened to patch is not in this list -- only one mod ships it, so the scan
    // never listed it -- and its Save used to find nothing here and write nothing to disk. The
    // Merger says which path it is; once the package holds the decision the scan lists it too.
    const targetConflict = conflicts.find((c) => c.id === conflictId);
    const path = targetConflict?.relative_path ?? relativePath;
    if (path && paths.user_zomboid_dir) {
      const saved = await TauriService.saveDraftResolution(
        paths.user_zomboid_dir,
        packageFolderName || 'Z_PZModStudio_MergedPatch',
        path,
        resolvedCode,
        'RESOLVED'
      );
      if (!saved) return false;
      markResolved();
      if (!targetConflict) await handleRescan(packageFolderName);
      return true;
    }
    markResolved();
    return true;
  };


  const autoPersistProfileChanges = async (updatedMods: ModInfo[]) => {
    const userDir = paths.user_zomboid_dir || '';
    const activeModIds = updatedMods.filter((m) => m.enabled).map((m) => m.mod_id);
    const fullLoadOrder = updatedMods.map((m) => m.mod_id);
    // A not-installed row that is gone from the new list was removed or replaced by the player;
    // otherwise the profile keeps what it cannot see (a mod unsubscribed for a while).
    const kept = new Set(fullLoadOrder);
    const forget = mods.filter((m) => m.not_installed && !kept.has(m.mod_id)).map((m) => m.mod_id);

    try {
      await TauriService.saveMasterLoadOrder(userDir, fullLoadOrder, activeModIds, forget);
    } catch (err) {
      reportBackendError('Saving the load order', err);
      // Not saved (a search for the guilty mod holds the list, say): the list shows what is on disk.
      void handleRefreshMods();
    }
  };

  const handleReorderMods = (newOrder: ModInfo[]) => {
    setMods([...newOrder]);
    autoPersistProfileChanges(newOrder);
  };

  /** A switch that brings other mods with it, waiting for the player to see it. */
  const [pendingPlan, setPendingPlan] = useState<TogglePlan | null>(null);
  /** A mod another screen wants shown in the Mod List. */
  const [modListFocus, setModListFocus] = useState<string | null>(null);
  const show = (tab: ActiveTab, healthTab?: HealthTab | null, target?: string) => {
    if (healthTab) setHealthTabFocus(healthTab);
    const spot = target ?? (healthTab ? `health.tab.${healthTab}` : undefined);
    void goTo({ screen: tab, target: spot, quiet: !target });
  };
  const showMod = (modId: string) => {
    setModListFocus(modId);
    show('MOD_LIST');
  };
  const showIssue = (issue?: HealthIssue | null) => {
    setHealthFocus(issue ?? null);
    show('HEALTH');
  };
  const showHealthTab = (tab: HealthTab) => show('HEALTH', tab);
  /** The Hub asked Profiles to open its new-profile form with these mods. */
  const [profileCreate, setProfileCreate] = useState<{ start: 'current' | 'none'; at: number } | null>(null);
  // Favorites at hand in the sidebar: the star is one list, shown against the active profile.
  const starMembers = useMemo(() => (activeProfile ? profileMembers(activeProfile) : null), [activeProfile]);
  const starred = useStarredEntries(paths.user_zomboid_dir, mods, starMembers);
  const applyTogglePlan = (plan: TogglePlan, withExtras: boolean) => {
    const updated = applyPlan(mods, plan, withExtras);
    setPendingPlan(null);
    setMods(updated);
    autoPersistProfileChanges(updated);
  };

  /**
   * Unsubscribed in Browse: the player does not want it, so it leaves the list (and the profile)
   * instead of staying on as "not installed" once Steam deletes it. Subscribing again brings it back.
   */
  const handleUnsubscribed = (modIds: string[]) => {
    if (modIds.length === 0) return;
    const gone = new Set(modIds);
    const updated = mods.filter((m) => !gone.has(m.mod_id));
    if (updated.length === mods.length) return;
    setMods(updated);
    autoPersistProfileChanges(updated);
  };

  const handleToggleMod = (modId: string) => {
    const target = mods.find((m) => m.mod_id === modId);
    if (!target) return;
    // With a profile active the Studio Link mod stays on: it is how the game shows the profile.
    if (modId === STUDIO_LINK_MOD_ID && activeProfile && target.enabled) return;

    // An ordinary mod: what it needs comes on with it, what needs it is named before it goes
    // off, and anything beyond the one mod is shown first.
    if (!modId.startsWith('Z_PZModStudio_')) {
      const plan = planToggle(mods, modId);
      if (!plan) return;
      if (planIsSimple(plan)) applyTogglePlan(plan, true);
      else setPendingPlan(plan);
      return;
    }

    const isSyntheticFusionPackage =
      modId.startsWith('Z_PZModStudio_') &&
      !modId.includes('Carrier') &&
      modId !== 'Z_PZModStudio_Bridge';

    // Block activation of open / draft packages (is_packaged === false)
    if (isSyntheticFusionPackage && target.is_packaged === false) {
      return;
    }

    {
      const willEnable = !target.enabled;

      const updated = mods.map((m) => {
        if (m.mod_id === modId) {
          return { ...m, enabled: willEnable };
        }
        // If enabling a synthetic fusion package, ensure only ONE fusion package is active at a time!
        // (The Live Bridge companion mod is independent and can remain active simultaneously)
        if (
          willEnable &&
          isSyntheticFusionPackage &&
          m.mod_id.startsWith('Z_PZModStudio_') &&
          !m.mod_id.includes('Carrier') &&
          m.mod_id !== 'Z_PZModStudio_Bridge'
        ) {
          return { ...m, enabled: false };
        }
        return m;
      });

      // Persist outside the state updater: updaters may run twice (StrictMode) and must stay pure.
      setMods(updated);
      autoPersistProfileChanges(updated);
    }
  };

  const handleApplyPresetLoadOrder = (presetLoadOrder: string[], activeIds: string[]) => {
    const reordered = orderForProfile(mods, presetLoadOrder, activeIds);
    setMods(reordered);
    autoPersistProfileChanges(reordered);
    refreshActiveProfile();
  };

  const handleClearErrorCards = () => {
    setErrorCards([]);
  };

  /**
   * Developer: the game with only one mod on. The list as it is goes aside (Earlier lists keeps
   * it too), the mod with what it requires and the Studio's bridge go on, the game starts in
   * Debug (Windowed), and the list comes back by itself once the game has closed.
   */
  // Kept in localStorage too: if the Studio is closed while the game runs, the list is put back
  // the next time it opens instead of staying at one mod.
  const [devLaunch, setDevLaunchState] = useState<{ modId: string; since: string; saved: ModInfo[] } | null>(() => {
    try {
      const raw = localStorage.getItem(DEV_LAUNCH_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const setDevLaunch = (value: { modId: string; since: string; saved: ModInfo[] } | null) => {
    setDevLaunchState(value);
    try {
      if (value) localStorage.setItem(DEV_LAUNCH_KEY, JSON.stringify(value));
      else localStorage.removeItem(DEV_LAUNCH_KEY);
    } catch {
      // Private storage off: the list still comes back while the Studio stays open.
    }
  };
  const devLaunchFromEarlierSession = useRef(devLaunch !== null);
  const restoreDevList = useCallback(() => {
    if (!devLaunch) return;
    devLaunchFromEarlierSession.current = false;
    const saved = devLaunch.saved;
    setDevLaunch(null);
    handleApplyPresetLoadOrder(saved.map((m) => m.mod_id), saved.filter((m) => m.enabled).map((m) => m.mod_id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devLaunch, mods]);
  const launchOnly = async (modId: string) => {
    const wanted = new Set<string>([modId, 'Z_PZModStudio_Bridge']);
    const byId = new Map(mods.map((m) => [m.mod_id, m]));
    const queue = [modId];
    while (queue.length) {
      for (const dep of byId.get(queue.shift()!)?.dependencies ?? []) {
        const found = mods.find((m) => m.mod_id === dep || m.mod_id.endsWith(`/${dep}`));
        if (found && !wanted.has(found.mod_id)) {
          wanted.add(found.mod_id);
          queue.push(found.mod_id);
        }
      }
    }
    setDevLaunch({ modId, since: new Date().toLocaleTimeString(), saved: mods.map((m) => ({ ...m })) });
    handleApplyPresetLoadOrder(mods.map((m) => m.mod_id), [...wanted]);
    await executeLaunch('DEBUG_WINDOWED', mods.map((m) => m.mod_id).filter((id) => wanted.has(id)));
  };
  useEffect(() => {
    if (!devLaunch || mods.length === 0) return;
    // Left from a session that closed while the game ran: once the game is not running, the
    // list comes back at the first check.
    let seenRunning = devLaunchFromEarlierSession.current;
    const t = setInterval(() => {
      void TauriService.gameStatus().then((pid) => {
        if (pid !== null) seenRunning = true;
        else if (seenRunning) restoreDevList();
      });
    }, 5000);
    return () => clearInterval(t);
  }, [devLaunch, restoreDevList]);

  const handleSavePaths = async (updatedPaths: StudioPathsUI) => {
    const wasValid = paths.is_valid;
    const saved = await TauriService.savePathsProfile(updatedPaths);
    setPaths(saved);
    if (saved.is_valid) {
      await refreshActiveProfile(saved.user_zomboid_dir);
      const allSubscribedMods = await TauriService.scanAllInstalledMods(saved);
      if (allSubscribedMods.length > 0) {
        setMods([...allSubscribedMods]);
      }
      if (!wasValid) {
        reportNotice(i18next.t('pathsMissing.found', { count: allSubscribedMods.length }));
        show('HOME');
      }
    }
  };

  const handleAutoDetect = async () => {
    const wasValid = paths.is_valid;
    const autoPaths = await TauriService.getAutoPaths();
    const saved = await TauriService.savePathsProfile(autoPaths);
    setPaths(saved);
    if (saved.is_valid) {
      await refreshActiveProfile(saved.user_zomboid_dir);
      const allSubscribedMods = await TauriService.scanAllInstalledMods(saved);
      if (allSubscribedMods.length > 0) {
        setMods([...allSubscribedMods]);
      }
      if (!wasValid) {
        reportNotice(i18next.t('pathsMissing.found', { count: allSubscribedMods.length }));
        show('HOME');
      }
    }
  };

  // The bar at the window's edge: pins on the left, what is going on at the right (Settings > Appearance).
  const taskbar = useTaskbar();
  const trayJobs = useTrayJobs(openDownloads);
  const taskbarProps = {
    paths,
    jobs: trayJobs,
    gameBuild: health.report?.game_version ?? null,
    batches: downloadBatches,
    onStopWaiting: stopWaiting,
    // Simple has no Monitor or Servers: the game opens Diagnostics' live tab, the server only says it runs.
    onOpenGame: () => {
      if (uiMode === 'simple') {
        showHealthTab('live');
        return;
      }
      setLiveFocus(Date.now());
      show('MONITOR');
    },
    onOpenServer: uiMode === 'simple' ? undefined : () => {
      setServersView('HOST');
      show('SERVERS');
    },
  };
  return (
    <ContextMenuProvider>
    <DownloadsProvider paths={paths} openPage={openDownloads}>
    <BusyAttrs checking={health.checking} />
    <GameLiveProvider paths={paths} enabled={uiMode !== 'simple' && !isInitializing}>
      <SplashScreen
        isLoading={isInitializing}
        statusMessage={initStatusMessage}
        progress={initProgress}
        reading={initNames}
        onGone={() => setSplashGone(true)}
      />
      <div className="pz-app h-screen w-screen flex flex-col bg-slate-950 text-slate-100 overflow-hidden font-sans">
      <Backdrop />
      {/* Studio Header */}
      <GameBuildsDialog paths={paths} />
      <StudioHeader
        conflictCount={conflicts.filter((c) => c.status !== 'RESOLVED' && c.status !== 'AUTO_MERGED' && !c.on_purpose).length}
        resolvedConflictCount={conflicts.filter((c) => c.status === 'RESOLVED' || c.status === 'AUTO_MERGED').length}
        onNavigateToMerger={() => show('MERGER')}
        activeProfileName={activeProfile?.name}
        installedBuild={health.report?.game_version ?? null}
        install={health.report?.install ?? null}
        profileBuild={activeProfile?.last_played_build ?? null}
        profileTarget={activeProfile?.target_build ?? null}
        onNavigateToProfiles={() => show('PROFILES')}
        onRunSandbox={handleRunSandbox}
        paths={paths}
        activeProfileId={activeProfile?.id ?? null}
        onOpenDoctor={() => {
          showHealthTab('home');
        }}
        onOpenPerformance={() => {
          showHealthTab('live');
        }}
      />
      <Taskbar where="top" {...taskbarProps} />
      {/* While the game runs: how it runs, on every screen. */}
      <LiveStrip
        mods={mods}
        onOpen={() => {
          setLiveFocus(Date.now());
          show('MONITOR');
        }}
      />
      {/* A newer PZ Mod Studio on GitHub (once a day; Settings can switch it off). */}
      {!isInitializing && <UpdateNotice userZomboidDir={paths.user_zomboid_dir} />}
      {/* Once, for a player who used the Studio before Simple existed: try it? */}
      {!isInitializing && !welcomeOpen && <SimpleOffer />}
      {/* Once, for a PC that used the Studio before 2.0: what changed, and the new tour. */}
      {!isInitializing && !welcomeOpen && !shouldOfferSimple() && <TourOffer />}
      {/* Once, on a PC that has not decided: keep earlier versions of the mods, and where? */}
      {!isInitializing && <StudioHomeOffer paths={paths} quiet={welcomeOpen || !splashGone || readTourStart() === 'open'} />}
      {!isInitializing && <NoticeStrip paths={paths} />}
      {!isInitializing && !welcomeOpen && <KeptVersionsOffer paths={paths} />}
      {/* The help of the screen in front: "?" in the corner, or F1. */}
      <HelpButton tab={activeTab} />
      {/* Ctrl+F (or the top bar's field): one box that finds anything in the app. */}
      <QuickSearch
        paths={paths}
        mods={mods}
        profiles={profiles}
        hasActiveProfile={!!activeProfile}
        go={show}
        openMod={showMod}
        openServers={setServersView}
        recheck={() => void health.recheck()}
      />
      <WelcomeTour open={welcomeOpen} onClose={() => setWelcomeOpen(false)} onShowHome={() => show('HOME')} />


      {/* Main Studio Body */}
      <div className="flex-1 flex overflow-hidden">
        {/* StudioSidebar */}
        <StudioSidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          hasActiveProfile={!!activeProfile}
          conflictCount={conflicts.length}
          errorCardCount={errorCards.filter((c) => c.severity !== 'WARNING').length}
          healthErrorCount={health.report?.errors ?? 0}
          whatsNewCount={whatsNewCount + openCycles}
          starred={starred}
          onOpenStarred={showMod}
          onOpenFavorites={openFavorites}
          paths={paths}
          mods={mods}
          profiles={profilesRead ? profiles : null}
          onOpenServers={setServersView}
        />

        {/* Tab Modules */}
        <ScreenMain tab={activeTab} className="pz-main flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden bg-slate-950 pb-[var(--downloads-bar-h,0px)]">
          <ScreenBackdrop tab={activeTab} />
          {activeTab === 'PROFILES' && (
            <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-6 font-sans">
              <InstanceModule
                paths={paths}
                mods={mods}
                onApplyInstanceLoadOrder={handleApplyPresetLoadOrder}
                createWith={profileCreate}
                onProfileDeleted={() => {
                  setActiveProfile(null);
                  show('PROFILES');
                }}
                onProfileActivated={(inst) => {
                  setActiveProfile(inst);
                  show(uiMode === 'simple' ? 'HOME' : 'MOD_LIST');
                }}
                onGoToBrowse={activeProfile ? () => show('BROWSE') : undefined}
                onGoToModList={() => show('MOD_LIST')}
                onProfilesChanged={() => void refreshActiveProfile()}
                onRefreshMods={handleRefreshMods}
              />
            </div>
          )}

          {activeTab === 'HOME' && startNote && <StartNote note={startNote} onClose={() => setStartNote(null)} />}
          {activeTab === 'HOME' && (
            <HubScreen
              uiMode={uiMode}
              paths={paths}
              mods={mods}
              profile={activeProfile}
              profiles={profiles}
              starred={starred}
              report={health.report}
              checking={health.checking}
              onPlay={(mode, target) => void handleRunSandbox(mode, target)}
              go={show}
              onShowMod={showMod}
              onCreateProfile={(start) => {
                setProfileCreate({ start, at: Date.now() });
                show('PROFILES');
              }}
              onCollectionProfile={(title, ids) => void handleMakeProfileFromCollection(title, ids)}
            />
          )}
          {activeTab === 'SAVES' && <SavesModule paths={paths} onOpenWorkshopItem={openInBrowser} onSearchWorkshop={searchInBrowser} />}
          {activeTab === 'WHATS_NEW' && <WhatsNewModule paths={paths} />}

          {activeTab === 'DOWNLOADS' && <DownloadsModule paths={paths} onRemoved={stopWaitingFor} />}
          {activeTab === 'MAPS' && (
            <MapsModule
              paths={paths}
              activeKey={mods.filter((m) => m.enabled).map((m) => m.mod_id).join('|')}
              onShowMod={showMod}
              onTurnOff={async (modId) => {
                const target = mods.find((m) => m.mod_id === modId);
                if (!target || !target.enabled) return;
                // Where it goes off: this profile only; a server that lists the mod still loads it.
                const servers = ((await TauriService.listServerConfigs(paths.user_zomboid_dir || '').catch(() => [])) as PZServerConfig[]).map((s) => ({ name: s.name, mods: s.mods }));
                const reach = reachLines(fixReach('switch_off', target.mod_id, activeProfile?.name ?? null, servers)).map((l) => i18next.t(l.key, l.values));
                if (!(await ask([i18next.t('app.switchOff.confirm', { name: target.name }), '', ...reach].join('\n')))) return;
                handleToggleMod(target.mod_id);
              }}
            />
          )}

          {activeTab === 'MOD_LIST' && (
            <LoadOrderModule
              paths={paths}
              mods={mods}
              onReorder={handleReorderMods}
              onToggleMod={handleToggleMod}
              onRefreshMods={handleRefreshMods}
              onGoToSettings={() => show('SETTINGS')}
              onLoadMockups={handleLoadModMockups}
              onApplyPresetLoadOrder={handleApplyPresetLoadOrder}
              openedPackageFolder={openedPackageFolder}
              healthIssues={health.report?.issues ?? null}
              catalogById={health.catalogById}
              errorStats={errorStats}
              loadTimes={loadTimes}
              gameShares={gameShares}
              onOpenMerger={(relativePath) => {
                setMergerFocusPath(relativePath);
                show('MERGER');
              }}
              onGoToHealth={showIssue}
              onRulesChanged={health.recheck}
              profiles={profiles}
              activeProfileId={activeProfile?.id ?? null}
              onProfilesChanged={() => void refreshActiveProfile()}
              onOpenInBrowser={openInBrowser}
              onSearchInBrowser={searchInBrowser}
              onOpenFavorites={openFavorites}
              focusModId={modListFocus}
              onFocusHandled={() => setModListFocus(null)}
            />
          )}

          {activeTab === 'SERVERS' && (
            <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-6 gap-4 font-sans">
              <PageHeader
                icon={<Server className="w-5 h-5 text-purple-400 shrink-0" aria-hidden="true" />}
                title={i18next.t('nav.servers')}
                blurb={i18next.t(`join.blurb_${serversView}`)}
              />
              <div role="tablist" className="flex flex-wrap items-center gap-1.5">
                {(['PUBLIC', 'MINE', 'HOST'] as const).map((k) => {
                  const Icon = k === 'PUBLIC' ? Globe : k === 'MINE' ? Star : Server;
                  return (
                    <button
                      key={k}
                      type="button"
                      role="tab"
                      aria-selected={serversView === k}
                      onClick={() => setServersView(k)}
                      className={`pz-seg pz-seg-s flex items-center gap-2 px-4 py-2 text-sm font-bold border cursor-pointer transition ${
                        serversView === k ? 'bg-sky-900/40 border-sky-600 text-sky-100' : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                      {i18next.t(k === 'PUBLIC' ? 'join.source_public' : k === 'MINE' ? 'join.source_mine' : 'join.tabHost')}
                    </button>
                  );
                })}
              </div>
              {serversView !== 'HOST' ? (
                <JoinServers paths={paths} mods={mods} profiles={profiles} installedBuild={health.report?.game_version ?? null} onMakeProfile={handleMakeProfileFromServer} source={serversView === 'PUBLIC' ? 'public' : 'mine'} />
              ) : (
                <ServerModule
                  paths={paths}
                  mods={mods}
                  onShowPerformance={() => {
                    showHealthTab('server');
                  }}
                />
              )}
            </div>
          )}

          {activeTab === 'BROWSE' && (
            <BrowseModule
              paths={paths}
              catalogLoading={paths.is_valid && health.catalog.length === 0 && (health.checking || health.report === null)}
              onShowInModList={showMod}
              catalog={health.catalog}
              onInstalled={handleRefreshMods}
              onSubscribed={handleSubscribed}
              onUnsubscribed={handleUnsubscribed}
              focusWorkshopId={browseFocusWorkshopId}
              onFocusHandled={() => setBrowseFocusWorkshopId(null)}
              focusSearch={browseFocusSearch}
              onSearchHandled={() => setBrowseFocusSearch(null)}
              focusFavorites={browseFavorites}
              onMakeProfile={handleMakeProfileFromCollection}
              onCollectionProfile={handleCollectionProfile}
              activeProfileName={activeProfile?.name ?? null}
              installedBuild={health.report?.game_version ?? null}
              profiles={profiles}
              onProfilesChanged={() => void refreshActiveProfile()}
            />
          )}

          {activeTab === 'HEALTH' && (
            <HealthModule
              paths={paths}
              profileName={activeProfile?.name ?? null}
              profileId={activeProfile?.id ?? null}
              catalog={health.catalog}
              mods={mods}
              report={health.report}
              checking={health.checking}
              checkStage={health.stage}
              onRecheck={health.recheck}
              checkedAt={health.checkedAt}
              changes={health.changes}
              focusIssue={healthFocus}
              onFocusHandled={() => setHealthFocus(null)}
              onApplyModList={handleReorderMods}
              onModsChanged={handleRefreshMods}
              onOpenMerger={(relativePath) => {
                setMergerFocusPath(relativePath);
                show('MERGER');
              }}
              onUpdatePatch={handleUpdatePatch}
              onOpenInBrowser={openInBrowser}
              onSearchInBrowser={searchInBrowser}
              focusTab={healthTabFocus}
              onFocusTabHandled={() => setHealthTabFocus(null)}
              onShowInModList={showMod}
              onToggleMod={handleToggleMod}
              onOpenPage={(page) => {
                const tab: Record<string, ActiveTab> = { profiles: 'PROFILES', saves: 'SAVES', monitor: 'MONITOR', 'mod-list': 'MOD_LIST', health: 'HEALTH', browse: 'BROWSE', maps: 'MAPS', merger: 'MERGER', servers: 'SERVERS', settings: 'SETTINGS', 'whats-new': 'WHATS_NEW', developer: 'DEVELOPER', downloads: 'DOWNLOADS' };
                if (tab[page]) show(tab[page]);
              }}
              onGoServers={() => {
                setServersView('HOST');
                show('SERVERS');
              }}
              doctor={
                <Doctor
                  paths={paths}
                  issues={health.report?.issues ?? []}
                  cards={errorCards}
                  nameOf={(id) => mods.find((m) => m.mod_id === id)?.name ?? id}
                  mods={mods}
                  handlers={{
                    onShowInModList: showMod,
                    onToggleMod: handleToggleMod,
                    onModsChanged: handleRefreshMods,
                  }}
                  embedded
                  onGoIssue={showIssue}
                  onSwitchOffMod={async (modName) => {
                    const target = mods.find((m) => m.name === modName || m.mod_id === modName);
                    if (!target || !target.enabled) {
                      void inform(i18next.t('app.switchOff.gone', { name: modName }));
                      return;
                }
                if ((await ask(i18next.t('app.switchOff.confirm', { name: target.name })))) handleToggleMod(target.mod_id);
              }}
              onGoMonitor={() => show('MONITOR')}
              onGoPerformance={() => showHealthTab('memory')}
              onGoAudit={() => showHealthTab('audit')}
              onRecheck={() => void health.recheck()}
            />
              }
            />
          )}

          {activeTab === 'MERGER' && (
            <Suspense fallback={<div className="pz-quiet flex-1 flex items-center justify-center text-xs text-slate-500">{i18next.t('app.loadingMerger')}</div>}>
            <MergerModule
              conflicts={conflicts}
              mods={mods}
              paths={paths}
              onResolveConflict={handleResolveConflict}
              onAutoMergeAll={handleAutoMergeAll}
              onOptimizeAndResolve={handleOptimizeAndResolve}
              onUpdatePatch={handleUpdatePatch}
              patchOutOfDate={(health.report?.issues ?? []).filter((i) => PATCH_STALE_CODES.has(i.code)).length}
              onGoToSettings={() => show('SETTINGS')}
              onRescan={handleRescan}
              onClearConflicts={() => setConflicts([])}
              onLoadMockups={handleLoadMockups}
              onToggleMod={handleToggleMod}
              onRefreshMods={handleRefreshMods}
              onPackageOpened={(folder) => setOpenedPackageFolder(folder)}
              onPackageClosed={() => setOpenedPackageFolder(null)}
              focusRelativePath={mergerFocusPath}
              onFocusHandled={() => setMergerFocusPath(null)}
              patchFocus={mergerPatchFocus}
              onPatchFocusHandled={() => setMergerPatchFocus(null)}
              profiles={profiles}
              activeProfileId={activeProfile?.id ?? null}
              onProfilesChanged={() => void refreshActiveProfile()}
            />
            </Suspense>
          )}

          {activeTab === 'MONITOR' && (
            <SandboxModule
              paths={paths}
              onShowPerformance={() => {
                showHealthTab('live');
              }}
              profileName={activeProfile?.name ?? null}
              mods={mods}
              onRefreshMods={handleRefreshMods}
              errorCards={errorCards}
              focus={monitorFocus}
              liveFocus={liveFocus}
              onFocusDone={() => setMonitorFocus(null)}
              onOpenMerger={() => show('MERGER')}
              onPatchMod={(modId, fileHint, fix) => {
                setMergerPatchFocus({ modId, fileHint: fileHint ?? null, fix: fix ?? null });
                show('MERGER');
              }}
              onSwitchOffMod={async (modName) => {
                // The log gives a display name, which is what the Mod List shows too.
                const target = mods.find((m) => m.name === modName || m.mod_id === modName);
                if (!target) {
                  void inform(i18next.t('app.switchOff.gone', { name: modName }));
                  return;
                }
                if (!target.enabled) {
                  void inform(i18next.t('app.switchOff.already', { name: target.name }));
                  return;
                }
                // Where it goes off: this profile only; a server that lists the mod still loads it.
                const servers = ((await TauriService.listServerConfigs(paths.user_zomboid_dir || '').catch(() => [])) as PZServerConfig[]).map((s) => ({ name: s.name, mods: s.mods }));
                const reach = reachLines(fixReach('switch_off', target.mod_id, activeProfile?.name ?? null, servers)).map((l) => i18next.t(l.key, l.values));
                if (!(await ask([i18next.t('app.switchOff.confirm', { name: target.name }), '', ...reach].join('\n')))) return;
                handleToggleMod(target.mod_id);
                show('MOD_LIST');
              }}
              onClearErrorCards={handleClearErrorCards}
              onDismissErrorCard={(id) => setErrorCards((prev) => prev.filter((c) => c.id !== id))}
              onGoToSettings={() => show('SETTINGS')}
            />
          )}

          {activeTab === 'DEVELOPER' && (
            <DeveloperModule
              paths={paths}
              mods={mods}
              catalogById={health.catalogById}
              onLaunchOnly={(modId) => void launchOnly(modId)}
              devLaunch={devLaunch ? { modId: devLaunch.modId, since: devLaunch.since } : null}
              onRestoreList={restoreDevList}
              onRefreshMods={handleRefreshMods}
            />
          )}

          {activeTab === 'SETTINGS' && (
            // Settings pads and scrolls itself, like every other screen.
            <div className="flex-1 flex flex-col min-h-0 font-sans">
              <SettingsModule
                paths={paths}
                onSavePaths={handleSavePaths}
                onAutoDetect={handleAutoDetect}
              />
            </div>
          )}
        </ScreenMain>
      </div>
      <Taskbar where="bottom" {...taskbarProps} />
      {/* Mods, Workshop pages, collections and profiles open as windows over the screens. */}
      <WindowLayer
        host={{
          paths,
          mods,
          profiles,
          catalog: health.catalog,
          catalogById: health.catalogById,
          healthIssues: health.report?.issues ?? null,
          errorStats,
          loadTimes,
          gameShares,
          installedBuild: health.report?.game_version ?? null,
          install: health.report?.install ?? null,
          activeProfileName: activeProfile?.name ?? null,
          onToggleMod: handleToggleMod,
          onApplyList: handleReorderMods,
          onOpenMerger: (relativePath) => {
            setMergerFocusPath(relativePath);
            show('MERGER');
          },
          onGoToHealth: showIssue,
          onShowInModList: showMod,
          onShowProfiles: (profileId) => {
            requestPinFocus('profile', profileId);
            show('PROFILES');
          },
          onSearchInBrowser: searchInBrowser,
          onInstalled: handleRefreshMods,
          onSubscribed: handleSubscribed,
          onUnsubscribed: handleUnsubscribed,
          onCollectionProfile: handleCollectionProfile,
          onMakeProfile: handleMakeProfileFromCollection,
          onProfilesChanged: () => void refreshActiveProfile(),
          onNote: reportNotice,
        }}
      />


      {/* Sleek Native Auto-Merge Completion Modal */}
      {autoMergeResultModal && (
        <div className="pz-dialog-backdrop fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div data-tone="neutral" className="pz-dialog pz-dialog-s bg-slate-900 border border-emerald-500/40 p-6 max-w-lg w-full space-y-4 shadow-2xl animate-fade-in text-slate-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <h3 className="pz-dialog-title text-base font-bold text-slate-100 flex items-center gap-2">
                  <span>{i18next.t('app.autoMerge.title')}</span>
                </h3>
                <p className="pz-quiet text-xs text-slate-400 mt-0.5">{i18next.t('app.autoMerge.blurb')}</p>
              </div>
            </div>

            <div className="pz-card-flat bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2.5 text-xs font-mono">
              <div className="text-emerald-400 font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{i18next.t('app.autoMerge.patchOnDisk')}</span>
              </div>
              <div className="p-2 bg-slate-900 rounded border border-slate-800 text-[11px] text-slate-300 break-all select-all font-mono">
                {autoMergeResultModal.patch_mod_dir}
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1 text-slate-300">
                <div className="p-2 bg-slate-900/60 rounded border border-slate-800/80">
                  <span className="pz-quiet text-slate-400 text-[10px] block">{i18next.t('app.autoMerge.conflicts')}</span>
                  <b className="text-emerald-400 text-sm">{autoMergeResultModal.total_conflicts}</b>
                </div>
                <div className="p-2 bg-slate-900/60 rounded border border-slate-800/80">
                  <span className="pz-quiet text-slate-400 text-[10px] block">{i18next.t('app.autoMerge.files')}</span>
                  <b className="text-emerald-400 text-sm">{autoMergeResultModal.files_written}</b>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end pt-2">
              <button data-tone="go"
                onClick={() => setAutoMergeResultModal(null)}
                className="pz-btn pz-btn-primary px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold cursor-pointer shadow-lg transition"
              >
                {i18next.t('app.autoMerge.accept')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Launch Warning Modal — an open package, unmerged shared files, or definitions two mods disagree on */}
      {pendingLaunchMode && (() => {
        const openPackages = mods.filter(
          (m) => m.mod_id.startsWith('Z_PZModStudio_') && m.mod_id !== 'Z_PZModStudio_Bridge' && !m.mod_id.includes('Carrier') && m.is_packaged === false
        );
        const isOpenPackageWarning = openPackages.length > 0 && !mods.some(
          (m) => m.enabled && m.mod_id.startsWith('Z_PZModStudio_') && m.is_packaged === true && m.mod_id !== 'Z_PZModStudio_Bridge' && !m.mod_id.includes('Carrier')
        );
        const openPackageNames = openPackages.map((p) => p.name || p.mod_id).join(', ');
        const SHOWN = 5;
        // Each part shows while it is not switched off; the box takes the tone of the worst one.
        const files = !isOpenPackageWarning && !skipNoMergeWarning ? unmergedFiles : [];
        const definitions = !isOpenPackageWarning && !skipDefinitionWarning ? unsettledDefinitions : [];
        const soft = !isOpenPackageWarning && files.length === 0;
        const definitionName = (i: HealthIssue) => i.params?.what || i.params?.named || i.mod_id || '';
        const toggle = (key: string, set: (v: boolean) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
          set(e.target.checked);
          localStorage.setItem(key, e.target.checked ? 'true' : 'false');
        };

        return (
        <div className="pz-dialog-backdrop fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div data-tone="neutral" className={`pz-dialog pz-dialog-s bg-slate-900 border p-6 max-w-md w-full space-y-4 shadow-2xl animate-fade-in text-slate-200 ${soft ? 'border-sky-500/50' : 'border-amber-500/50'}`}>
            <div className="flex items-start gap-3.5">
              <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${soft ? 'bg-sky-500/10 border-sky-500/30' : 'bg-amber-500/10 border-amber-500/30'}`}>
                {soft ? <Info className="w-5 h-5 text-sky-400" /> : <AlertTriangle className="w-5 h-5 text-amber-400" />}
              </div>
              <div className="space-y-1">
                <h3 className="pz-dialog-title text-base font-bold text-slate-100">
                  {isOpenPackageWarning ? i18next.t('app.launch.openTitle') : soft ? i18next.t('app.launch.definitionsTitle') : i18next.t('app.launch.unmergedTitle')}
                </h3>
                {isOpenPackageWarning ? (
                  <p className="text-xs text-amber-300/90 font-medium" dangerouslySetInnerHTML={{ __html: tHtml('app.launch.openLine', { names: openPackageNames }) }} />
                ) : soft ? (
                  <p className="text-xs text-sky-300/90 font-medium">{i18next.t('app.launch.definitionsLine', { count: definitions.length })}</p>
                ) : (
                  <p className="text-xs text-amber-300/90 font-medium">{i18next.t('app.launch.unmergedLine', { count: files.length })}</p>
                )}
              </div>
            </div>

            {isOpenPackageWarning && (
              <p className="pz-body pz-card-flat text-xs text-slate-300 leading-relaxed bg-slate-950/60 p-3 rounded-xl border border-slate-800">{i18next.t('app.launch.openBody')}</p>
            )}

            {files.length > 0 && (
              <div className="pz-body pz-card-flat text-xs text-slate-300 leading-relaxed bg-slate-950/60 p-3 rounded-xl border border-slate-800 space-y-2">
                <p>{i18next.t('app.launch.unmergedBody')}</p>
                <ul className="space-y-1">
                  {files.slice(0, SHOWN).map((i) => (
                    <li key={`${i.code}|${i.params?.path ?? i.message}`} className="text-[11px]">
                      <span className="font-mono text-amber-200 break-all">{i.params?.path}</span>
                      <span className="text-slate-500"> · {i.params?.mods}{i.code === 'file_conflict_stale' ? ` · ${i18next.t('app.launch.stale')}` : ''}</span>
                    </li>
                  ))}
                  {files.length > SHOWN && <li className="pz-quiet text-[11px] text-slate-500">{i18next.t('app.launch.moreFiles', { count: files.length - SHOWN })}</li>}
                </ul>
                <label className="flex items-center gap-2 pt-1 text-[11px] text-slate-400 select-none cursor-pointer">
                  <input type="checkbox" checked={skipNoMergeWarning} onChange={toggle('pz_skip_no_merge_warning', setSkipNoMergeWarning)} className="rounded border-slate-700 accent-amber-500 bg-slate-950 cursor-pointer" />
                  {i18next.t('app.launch.dontShow')}
                </label>
              </div>
            )}

            {definitions.length > 0 && (
              <div className="pz-body pz-card-flat text-xs text-slate-300 leading-relaxed bg-slate-950/60 p-3 rounded-xl border border-slate-800 space-y-2">
                {!soft && <p className="font-semibold text-sky-300">{i18next.t('app.launch.definitionsLine', { count: definitions.length })}</p>}
                <p>{i18next.t('app.launch.definitionsBody')}</p>
                <ul className="space-y-1">
                  {definitions.slice(0, SHOWN).map((i) => (
                    <li key={`${i.code}|${i.message}`} className="text-[11px]">
                      <span className="text-sky-200">{definitionName(i)}</span>
                      <span className="text-slate-500"> · {i18next.t('app.launch.wins', { winner: i.params?.winner ?? '', losers: i.params?.losers ?? '' })}{i.code.endsWith('_stale') ? ` · ${i18next.t('app.launch.stale')}` : ''}</span>
                    </li>
                  ))}
                  {definitions.length > SHOWN && <li className="pz-quiet text-[11px] text-slate-500">{i18next.t('app.launch.moreFiles', { count: definitions.length - SHOWN })}</li>}
                </ul>
                <label className="flex items-center gap-2 pt-1 text-[11px] text-slate-400 select-none cursor-pointer">
                  <input type="checkbox" checked={skipDefinitionWarning} onChange={toggle('pz_skip_definition_warning', setSkipDefinitionWarning)} className="rounded border-slate-700 accent-sky-500 bg-slate-950 cursor-pointer" />
                  {i18next.t('app.launch.dontShowDefinitions')}
                </label>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              {soft ? (
                <button data-tone="neutral"
                  onClick={() => {
                    setPendingLaunchMode(null);
                    showIssue(definitions[0]);
                  }}
                  className="pz-btn px-4 py-2 bg-sky-700 hover:bg-sky-600 text-white text-xs font-bold transition cursor-pointer shadow"
                >
                  {i18next.t('app.launch.goToHealth')}
                </button>
              ) : (
                <button data-tone="neutral"
                  onClick={() => {
                    setPendingLaunchMode(null);
                    show('MERGER');
                  }}
                  className="pz-btn px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition cursor-pointer shadow"
                >
                  {i18next.t('app.launch.goToMerger')}
                </button>
              )}
              <button data-tone="neutral"
                onClick={() => {
                  const mode = pendingLaunchMode;
                  setPendingLaunchMode(null);
                  executeLaunch(mode);
                }}
                className="pz-btn px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer"
              >
                {isOpenPackageWarning ? i18next.t('app.launch.withoutPackage') : i18next.t('app.launch.anyway')}
              </button>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
    {pendingPlan && (
      <ChangePreview
        title={pendingPlan.enable
          ? i18next.t('preview.onTitle', { name: pendingPlan.target.name })
          : i18next.t('preview.offTitle', { name: pendingPlan.target.name })}
        blurb={pendingPlan.enable ? i18next.t('preview.onBlurb') : i18next.t('preview.offBlurb')}
        sections={[
          { label: i18next.t('preview.turnOn'), tone: 'on', rows: pendingPlan.turnOn.map((s) => ({ name: s.name, note: i18next.t('preview.neededBy', { name: s.because }) })) },
          { label: i18next.t('preview.turnOff'), tone: 'off', rows: pendingPlan.turnOff.map((s) => ({ name: s.name, note: i18next.t('preview.needs', { name: s.because }) })) },
          { label: i18next.t('preview.moved'), tone: 'move', rows: pendingPlan.moved.map((s) => ({ name: s.name, note: i18next.t('preview.movedBefore', { name: s.because }) })) },
          { label: i18next.t('preview.missing'), tone: 'warn', rows: pendingPlan.missing.map((m) => ({ name: m.id, note: i18next.t('preview.missingNote', { name: m.because }) })) },
          { label: i18next.t('preview.blocked'), tone: 'warn', rows: pendingPlan.blocked.map((s) => ({ name: s.name, note: i18next.t('preview.blockedNote', { name: s.because }) })) },
        ]}
        primary={{
          label: pendingPlan.enable
            ? (pendingPlan.turnOn.length + pendingPlan.moved.length > 0
              ? i18next.t('preview.onAll', { count: pendingPlan.turnOn.length + 1 })
              : i18next.t('preview.onAnyway'))
            : i18next.t('preview.offAll', { count: pendingPlan.turnOff.length + 1 }),
          onClick: () => applyTogglePlan(pendingPlan, true),
        }}
        secondary={(pendingPlan.enable ? pendingPlan.turnOn.length + pendingPlan.moved.length : pendingPlan.turnOff.length) > 0
          ? { label: i18next.t('preview.onlyThis', { name: pendingPlan.target.name }), onClick: () => applyTogglePlan(pendingPlan, false) }
          : undefined}
        onClose={() => setPendingPlan(null)}
      />
    )}
    {!taskbar.on && <SteamDownloadsBar batches={downloadBatches} onStopWaiting={stopWaiting} />}
    <JobsPill />
    <ModKindsHost paths={paths} />
    <FolderMapHost paths={paths} />
    <BackendErrorToasts />
    <TextSizeKeys />
    </GameLiveProvider>
    </DownloadsProvider>
    </ContextMenuProvider>
  );
};

export default App;
