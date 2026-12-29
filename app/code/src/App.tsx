import { doctorBrief } from './utils/brain';
import { todoCount } from './utils/diagGroups';
import { openDraftPackages, waitsOnOpenPackage } from './utils/playGate';
import { autoDetected } from './services/startPaths';
import { HelpHost } from './components/common/HelpPanel';
import { installMusic } from './services/music';
import { QuickSearch } from './components/quick/QuickSearch';
import { HELP_REVEAL_EVENT } from './components/common/helpPlaces';
import { goTo } from './components/common/goTo';
import { watchGuardianLive } from './components/guardianLive/live';
import React, { useState, useEffect, useCallback, useRef, useMemo, lazy, Suspense } from 'react';
import { ActiveTab, VfsConflict, ModInfo, TranslatedErrorCard, AppProfile, ModErrorStat, HealthIssue, AuthorLink, profileMembers, PZServerConfig } from './types';
import { fixReach, reachLines } from './utils/fixReach';
import { pickCollectionMods } from './utils/collectionPick';
import { getWins, winMinimise } from './services/windows';
import { doctorFixRecorder } from './components/health/useHealthFixes';
import { Doctor } from './components/doctor/Doctor';
import { ask, askText, inform } from './components/common/ask';

/** Mod Health's ways of saying the active patch package no longer matches the mods or the list. */
const PATCH_STALE_CODES = new Set(['file_conflict_stale', 'package_file_stale', 'translation_stale', 'script_definition_stale', 'package_built_for_other_list']);
import { DeveloperModule } from './components/dev/DeveloperModule';
import { StudioHeader } from './components/layout/StudioHeader';
import { UpdateNotice } from './components/layout/UpdateNotice';
import { ZomboidFolderNotice } from './components/common/ZomboidFolderNotice';
import { StudioSidebar } from './components/layout/StudioSidebar';
import { LoadOrderModule } from './components/load_order/LoadOrderModule';
import { SandboxModule } from './components/sandbox/SandboxModule';
import { resolvedEntryOf, type NoticeError } from './utils/noticeCard';
import { SettingsModule, StudioPathsUI } from './components/settings/SettingsModule';
import { TauriService, reportBackendError, reportNotice } from './services/tauri';
import { sharedBrainOverview } from './services/brainShared';

import { ServerModule } from './components/server/ServerModule';
import { JoinServers } from './components/server/JoinServers';
import { InstanceModule } from './components/instances/InstanceModule';
import { ChangeScope, onChange } from './services/changes';
import { SavesModule } from './components/saves/SavesModule';
import { WhatsNewModule } from './components/whatsnew/WhatsNewModule';
import { useCycleNotice } from './components/whatsnew/cycle/useCycleNotice';
import { SEEN_EVENT, readSeen, updateKey } from './utils/seenUpdates';
import { MapsModule } from './components/maps/MapsModule';
import { ChangePreview } from './components/common/ChangePreview';
import { SplashScreen } from './components/layout/SplashScreen';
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
import { useAwaitedDownloads } from './hooks/useAwaitedDownloads';
import { useBackendEvents } from './hooks/useBackendEvents';
import { useBootstrap } from './hooks/useBootstrap';
import { useModListPersistence } from './hooks/useModListPersistence';
import { usePatchActions } from './hooks/usePatchActions';
import { useLaunch } from './hooks/useLaunch';
import { BrowseModule } from './components/browse/BrowseModule';
import { issuesByModOf, linkModsText, modTagsOf } from './components/load_order/modFacets';
import { syncFavouritesWithGame } from './services/modLists';
import { useStarredEntries } from './components/common/Starred';
import { mergeLinks } from './components/common/SupportLinks';
import { ContextMenuProvider } from './components/common/ContextMenu';
import { HubScreen } from './components/hub/HubScreen';
import { StartNote, StartNoteData } from './components/hub/StartNote';
import { SimpleOffer } from './components/layout/SimpleOffer';
import { KeptVersionsOffer } from './components/layout/KeptVersionsOffer';
import { StudioHomeOffer } from './components/studioHome/StudioHomeOffer';
import { Companion } from './components/doctor/Companion';
import { useDeveloper } from './hooks/useDeveloper';
import { useUiMode } from './hooks/useUiMode';
import { useRunStateAttrs } from './hooks/useRunState';
import { GameLiveProvider } from './hooks/useGameLive';
import { installGlobalKeys } from './services/globalKeys';
import { setLayoutProfile } from './services/layoutStore';
import { LiveStrip } from './components/common/LiveStrip';
import { NoticeStrip } from './components/layout/NoticeStrip';
import { shouldOfferSimple, tabAfterSwitch } from './utils/uiMode';

// The Merger bundles the Monaco editor (~4 MB): load it only when its tab is opened.
const MergerModule = lazy(() => import('./components/merger/MergerModule').then((m) => ({ default: m.MergerModule })));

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
import { ModKindsHost } from './components/common/ModKindsDialog';
import { FolderMapHost } from './components/common/FolderMapDialog';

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
  const [modDrafts] = useState(() => new Map<string, import('./components/dev/DeveloperModule').NewModForm>());
  const [activeProfile, setActiveProfile] = useState<AppProfile | null>(null);
  // Work layouts can be kept per profile.
  useEffect(() => setLayoutProfile(activeProfile?.id ?? null), [activeProfile?.id]);
  /** Every saved profile, so the Mod List can say which of them a mod belongs to. */
  const [profiles, setProfiles] = useState<AppProfile[]>([]);
  const [openedPackageFolder, setOpenedPackageFolder] = useState<string | null>(null);
  /** Conflicting file the Merger should open on (set from Mod Health). */
  const [mergerFocusPath, setMergerFocusPath] = useState<string | null>(null);
  /** Workshop item Browse Mods should open on (set from the Mod List). */
  const [browseFocusWorkshopId, setBrowseFocusWorkshopId] = useState<string | null>(null);
  const [browseFocusSearch, setBrowseFocusSearch] = useState<string | null>(null);
  const [errorCards, setErrorCards] = useState<TranslatedErrorCard[]>([]);
  /** The error the game's notice showed when "See in the Studio" was pressed: the Monitor lights up its card. */
  const [monitorFocus, setMonitorFocus] = useState<{ error: NoticeError | null; token: number; player2?: boolean } | null>(null);

  // Studio Directory Paths State (Persistent Profile)
  const [paths, setPaths] = useState<StudioPathsUI>({
    pz_install_dir: '',
    workshop_dir: '',
    user_zomboid_dir: '',
    mod_list_ini_path: '',
    is_valid: false,
  });
  const [folderChoices, setFolderChoices] = useState<string[]>([]);

  // Game-exact health check of the active list, shared by Mod List, Mod Health and the sidebar.
  const health = useModHealth(paths, mods);
  useEffect(() => watchGuardianLive(paths.is_valid ? paths.user_zomboid_dir : '', activeProfile?.id), [paths.is_valid, paths.user_zomboid_dir, activeProfile?.id]);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    void sharedBrainOverview(paths, active).then((o) => {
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  useEffect(() => {
    if (splashGone) installMusic();
  }, [splashGone]);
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
      show('HEALTH', 'disk');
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
  const developerEnabled = useDeveloper();
  const wasDeveloper = useRef(developerEnabled);
  useEffect(() => {
    if (wasDeveloper.current && !developerEnabled && activeTab === 'DEVELOPER') show('HOME');
    wasDeveloper.current = developerEnabled;
  }, [developerEnabled, activeTab]);
  const shownMode = useRef(uiMode);
  useEffect(() => {
    if (shownMode.current === uiMode) return;
    shownMode.current = uiMode;
    setActiveTab((tab) => tabAfterSwitch(tab, uiMode));
  }, [uiMode]);

  const { isInitializing, initStatusMessage, initProgress, initNames } = useBootstrap({ setPaths, refreshActiveProfile, setMods, setConflicts, setStartNote, show: (tab) => show(tab) });
  // Not waiting for the profiles: with no Zomboid folder found they are never read, and that
  // player needs the tour most.
  useEffect(() => {
    if (!isInitializing && splashGone && readTourStart() === 'open') setWelcomeOpen(true);
  }, [isInitializing, splashGone]);


  useBackendEvents({ paths, setErrorCards, loadErrorStats, refreshActiveProfile, setMods, setMonitorFocus, show: (tab) => show(tab) });



  const handleRefreshMods = async () => {
    if (paths.is_valid) {
      const allSubscribedMods = await TauriService.scanAllInstalledMods(paths);
      if (allSubscribedMods) setMods([...allSubscribedMods]);
    }
  };

  const refreshDoctorProfile = async () => {
    await handleRefreshMods();
    await refreshActiveProfile();
  };

  const { autoMergeResultModal, setAutoMergeResultModal, handleRescan, handleLoadMockups, handleUpdatePatch, handleAutoMergeAll, handleOptimizeAndResolve, handleResolveConflict } = usePatchActions({
    paths, conflicts, setConflicts, openedPackageFolder, setOpenedPackageFolder, setMods, health, handleRefreshMods,
  });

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

  const { downloadBatches, stopWaitingFor, stopWaiting, handleSubscribed } = useAwaitedDownloads({
    paths, profiles, activeProfile, setMods, refreshActiveProfile, persist: (updated) => autoPersistProfileChanges(updated),
  });
  const openDownloads = useCallback(() => show('DOWNLOADS'), []);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const handleLoadModMockups = (mockMods: ModInfo[]) => {
    setMods(mockMods);
  };

  const { autoPersistProfileChanges, handleReorderMods, pendingPlan, setPendingPlan, applyTogglePlan, handleUnsubscribed, handleToggleMod, handleApplyPresetLoadOrder } = useModListPersistence({
    paths, mods, setMods, activeProfile, handleRefreshMods, refreshActiveProfile,
  });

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
  useEffect(() => {
    const open = (event: Event) => {
      if ((event as CustomEvent).detail?.userZomboidDir !== paths.user_zomboid_dir) return;
      setHealthFocus(null);
      show('HEALTH', 'home', 'health.guardianScan');
    };
    window.addEventListener('pzms:guardian-open', open);
    return () => window.removeEventListener('pzms:guardian-open', open);
  });
  /** The Hub asked Profiles to open its new-profile form with these mods. */
  const [profileCreate, setProfileCreate] = useState<{ start: 'current' | 'none'; at: number } | null>(null);
  // Favorites at hand in the sidebar: the star is one list, shown against the active profile.
  const starMembers = useMemo(() => (activeProfile ? profileMembers(activeProfile) : null), [activeProfile]);
  const starred = useStarredEntries(paths.user_zomboid_dir, mods, starMembers);

  const handleClearErrorCards = () => {
    setErrorCards([]);
  };

  const {
    pendingLaunchMode, setPendingLaunchMode, playStep, skipNoMergeWarning, setSkipNoMergeWarning, skipDefinitionWarning, setSkipDefinitionWarning,
    unmergedFiles, unsettledDefinitions, executeLaunch, runSandbox, devLaunch, restoreDevList, launchOnly,
  } = useLaunch({ paths, mods, activeProfile, health, refreshActiveProfile, show, handleApplyPresetLoadOrder });

  const handleSavePaths = async (updatedPaths: StudioPathsUI) => {
    const wasValid = paths.is_valid;
    setFolderChoices([]);
    const saved = await TauriService.savePathsProfile(updatedPaths);
    setPaths(saved);
    if (saved.is_valid) {
      await refreshActiveProfile(saved.user_zomboid_dir);
      const allSubscribedMods = await TauriService.scanAllInstalledMods(saved);
      if (allSubscribedMods) setMods([...allSubscribedMods]);
      if (!wasValid) {
        if (allSubscribedMods) reportNotice(i18next.t('pathsMissing.found', { count: allSubscribedMods.length }));
        show('HOME');
      }
    }
  };

  const handleAutoDetect = async () => {
    const wasValid = paths.is_valid;
    const [found, candidates] = await Promise.all([TauriService.getAutoPaths(), TauriService.zomboidCandidates()]);
    const detected = autoDetected(paths, found, candidates);
    const saved = await TauriService.savePathsProfile(detected.paths);
    setFolderChoices(detected.choose);
    setPaths(saved);
    if (saved.is_valid) {
      await refreshActiveProfile(saved.user_zomboid_dir);
      const allSubscribedMods = await TauriService.scanAllInstalledMods(saved);
      if (allSubscribedMods) setMods([...allSubscribedMods]);
      if (!wasValid) {
        if (allSubscribedMods) reportNotice(i18next.t('pathsMissing.found', { count: allSubscribedMods.length }));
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

    onOpenGame: () => {
      if (uiMode === 'simple') {
        void goTo({ screen: 'MONITOR', sub: 'gameLive' });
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
        onRunSandbox={runSandbox}
        playStep={playStep}
        paths={paths}
        activeProfileId={activeProfile?.id ?? null}
        onOpenDoctor={() => {
          showHealthTab('home');
        }}
        onOpenPerformance={() => {
          void goTo({ screen: 'MONITOR', sub: 'gameLive' });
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
      {!isInitializing && <ZomboidFolderNotice paths={paths} onChosen={handleSavePaths} />}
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
      <HelpHost tab={activeTab} />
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
          healthErrorCount={todoCount(health.report?.issues ?? []) + openCycles}
          whatsNewCount={whatsNewCount}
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
              onPlay={(mode, target) => void runSandbox(mode, target)}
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
            <div className="pz-renew flex-1 flex flex-col min-h-0 overflow-y-auto p-6 gap-4 font-sans">
              <PageHeader
                icon={<Server className="w-5 h-5 text-purple-400 shrink-0" aria-hidden="true" />}
                title={i18next.t('nav.servers')}
                blurb={i18next.t(`join.blurb_${serversView}`)}
              />
              <div role="tablist" className="pz-tabs">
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
              onRefreshCards={health.refreshCards}
              checkedAt={health.checkedAt}
              changes={health.changes}
              focusIssue={healthFocus}
              onFocusHandled={() => setHealthFocus(null)}
              onApplyModList={handleReorderMods}
              onModsChanged={refreshDoctorProfile}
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
                if (page === 'guardianLive') {
                  void goTo({ screen: 'MONITOR', sub: 'guardianLive', target: 'monitor.guardianLive', quiet: true });
                  return;
                }
                const tab: Record<string, ActiveTab> = { profiles: 'PROFILES', saves: 'SAVES', monitor: 'MONITOR', 'mod-list': 'MOD_LIST', health: 'HEALTH', browse: 'BROWSE', maps: 'MAPS', merger: 'MERGER', servers: 'SERVERS', settings: 'SETTINGS', 'whats-new': 'WHATS_NEW', developer: 'DEVELOPER', downloads: 'DOWNLOADS' };
                if (tab[page]) show(tab[page]);
              }}
              onGoServers={() => {
                setServersView('HOST');
                show('SERVERS');
              }}
              errorCards={errorCards}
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
              profiles={profiles}
              activeProfileId={activeProfile?.id ?? null}
              onProfilesChanged={() => void refreshActiveProfile()}
            />
            </Suspense>
          )}

          {activeTab === 'MONITOR' && (
            <SandboxModule
              paths={paths}
              onShowPerformance={() => showHealthTab('performance')}
              profileName={activeProfile?.name ?? null}
              mods={mods}
              onRefreshMods={handleRefreshMods}
              errorCards={errorCards}
              focus={monitorFocus}
              liveFocus={liveFocus}
              onFocusDone={() => setMonitorFocus(null)}
              onOpenMerger={() => show('MERGER')}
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
              onDismissErrorCard={(id) => {
                const card = errorCards.find((c) => c.id === id);
                if (card && card.log !== 'player2') void TauriService.linkMarkResolved(paths, resolvedEntryOf(card));
                setErrorCards((prev) => prev.filter((c) => c.id !== id));
              }}
              onGoToSettings={() => show('SETTINGS')}
            />
          )}

          {activeTab === 'DEVELOPER' && (
            <DeveloperModule
              key={JSON.stringify([paths.user_zomboid_dir,activeProfile?.id])}
              scope={JSON.stringify([paths.user_zomboid_dir,activeProfile?.id])}
              draftsByProfile={modDrafts}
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
                folderChoices={folderChoices}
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
          companion: <Companion
              symptoms={
                <Doctor
                  paths={paths}
                  issues={health.report?.issues ?? []}
                  cards={errorCards}
                  nameOf={(id) => mods.find((m) => m.mod_id === id)?.name ?? id}
                  mods={mods}
                  key={activeProfile?.id}
                  handlers={{
                    scope: activeProfile ? { id: activeProfile.id, dir: paths.user_zomboid_dir, name: activeProfile.name } : undefined,
                    onShowInModList: showMod,
                    onToggleMod: handleToggleMod,
                    onModsChanged: refreshDoctorProfile,
                  }}
                  embedded
                  onClose={() => { const win = getWins().wins.find(w => w.kind === 'doctor'); if (win) winMinimise(win.id); }}
                  onGoIssue={showIssue}
                  onSwitchOffMod={async (modName) => {
                    const targets = mods.filter(m => m.enabled && (m.name === modName || m.mod_id === modName));
                    if (!activeProfile || targets.length !== 1) {
                      await inform(i18next.t('execution.manualMod'));
                      return false;
                    }
                    try {
                      const { toggleDoctor } = await import('./components/doctor/doctorActions');
                      return !!await toggleDoctor(i18next.t, { id: activeProfile.id, name: activeProfile.name, dir: paths.user_zomboid_dir }, mods, targets[0].mod_id, false, refreshDoctorProfile);
                    } catch (e) {
                      await inform(e instanceof Error ? e.message : String(e));
                      return false;
                    }
                  }}
              onGoMonitor={() => show('MONITOR')}
              onGoPerformance={(target) => showHealthTab(target ?? 'performance')}
              onGoAudit={() => showHealthTab('audit')}
              onRecheck={() => void health.recheck()}
            />
              }
              cards={errorCards}
              onToggleMod={handleToggleMod}
              monitor={() => show('MONITOR')}
              recheck={health.recheck}
              execution={activeProfile ? { id: activeProfile.id, name: activeProfile.name, dir: paths.user_zomboid_dir, done: async ({fixes, issues}) => {
                doctorFixRecorder(paths).noteFixes(fixes, issues);
                await refreshDoctorProfile();
              } } : undefined}
              key={JSON.stringify([paths.user_zomboid_dir, activeProfile?.id])} tab={activeTab} developer={developerEnabled} profile={activeProfile} paths={paths} mods={mods} healthReport={health.report} checking={health.checking} inspect={showIssue} onShowInModList={showMod} onModsChanged={refreshDoctorProfile} onOpenSection={section => show('HEALTH', section === 'mods' ? 'problems' : section === 'game' ? 'performance' : 'server')} />,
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
        const openPackages = openDraftPackages(mods);
        const isOpenPackageWarning = waitsOnOpenPackage(mods);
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
