import { ZbExcludedNotice } from '../common/ZbExcludedNotice';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { TranslatedErrorCard, LogFileInfoUI, ModInfo, ExcludedMod } from '../../types';
import { DiagnosticsPanel } from './DiagnosticsPanel';
import { GameLivePanel } from '../health/DiagnosticsPanels';
import { useHelpReveal } from '../common/helpPlaces';
import { LivePanel, LiveResizer } from './LivePanel';
import { openWindow } from '../../services/windows';
import { GuardianLiveView } from '../guardianLive/LiveView';
import { MeetingGrip } from '../common/MeetingGrip';
import { ResizeHandle, usePanelSize } from '../common/ResizeHandle';
import { splitPercent } from '../../utils/panelSize';
import { useUiMode } from '../../hooks/useUiMode';
import { StudioPathsUI } from '../settings/SettingsModule';
import { TauriService, explainError } from '../../services/tauri';
import { clearLiveConsole, liveConsoleLines, startLiveConsole, subscribeLiveConsole } from '../../services/liveConsole';
import { useTranslation } from 'react-i18next';
import i18next from 'i18next';
import { cardForPlayerNotice, type NoticeError } from '../../utils/noticeCard';
import { BuildsApi } from '../builds/buildsApi';
import { LIVE_TABS, inDataFolder } from './logTabs';
import { tell } from '../common/ask';
import { useDeveloper } from '../../hooks/useDeveloper';
import { playUi } from '../../services/uiSound';

/** The log column's share of the log/cards split, and the least width either one keeps. */
const SPLIT_KEY = 'pz_monitor_log_split';
const SPLIT_DEFAULT = 58;
const SPLIT_MIN_PX = 280;

/** How long the Monitor waits for the card of the game's notice: the log is read about once a second. */
const NOTICE_WAIT_MS = 8000;

const liveConsoleHeader = () => [i18next.t('monitor.console.header1'), i18next.t('monitor.console.header2')];
const serverConsoleHeader = () => [
  i18next.t('monitor.console.serverHeader1'),
  i18next.t('monitor.console.serverHeader2'),
];
import {
  FolderX,
  Activity,
  Filter,
  Trash2,
  FolderOpen,
  Plus,
  X,
  Search,
  Copy,
  Check,
  FileText,
  ChevronDown,
  Save,
  PanelTop,
  ArrowLeft,
  ArrowRight,
  History,
} from 'lucide-react';
import { PageHeader } from '../../theme/ui';
import { MenuItem, menuSubjectProps, offerSubjectItems } from '../common/ContextMenu';
import { searchSubject } from '../common/subjectMenus';
import { lineMenuItems } from '../common/lineMenu';
import { formatBytes } from '../../utils/bytes';

interface SandboxModuleProps {
  paths: StudioPathsUI;
  /** The active profile's name, for saying where a fix lands. */
  profileName?: string | null;
  /** The installed mods, for the hunt: its suspects and their requirements. */
  mods: ModInfo[];
  /** Re-reads the Mod List after the hunt has written a trial to disk. */
  onRefreshMods: () => void;
  errorCards: TranslatedErrorCard[];
  /** The error the game's notice showed ("See in the Studio"): its card is shown and lit up. */
  /** The game's notice: its error (null: only the screen), and whether player 2's game asked. */
  focus?: { error: NoticeError | null; token: number; player2?: boolean } | null;
  /** The live strip was clicked (its time): the Live panel opens and comes into view. */
  liveFocus?: number | null;
  /** The notice's error was found, or given up on. */
  onFocusDone?: () => void;
  /** The Build 42 shim travels inside a merge package, so repairs start in the Merger. */
  onOpenMerger: () => void;
  /** Switches a mod off by name, for when the game blames it for an error. */
  onSwitchOffMod?: (modName: string) => void;
  onClearErrorCards?: () => void;
  /** Removes one card, once what it reported has been fixed. */
  onDismissErrorCard?: (cardId: string) => void;
  onGoToSettings: () => void;

  onShowPerformance?: () => void;
}

interface LogTab {
  id: string;
  title: string;
  isLive: boolean;
  filePath?: string;
  lines: string[];
}

type LogSeverityFilter = 'ALL' | 'ERRORS' | 'LUA' | 'JAVA' | 'BRIDGE';

const isTranslationSpamLine = (line: string): boolean => {
  const lower = line.toLowerCase();
  return (
    lower.includes('translator') ||
    lower.includes('translation') ||
    lower.includes('missing') ||
    lower.includes('language') ||
    lower.includes('igui_') ||
    lower.includes('itemname_') ||
    lower.includes('contextmenu_') ||
    lower.includes('sandbox_') ||
    lower.includes('tooltip_') ||
    lower.includes('recipe_') ||
    lower.includes('ui_modexporter') ||
    lower.includes('text_')
  );
};

export const formatLogDisplayName = (file: LogFileInfoUI): string => {
  if (file.is_active_console || file.file_name.toLowerCase().startsWith('console.txt')) {
    if (file.modified_timestamp) {
      const d = new Date(file.modified_timestamp * 1000);
      const pad = (n: number) => n.toString().padStart(2, '0');
      const dateStr = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
      return `console.txt (${dateStr})`;
    }
    return i18next.t('monitor.console.onDisk');
  }
  return file.file_name;
};

/** The order the player dragged the live console tabs into. */
const TAB_ORDER_KEY = 'pz_monitor_tab_order';

export const SandboxModule: React.FC<SandboxModuleProps> = ({
  onShowPerformance,
  paths,
  profileName = null,
  mods,
  onRefreshMods,
  errorCards,
  focus = null,
  liveFocus = null,
  onFocusDone,
  onOpenMerger,
  onSwitchOffMod,
  onClearErrorCards,
  onDismissErrorCard,
  onGoToSettings,
}) => {
  const { t } = useTranslation();
  const fullMode = useUiMode()[0] !== 'simple';
  const [resources, setResources] = useState(false);
  const [guardian, setGuardian] = useState(false);
  useEffect(() => { if (focus || liveFocus) { setResources(false); setGuardian(false); } }, [focus, liveFocus]);
  useHelpReveal('MONITOR', sub => { setResources(sub === 'gameLive'); setGuardian(sub === 'guardianLive'); });
  const showResources = guardian || resources || !fullMode;
  // The companion bridge is a developer feature; its log filter follows the same switch.
  const showAdvanced = useDeveloper();

  const [filterSpam, setFilterSpam] = useState<boolean>(true);
  // ZombieBuddy's own lines ([ZB] patching..., Transformed..., Found patch...): a third of a
  // session's log with many Java mods. Hidden unless asked for; the choice is remembered.
  const [hideZb, setHideZb] = useState<boolean>(() => localStorage.getItem('pz_monitor_hide_zb') !== 'false');
  const toggleHideZb = () => setHideZb((v) => {
    localStorage.setItem('pz_monitor_hide_zb', String(!v));
    return !v;
  });
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [severityFilter, setSeverityFilter] = useState<LogSeverityFilter>('ALL');
  const [copied, setCopied] = useState<boolean>(false);
  const [isAddMenuOpen, setIsAddMenuOpen] = useState<boolean>(false);
  const [availableLogs, setAvailableLogs] = useState<LogFileInfoUI[]>([]);
  const addMenuRef = useRef<HTMLDivElement>(null);
  const terminalContainerRef = useRef<HTMLDivElement>(null);
  const splitRef = useRef<HTMLDivElement>(null);
  const logColRef = useRef<HTMLDivElement>(null);
  const [logSplit, setLogSplit] = usePanelSize(SPLIT_KEY, 10, 90);
  const splitWidth = () => splitRef.current?.clientWidth ?? 0;
  const liveResizer = useRef<LiveResizer | null>(null);

  // Tabs state with permanent Client and Dedicated Server tabs
  const [tabs, setTabs] = useState<LogTab[]>([
    {
      id: 'live_console',
      title: t('monitor.console.clientTab'),
      isLive: true,
      // What the app has streamed so far: leaving this tab and coming back loses nothing.
      lines: [...liveConsoleHeader(), ...liveConsoleLines()],
    },
    {
      id: 'live_server',
      title: t('monitor.console.serverTab'),
      isLive: true,
      lines: serverConsoleHeader(),
    },
    {
      // The second game of a multiplayer test on this PC (its own Zomboid2 folder).
      id: 'live_player2',
      title: t('monitor.console.player2Tab'),
      isLive: true,
      lines: [t('monitor.console.player2Empty')],
    },
    {
      // A game of the pre-release, run with its own data folder (-cachedir).
      id: 'live_prerelease',
      title: t('monitor.console.prereleaseTab'),
      isLive: true,
      lines: [t('monitor.console.prereleaseEmpty')],
    },
  ]);
  useEffect(() => {
    try {
      const order = JSON.parse(localStorage.getItem(TAB_ORDER_KEY) ?? '[]') as string[];
      if (order.length > 0) {
        setTabs((prev) => [...prev].sort((a, b) => (order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99)));
      }
    } catch {
      // the default order
    }
  }, []);
  const [activeTabId, setActiveTabId] = useState<string>('live_console');
  // Which of the live consoles has something running behind it: a live tab shows only
  // then. With nothing running the bar holds just the logs opened by hand.
  const [running, setRunning] = useState<Record<string, boolean>>({ live_console: false, live_server: false, live_player2: false, live_prerelease: false });
  const pollCount = useRef(0);
  const runsSeen = useRef(false);
  const preLog = useRef<string | null>(null);
  const runningRef = useRef(running);
  runningRef.current = running;
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [clearedAnchors, setClearedAnchors] = useState<Record<string, string>>({});

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) {
        setIsAddMenuOpen(false);
      }
    };
    if (isAddMenuOpen) document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isAddMenuOpen]);

  // Dedicated Server live log polling (only streams when server is running)
  useEffect(() => {
    if (!paths.user_zomboid_dir) return;

    let isMounted = true;
    const fetchServerLogs = async () => {
      try {
        const srvStatus = await TauriService.getDedicatedServerStatus(paths.user_zomboid_dir);
        if (!isMounted) return;

        // The tab says which server and whether it runs with Steam or without.
        const serverTitle = srvStatus.is_running && srvStatus.server_name
          ? t('monitor.console.serverTabNamed', { name: srvStatus.server_name, mode: srvStatus.nosteam ? 'NoSteam' : 'Steam' })
          : t('monitor.console.serverTab');
        setTabs((prev) => prev.map((tab) => (tab.id === 'live_server' && tab.title !== serverTitle ? { ...tab, title: serverTitle } : tab)));
        // The games on this PC, asked every third round (it lists the processes).
        let gameOne: boolean | null = null;
        if (pollCount.current++ % 3 === 0) {
          const mp = await TauriService.mpTestStatus(paths).catch(() => null);
          preLog.current = await BuildsApi.prereleaseLog(paths).catch(() => null);
          if (!isMounted) return;
          if (mp) {
            const pre = (p: { zomboid_dir: string }) => inDataFolder(p.zomboid_dir, preLog.current);
            const players = mp.processes.filter((p) => p.role === 'player');
            gameOne = players.some((p) => p.name !== '2' && !pre(p));
            const next = { live_console: gameOne, live_server: srvStatus.is_running || mp.processes.some((p) => p.role === 'server'), live_player2: players.some((p) => p.name === '2'), live_prerelease: players.some(pre) };
            if (runsSeen.current && (Object.keys(next) as (keyof typeof next)[]).some((k) => next[k] && !runningRef.current[k])) playUi('crt-on');
            runsSeen.current = true;
            setRunning((prev) => (Object.keys(next).every((k) => prev[k] === next[k as keyof typeof next]) ? prev : next));
          }
        }
        // Game 1's console.txt while the live stream has nothing (the app did not start that game).
        const headerOnly = liveConsoleLines().length === 0 && gameOne !== false;
        if (headerOnly) {
          const p1 = await TauriService.mpTestPlayer2Log(paths, 1500, 1).catch(() => [] as string[]);
          if (p1.length > 0 && isMounted) {
            const cleanedP1 = p1.map((l) => l.replace(/^\[\d{2}-\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}\.\d{3}\]\s*/, ''));
            setTabs((prev) => prev.map((tab) => (tab.id === 'live_console' ? { ...tab, lines: [...liveConsoleHeader(), t('monitor.console.fromFile'), ...cleanedP1] } : tab)));
          }
        }
        // The pre-release's console, while a game runs with its data folder.
        if (preLog.current && runningRef.current.live_prerelease) {
          const pre = await TauriService.readLogFile(preLog.current, 1500).catch(() => [] as string[]);
          if (pre.length > 0 && isMounted) {
            const cleanedPre = pre.map((l) => l.replace(/^\[\d{2}-\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}\.\d{3}\]\s*/, ''));
            setTabs((prev) => prev.map((tab) => (tab.id === 'live_prerelease' ? { ...tab, lines: cleanedPre } : tab)));
          }
        }
        // Player 2's console, when the multiplayer test has made its folder.
        const p2 = await TauriService.mpTestPlayer2Log(paths, 1500).catch(() => [] as string[]);
        if (p2.length > 0 && isMounted) {
          const cleanedP2 = p2.map((l) => l.replace(/^\[\d{2}-\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}\.\d{3}\]\s*/, ''));
          setTabs((prev) => prev.map((tab) => (tab.id === 'live_player2' ? { ...tab, lines: cleanedP2 } : tab)));
        }
        if (srvStatus.is_running) {
          const srvLines = await TauriService.getDedicatedServerLogs(paths.user_zomboid_dir, 1500);
          if (srvLines && srvLines.length > 0 && isMounted) {
            const cleaned = srvLines.map((l) =>
              l.replace(/^\[\d{2}-\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}\.\d{3}\]\s*/, '')
            );
            setTabs((prev) =>
              prev.map((t) => (t.id === 'live_server' ? { ...t, lines: cleaned } : t))
            );
          }
        } else {
          setTabs((prev) =>
            prev.map((t) =>
              t.id === 'live_server' && t.lines.length > 2
                ? {
                    ...t,
                    lines: serverConsoleHeader(),
                  }
                : t
            )
          );
        }
      } catch (err) {
        console.warn('Dedicated server log poll error:', err);
      }
    };

    fetchServerLogs();
    const interval = setInterval(fetchServerLogs, 2000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paths.user_zomboid_dir]);

  // The live tab mirrors the app-wide console store, which keeps streaming while this tab is away.
  useEffect(() => {
    startLiveConsole();
    return subscribeLiveConsole(() => {
      setTabs((prev) =>
        prev.map((t) =>
          t.id === 'live_console' ? { ...t, lines: [...liveConsoleHeader(), ...liveConsoleLines()] } : t
        )
      );
    });
  }, []);

  // Fetch available log files when opening dropdown
  const handleOpenAddMenu = async () => {
    setIsAddMenuOpen((prev) => !prev);
    if (!isAddMenuOpen && paths.user_zomboid_dir) {
      const files = await TauriService.listAvailableLogFiles(paths.user_zomboid_dir);
      setAvailableLogs(files);
    }
  };

  const handleOpenLogFile = async (logFile: LogFileInfoUI) => {
    setIsAddMenuOpen(false);
    // Check if already open
    const existing = tabs.find((t) => t.filePath === logFile.absolute_path);
    if (existing) {
      setActiveTabId(existing.id);
      return;
    }

    const displayName = formatLogDisplayName(logFile);
    const lines = await TauriService.readLogFile(logFile.absolute_path, 2000);
    const newTab: LogTab = {
      id: `log_${Date.now()}`,
      title: displayName,
      isLive: false,
      filePath: logFile.absolute_path,
      lines: lines.length > 0 ? lines : [t('monitor.console.emptyLog')],
    };

    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
  };

  const handlePickCustomLog = async () => {
    setIsAddMenuOpen(false);
    const filePath = await TauriService.pickOpenFile(t('monitor.logs.logFileFilter'), 'txt');
    if (!filePath) return;

    const fileName = filePath.split(/[/\\]/).pop() || t('monitor.logs.externalLog');
    const lines = await TauriService.readLogFile(filePath, 2000);
    const newTab: LogTab = {
      id: `custom_${Date.now()}`,
      title: fileName,
      isLive: false,
      filePath,
      lines: lines.length > 0 ? lines : [t('monitor.console.emptyLog')],
    };

    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
  };

  /**
   * The cards shown are the log in front's own: the server's tab shows the server's cards, player
   * 2's tab player 2's, and the game's tab and any saved log the game's. Their counts and stacks
   * read that same log.
   */
  const cardLog: 'game' | 'server' | 'player2' | 'prerelease' = activeTabId === 'live_server' ? 'server' : activeTabId === 'live_player2' ? 'player2' : activeTabId === 'live_prerelease' ? 'prerelease' : 'game';
  const cardLines = (cardLog === 'game' ? tabs.find((tab) => tab.id === 'live_console') : tabs.find((tab) => tab.id === activeTabId))?.lines ?? [];

  const isPermanentTab = (tabId: string) => LIVE_TABS.includes(tabId);
  /**
   * What the whole log of the tab in front says beyond its lines: a Java mod ZombieBuddy left out
   * and the addons that failed without it (the lines alone read as unrelated class errors). The
   * game's console.txt or the server's server-console.txt; read again when a session starts or ends.
   */
  const noticeLog: 'game' | 'server' | null = (() => {
    const tab = tabs.find((x) => x.id === activeTabId);
    if (activeTabId === 'live_server' || tab?.filePath?.toLowerCase().endsWith('server-console.txt')) return 'server';
    if (activeTabId === 'live_player2' || activeTabId === 'live_prerelease') return null;
    return 'game';
  })();
  const [zbExcluded, setZbExcluded] = useState<ExcludedMod[]>([]);

  /**
   * The game's notice asked for its error: the card that fits it, on the tab whose cards it is
   * among (the game's, the server's, player 2's), lit up. The card can come a moment after the
   * notice; past NOTICE_WAIT_MS without one, one line says so and the log on the left is searched
   * for the error's words, with the filters that would hide its lines off.
   */
  const [noticeCard, setNoticeCard] = useState<{ cardId: string; token: number; count: number } | null>(null);
  const [noticeMissing, setNoticeMissing] = useState<string | null>(null);
  const [noticeRecheck, setNoticeRecheck] = useState(0);
  useEffect(() => {
    if (!focus) return;
    const home = focus.player2 ? 'live_player2' : 'live_console';
    if (!focus.error) {
      setActiveTabId(home);
      onFocusDone?.();
      return;
    }
    const hit = cardForPlayerNotice(errorCards, focus.error, focus.player2 === true);
    if (hit) {
      const log = hit.log ?? 'game';
      if (log !== cardLog) setActiveTabId(log === 'game' ? 'live_console' : `live_${log}`);
      setNoticeMissing(null);
      setNoticeCard({ cardId: hit.id, token: focus.token, count: focus.error.count });
      onFocusDone?.();
      return;
    }
    const wait = NOTICE_WAIT_MS - (Date.now() - focus.token);
    if (wait > 0) {
      const timer = window.setTimeout(() => setNoticeRecheck((n) => n + 1), wait);
      return () => window.clearTimeout(timer);
    }
    setNoticeCard(null);
    setNoticeMissing(focus.error.message || '-');
    if (focus.player2 ? activeTabId !== home : cardLog !== 'game') setActiveTabId(home);
    if (focus.error.message) {
      setSearchQuery(focus.error.message);
      setSeverityFilter('ALL');
      setFilterSpam(false);
      if (hideZb) toggleHideZb();
    }
    onFocusDone?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, errorCards, noticeRecheck]);
  const runningKey = Object.values(running).join(',');
  useEffect(() => {
    if (!noticeLog || !paths.user_zomboid_dir) {
      setZbExcluded([]);
      return;
    }
    void TauriService.zbExclusions(paths.user_zomboid_dir, noticeLog).then(setZbExcluded);
  }, [noticeLog, paths.user_zomboid_dir, runningKey]);

  /** Tabs are reordered by dragging one onto another; the order of the three live ones is kept. */
  const [draggedTab, setDraggedTab] = useState<string | null>(null);
  const moveTab = (from: string, to: string) => {
    if (from === to) return;
    setTabs((prev) => {
      const list = [...prev];
      const i = list.findIndex((x) => x.id === from);
      const j = list.findIndex((x) => x.id === to);
      if (i < 0 || j < 0) return prev;
      const [moved] = list.splice(i, 1);
      list.splice(j, 0, moved);
      try {
        localStorage.setItem(TAB_ORDER_KEY, JSON.stringify(list.filter((x) => isPermanentTab(x.id)).map((x) => x.id)));
      } catch {
        // only a convenience
      }
      return list;
    });
  };

  const handleCloseTab = (tabId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isPermanentTab(tabId)) return;
    const remaining = tabs.filter((t) => t.id !== tabId);
    setTabs(remaining);
    if (activeTabId === tabId) {
      setActiveTabId(remaining[remaining.length - 1].id);
    }
  };

  const handleSaveSnapshot = async () => {
    if (!paths.user_zomboid_dir) return;
    try {
      const serverName = activeTab.id === 'live_server' ? 'servertest' : 'console_snapshot';
      const savedPath = await TauriService.saveServerLogSnapshot(
        paths.user_zomboid_dir,
        serverName,
        activeTab.lines
      );
      const filename = savedPath.split(/[/\\]/).pop() || savedPath;
      setSaveStatus(filename);
      setTimeout(() => setSaveStatus(null), 3500);
      const files = await TauriService.listAvailableLogFiles(paths.user_zomboid_dir);
      setAvailableLogs(files);
    } catch (err: any) {
      void tell(t('monitor.logs.saveSnapshotError', { error: explainError(err) }));
    }
  };

  const shownTabs = useMemo(() => tabs.filter((tab) => !isPermanentTab(tab.id) || running[tab.id]), [tabs, running]);
  /** Nothing running and no log opened: one line saying so, in place of a console. */
  const idleTab = useMemo<LogTab>(() => ({ id: 'idle', title: '', isLive: false, lines: [t('monitor.console.nothingRunning')] }), [t]);
  const activeTab = shownTabs.find((tab) => tab.id === activeTabId) || shownTabs[0] || idleTab;
  /** Opens console.txt, the log of the last game session, as a tab of its own. */
  const openLastSession = async () => {
    if (!paths.user_zomboid_dir) return;
    const files = await TauriService.listAvailableLogFiles(paths.user_zomboid_dir);
    // The game's console.txt or the Studio server's server-console.txt, whichever ran last: a server
    // that did not start left its story in its own log.
    const sessions = files.filter((l) => l.file_name === 'console.txt' || l.file_name === 'server-console.txt').sort((x, y) => y.modified_timestamp - x.modified_timestamp);
    const last = sessions[0] ?? files[0];
    if (last) await handleOpenLogFile(last);
  };

  // Filter lines dynamically
  const filteredLines = useMemo(() => {
    if (!activeTab) return [];
    const raw = activeTab.lines;
    // Cleared tabs show what came after the last line on screen at the time. A count would not
    // do: the live tabs keep a rolling window of 1500 lines, so once full their length never
    // grows past the count and the tab stayed empty for good. An anchor that has scrolled out
    // of the window means everything on screen is new.
    const anchor = clearedAnchors[activeTab.id];
    const at = anchor === undefined ? -1 : raw.lastIndexOf(anchor);
    let list = at >= 0 ? raw.slice(at + 1) : raw;

    // 1. Spam filter
    if (filterSpam) {
      list = list.filter((line) => !isTranslationSpamLine(line));
    }

    // ZombieBuddy's routine lines; one that reports trouble stays.
    if (hideZb) {
      list = list.filter((line) => !line.includes('[ZB]') || /^(ERROR|WARN)|Exception|Error:/.test(line));
    }

    // 2. Severity filter
    if (severityFilter === 'ERRORS') {
      list = list.filter((l) =>
        /exception|error|stack trace|crash|nullpointer|failed|kahlua/i.test(l)
      );
    } else if (severityFilter === 'LUA') {
      list = list.filter((l) => /lua|function|require|script/i.test(l));
    } else if (severityFilter === 'JAVA') {
      list = list.filter((l) => /java|\.java|jvm|kahlua|zombie\./i.test(l));
    } else if (severityFilter === 'BRIDGE') {
      list = list.filter((l) => /pzmodstudio|bridge|companion/i.test(l));
    }

    // 3. Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((l) => l.toLowerCase().includes(q));
    }

    return list;
  }, [activeTab, filterSpam, hideZb, severityFilter, searchQuery, clearedAnchors]);

  const handleClearActiveTab = () => {
    if (!activeTab) return;
    // The game's console is a shared store: empty it, so the header and new lines show. When the
    // tab shows the game's console.txt instead (a game the app did not start), that is read again
    // every two seconds: the anchor below keeps what was cleared off the screen.
    if (activeTab.id === 'live_console') {
      clearLiveConsole();
    }
    if (activeTab.lines.length === 0) return;
    setClearedAnchors((prev) => ({
      ...prev,
      [activeTab.id]: activeTab.lines[activeTab.lines.length - 1],
    }));
  };

  const handleCopyLogs = () => {
    const text = filteredLines.join('\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Auto-scroll terminal to bottom when new lines arrive in live mode
  useEffect(() => {
    if (activeTab?.isLive && terminalContainerRef.current) {
      terminalContainerRef.current.scrollTop = terminalContainerRef.current.scrollHeight;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredLines.length, activeTabId]);

  /** The page's head: title, the Live line (Full mode) and the two buttons, on one line where it fits. */
  const pageHead = (live: React.ReactNode) => (
    <PageHeader
      className="mb-2 shrink-0"
      icon={<Activity className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />}
      title={<span title={t('monitor.console.subtitle')}>{t('monitor.console.title')}</span>}
    >
      {live}
      <div className="pz-actions ml-auto">
        <div role="group" aria-label={t('monitor.console.title')} className="flex flex-wrap gap-1">
          {fullMode && <button type="button" data-tone="neutral" aria-pressed={!showResources} onClick={() => { setGuardian(false); setResources(false); }} className="pz-btn pz-button px-3 py-1 text-xs font-bold aria-pressed:underline">{t('perf.logs')}</button>}
          <button type="button" data-tone="neutral" aria-pressed={showResources && !guardian} onClick={() => { setGuardian(false); setResources(true); }} className="pz-btn pz-button px-3 py-1 text-xs font-bold aria-pressed:underline">{t('health.tabs.live')}</button>
          <button type="button" data-tone="neutral" aria-pressed={guardian} onClick={() => setGuardian(true)} className="pz-btn pz-button px-3 py-1 text-xs font-bold aria-pressed:underline">Guardian Live</button>
        </div>
        <button type="button" data-tone="neutral" className="pz-btn pz-button pz-btn-pill px-2.5 py-1 text-xs" onClick={() => openWindow({kind:'metrics', target:'metrics', title:t('perf.advanced')})}>{t('perf.advanced')} ↗</button>
        {onShowPerformance && fullMode && (
          <button data-tone="neutral" onClick={onShowPerformance} className="pz-btn pz-button pz-btn-pill px-2.5 py-1 text-[11px] text-sky-300" title={t('health.tabs.performance')}>
            <Activity className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('health.tabs.performance')}</span>
          </button>
        )}
        <button data-tone="go" onClick={() => TauriService.openLogsFolder(paths.user_zomboid_dir)} className="pz-btn pz-button pz-btn-pill px-2.5 py-1 text-[11px] font-medium" title={t('monitor.console.logsFolderTitle')}>
          <FolderOpen className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
          <span>{t('monitor.console.logsFolder')}</span>
        </button>
      </div>
    </PageHeader>
  );

  if (!paths.is_valid) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 bg-slate-950 text-slate-200 font-sans">
        <div className="pz-card max-w-md w-full bg-slate-900/80 border border-amber-500/40 rounded-2xl p-6 text-center space-y-4 shadow-xl">
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/30 flex items-center justify-center mx-auto">
            <FolderX className="w-6 h-6" />
          </div>
          <div>
            <h3 className="pz-section-title text-base font-bold text-slate-100">{t('monitor.launch.setupTitle')}</h3>
            <p className="pz-quiet text-xs text-slate-400 mt-1 leading-relaxed">{t('monitor.launch.setupBody')}</p>
          </div>
          <button data-tone="go"
            onClick={onGoToSettings}
            className="pz-btn pz-btn-primary w-full flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-medium text-xs py-2.5 shadow transition cursor-pointer"
          >
            {t('monitor.launch.setupButton')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pz-renew pz-monitor flex-1 flex flex-col bg-slate-950 text-slate-100 overflow-hidden p-3 sm:p-4 font-sans min-h-0">
      {/* Head: the screen's name (what it shows is in the help and its tooltip), what is happening now, and two buttons */}
      {!showResources ? (
        <LivePanel
          paths={paths}
          mods={mods}
          errorCards={errorCards.filter((c) => (c.log ?? 'game') === 'game')}
          onModsChanged={onRefreshMods}
          focusToken={liveFocus}
          foldToken={focus?.token ?? null}
          header={pageHead}
          resizer={liveResizer}
        />
      ) : (
        pageHead(null)
      )}

      {guardian ? <div className="min-h-0 flex-1 overflow-y-auto"><GuardianLiveView /></div> : showResources && <section data-help="health.tab.live" className="min-h-0 flex-1 overflow-y-auto"><h2 className="mb-3 font-bold">{t('health.tabs.live')}</h2><GameLivePanel paths={paths} /></section>}
      {/* Main Grid: Console Terminal Watcher (Left) vs Actionable Cards (Right) */}
      <div
        ref={splitRef}
        style={{ display: showResources ? 'none' : undefined, ['--log-w' as string]: `${logSplit ?? SPLIT_DEFAULT}%` }}
        hidden={showResources}
        className="flex-1 grid grid-cols-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] gap-3 lg:gap-0 lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(280px,var(--log-w))_20px_minmax(280px,1fr)] min-h-0 overflow-hidden"
      >
        {/* Left Column (7 cols): Realtime & Historical Multi-Tab Log Inspector */}
        <div ref={logColRef} data-object="console" data-own-find data-help="monitor.log" className="pz-panel pz-surface-solid flex flex-col shadow relative min-h-0 overflow-hidden">
          {/* Top Tabs Bar */}
          <div data-part="tabs" className="bg-slate-950 border-b border-slate-800 flex items-center justify-between px-2 pt-1.5 shrink-0 gap-2 relative z-30">
            {/* Tabs List (Only the tabs scroll horizontally if there are many) */}
            <div className="pz-log-tabs flex items-center gap-1 overflow-x-auto no-scrollbar flex-1 min-w-0">
              {!shownTabs.some((tab) => tab.isLive) && (
                <button data-tone="neutral"
                  type="button"
                  onClick={() => void openLastSession()}
                  title={t('monitor.console.openLastSessionTitle')}
                  className="pz-btn flex items-center gap-1.5 px-3 py-1.5 mb-1 text-xs font-bold text-sky-200 border border-sky-800/70 hover:bg-sky-900/40 cursor-pointer shrink-0"
                >
                  <History className="w-3.5 h-3.5" aria-hidden="true" />
                  {t('monitor.console.openLastSession')}
                </button>
              )}
              {shownTabs.map((tab, ti) => {
                const isActive = tab.id === activeTab.id;
                return (
                  <button
                    key={tab.id}
                    {...menuSubjectProps('tab', tab.title, (): MenuItem[] => [
                      // Open it, move it as dragging does, close it as its ✕ does.
                      ...(isActive ? [] : [{ label: t('contextMenu.subject.open'), icon: PanelTop, tone: 'go' as const, onSelect: () => setActiveTabId(tab.id) }]),
                      ...(ti > 0 ? [{ label: t('contextMenu.tab.moveLeft'), icon: ArrowLeft, onSelect: () => moveTab(tab.id, shownTabs[ti - 1].id) }] : []),
                      ...(ti < shownTabs.length - 1 ? [{ label: t('contextMenu.tab.moveRight'), icon: ArrowRight, onSelect: () => moveTab(tab.id, shownTabs[ti + 1].id) }] : []),
                      ...(!isPermanentTab(tab.id) ? [{ label: t('monitor.console.closeTab'), icon: X, danger: true, separatorBefore: true, onSelect: () => handleCloseTab(tab.id, { stopPropagation: () => undefined } as React.MouseEvent) }] : []),
                    ])}
                    draggable
                    onDragStart={(e) => {
                      setDraggedTab(tab.id);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      if (draggedTab) e.preventDefault();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggedTab) moveTab(draggedTab, tab.id);
                      setDraggedTab(null);
                    }}
                    onDragEnd={() => setDraggedTab(null)}
                    onClick={() => setActiveTabId(tab.id)}
                    aria-pressed={isActive}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-t-lg text-xs font-medium border-t border-x transition cursor-pointer shrink-0 max-w-[200px] truncate ${
                      isActive
                        ? 'bg-slate-900 text-emerald-400 border-slate-700 font-bold shadow'
                        : 'bg-slate-950 text-slate-400 hover:text-slate-200 border-transparent hover:bg-slate-900/50'
                    }`}
                  >
                    <span className="truncate">{tab.title}</span>
                    {!isPermanentTab(tab.id) && (
                      <span
                        onClick={(e) => handleCloseTab(tab.id, e)}
                        className="text-slate-500 hover:text-red-400 rounded-full p-0.5"
                        title={t('monitor.console.closeTab')}
                      >
                        <X className="w-3 h-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Fixed Right Actions (Add Log Button + Menu + Save Snapshot + Copy + Clear) */}
            <div className="flex items-center gap-1.5 pb-1 shrink-0 relative">
              {saveStatus && (
                <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/80 px-2 py-1 rounded border border-emerald-700/60 animate-fade-in truncate max-w-[130px]" title={t('monitor.logs.savedTitle', { name: saveStatus })}>
                  {t('monitor.logs.saved')}
                </span>
              )}

              {/* Add New Tab Dropdown Button */}
              <div className="relative" ref={addMenuRef}>
                <button data-tone="good"
                  onClick={handleOpenAddMenu}
                  className="pz-btn flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-md transition cursor-pointer"
                  title={t('monitor.logs.loadLogTitle')}
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{t('monitor.logs.loadLog')}</span>
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                </button>

                {isAddMenuOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-72 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-50 p-2 space-y-1 animate-fade-in text-xs select-none">
                    <div className="pz-label px-2 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
                      {t('monitor.logs.availableLogs')}
                    </div>

                    <div className="max-h-48 overflow-y-auto space-y-0.5 pr-1">
                      {availableLogs.length === 0 ? (
                        <div className="p-2 text-slate-500 text-center">{t('monitor.logs.searchingLogs')}</div>
                      ) : (
                        availableLogs.map((item) => (
                          <button
                            key={item.absolute_path}
                            onClick={() => handleOpenLogFile(item)}
                            className="pz-list-row w-full flex items-center justify-between p-2 hover:bg-slate-800 text-slate-200 text-left transition cursor-pointer group"
                          >
                            <div className="flex items-center gap-2 truncate">
                              <FileText className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                              <span className="truncate">{formatLogDisplayName(item)}</span>
                            </div>
                            <span className="text-[10px] text-slate-500 font-mono shrink-0 ml-2">
                              {formatBytes(item.size_bytes)}
                            </span>
                          </button>
                        ))
                      )}
                    </div>

                    <div className="border-t border-slate-800 pt-1">
                      <button
                        onClick={handlePickCustomLog}
                        className="pz-list-row w-full flex items-center gap-2 p-2 hover:bg-emerald-950/60 text-emerald-300 font-medium transition cursor-pointer text-left"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>{t('monitor.logs.browseFile')}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Save Snapshot to Zomboid/Logs */}
              <button
                onClick={handleSaveSnapshot}
                className="p-1.5 text-slate-400 hover:text-emerald-400 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded transition cursor-pointer"
                title={t('monitor.logs.saveSnapshotTitle')}
              >
                <Save className="w-3.5 h-3.5 text-emerald-400" />
              </button>

              {/* Copy logs */}
              <button
                onClick={handleCopyLogs}
                className="p-1.5 text-slate-400 hover:text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded transition cursor-pointer"
                title={t('monitor.console.copyTitle')}
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>

              {/* Clear logs */}
              <button
                onClick={handleClearActiveTab}
                className="p-1.5 text-slate-400 hover:text-red-400 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded transition cursor-pointer"
                title={t('monitor.console.clearTitle')}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Search & Severity Filters Bar */}
          <div data-part="toolbar" className="pz-actions bg-slate-900 px-3 py-2 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                data-own-find-input
                {...searchSubject(t('monitor.console.title'), searchQuery ? () => setSearchQuery('') : undefined)}
                placeholder={t('monitor.console.searchPlaceholder')}
                className="pz-input w-full bg-slate-950 border border-slate-700 pl-8 pr-7 py-1 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 text-xs"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Severity Filter Chips */}
            <div className="flex items-center gap-1 font-mono text-[11px]" role="group" data-menu-subject="filter">
              <button
                onClick={() => setSeverityFilter('ALL')}
                aria-pressed={severityFilter === 'ALL'}
                data-menu-default=""
                className={`px-2 py-0.5 rounded transition cursor-pointer ${
                  severityFilter === 'ALL'
                    ? 'bg-slate-700 text-slate-100 font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t('monitor.console.filterAll')}
              </button>
              <button
                onClick={() => setSeverityFilter('ERRORS')}
                aria-pressed={severityFilter === 'ERRORS'}
                className={`px-2 py-0.5 rounded transition cursor-pointer ${
                  severityFilter === 'ERRORS'
                    ? 'bg-red-950 text-red-300 border border-red-800 font-bold'
                    : 'text-slate-400 hover:text-red-400'
                }`}
              >
                {t('monitor.console.filterErrors')}
              </button>
              <button
                onClick={() => setSeverityFilter('LUA')}
                aria-pressed={severityFilter === 'LUA'}
                className={`px-2 py-0.5 rounded transition cursor-pointer ${
                  severityFilter === 'LUA'
                    ? 'bg-blue-950 text-blue-300 border border-blue-800 font-bold'
                    : 'text-slate-400 hover:text-blue-400'
                }`}
              >
                {t('monitor.console.filterLua')}
              </button>
              <button
                onClick={() => setSeverityFilter('JAVA')}
                aria-pressed={severityFilter === 'JAVA'}
                className={`px-2 py-0.5 rounded transition cursor-pointer ${
                  severityFilter === 'JAVA'
                    ? 'bg-amber-950 text-amber-300 border border-amber-800 font-bold'
                    : 'text-slate-400 hover:text-amber-400'
                }`}
              >
                {t('monitor.console.filterJava')}
              </button>
              {showAdvanced && (
              <button
                onClick={() => setSeverityFilter('BRIDGE')}
                aria-pressed={severityFilter === 'BRIDGE'}
                className={`px-2 py-0.5 rounded transition cursor-pointer ${
                  severityFilter === 'BRIDGE'
                    ? 'bg-purple-950 text-purple-300 border border-purple-800 font-bold'
                    : 'text-slate-400 hover:text-purple-400'
                }`}
              >
                {t('monitor.console.filterBridge')}
              </button>
              )}
            </div>

            {/* What is left out of every tab: translation spam and ZombieBuddy's routine lines */}
            <div className="flex items-center gap-1.5 text-[11px]">
              <button
                onClick={() => setFilterSpam(!filterSpam)}
                className={`flex items-center gap-1 px-2 py-0.5 rounded border transition cursor-pointer ${filterSpam ? 'text-emerald-300 border-emerald-800' : 'text-slate-400 border-slate-700 hover:text-slate-200'}`}
                title={t('monitor.console.spamFilterTitle')}
                aria-pressed={filterSpam}
              >
                <Filter className={`w-3 h-3 ${filterSpam ? 'text-emerald-400' : 'text-slate-500'}`} aria-hidden="true" />
                <span>{filterSpam ? t('monitor.console.spamActive') : t('monitor.console.spamShowAll')}</span>
              </button>
              <label className="flex items-center gap-1 px-2 py-0.5 rounded border border-slate-700 text-slate-300 select-none cursor-pointer" title={t('monitor.console.hideZbTitle')}>
                <input type="checkbox" checked={hideZb} onChange={toggleHideZb} className="accent-emerald-500" />
                <span>{t('monitor.console.hideZb')}</span>
              </label>
            </div>
          </div>

          {/* Log Lines Terminal Area */}
          <div ref={terminalContainerRef} data-part="screen" className="flex-1 p-3 font-mono text-xs bg-slate-950 overflow-y-auto space-y-1 select-text min-h-0"
            onContextMenu={(e) => {
              // A line: copy it, with the lines around it, or search for it.
              const at = Number((e.target as HTMLElement).closest?.('[data-line]')?.getAttribute('data-line'));
              if (Number.isInteger(at) && filteredLines[at] !== undefined) offerSubjectItems(e, lineMenuItems(filteredLines, at, setSearchQuery));
            }}>
            {filteredLines.length === 0 ? (
              <p className="pz-quiet px-2 py-1 text-[11px] text-slate-500">
                {t('monitor.console.noLines')}
                {searchQuery && <span className="text-slate-600"> {t('monitor.console.tryChangingSearch', { query: searchQuery })}</span>}
              </p>
            ) : (
              filteredLines.map((log, idx) => {
                const isErr = /exception|error|stack trace|crash|nullpointer|failed/i.test(log);
                const isWarn = /warning|warn/i.test(log);
                const isBridge = /pzmodstudio|bridge/i.test(log);

                return (
                  <div
                    key={idx}
                    data-menu-subject="line" data-level={isErr ? 'error' : isWarn ? 'warn' : isBridge ? 'bridge' : undefined}
                    data-line={idx}
                    className={`leading-relaxed px-2 py-0.5 rounded text-[11px] ${
                      isErr
                        ? 'text-red-400 font-bold bg-red-950/30 border-l-2 border-red-500'
                        : isWarn
                        ? 'text-amber-300 bg-amber-950/20 border-l-2 border-amber-500'
                        : isBridge
                        ? 'text-purple-300 bg-purple-950/20 border-l-2 border-purple-500'
                        : 'text-slate-300 hover:bg-slate-900/60'
                    }`}
                  >
                    {log}
                  </div>
                );
              })
            )}
          </div>

          {/* Terminal Footer Bar */}
          <div data-part="status" className="bg-slate-900 px-3 py-1.5 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400 font-mono shrink-0">
            <span>{t('monitor.console.linesCount', { shown: filteredLines.length, total: activeTab.lines.length })}</span>
            {searchQuery && (
              <span className="text-emerald-400">{t('monitor.console.activeFilter', { query: searchQuery })}</span>
            )}
            {activeTab.filePath && (
              <span className="truncate max-w-xs text-slate-500" title={activeTab.filePath}>
                {activeTab.filePath}
              </span>
            )}
          </div>
        </div>

        <div className="hidden lg:flex relative">
          <ResizeHandle
            axis="x"
            className="flex flex-1"
            getSize={() => logColRef.current?.offsetWidth ?? 0}
            setSize={(px) => setLogSplit(splitPercent(px, splitWidth(), SPLIT_MIN_PX, SPLIT_MIN_PX + 20))}
            onReset={() => setLogSplit(null)}
            title={t('monitor.resize.splitTitle')}
            label={t('monitor.resize.splitLabel')}
          />
          <MeetingGrip
            className="absolute left-1/2 -translate-x-1/2 top-0"
            from={() => ({ logPx: logColRef.current?.offsetWidth ?? 0, livePx: liveResizer.current?.get() ?? null })}
            room={() => ({ totalW: splitWidth(), minLog: SPLIT_MIN_PX, minCards: SPLIT_MIN_PX + 20, minLive: 0, maxLive: 4000 })}
            apply={(s) => {
              setLogSplit(s.logPercent);
              if (s.livePx !== null) liveResizer.current?.set(s.livePx);
            }}
            onReset={() => {
              setLogSplit(null);
              liveResizer.current?.reset();
            }}
            title={t('monitor.resize.meetTitle')}
            label={t('monitor.resize.meetLabel')}
          />
        </div>

        {/* Right Column: what the game threw and warned about, with what can be done. */}
        <DiagnosticsPanel
          playedClient={cardLog === 'game' && running.live_console === false}
          paths={paths}
          mods={mods}
          errorCards={errorCards.filter((c) => (c.log ?? 'game') === cardLog)}
          logLines={activeTab?.lines ?? []}
          reportLines={cardLines}
          onRefreshMods={onRefreshMods}
          onOpenMerger={onOpenMerger}
          onSwitchOffMod={onSwitchOffMod}
          onClearErrorCards={onClearErrorCards}
          onDismissErrorCard={onDismissErrorCard}
          onInspect={(term) => {
            setSearchQuery(term);
            setSeverityFilter('ALL');
          }}
          onStatus={(message) => {
            setSaveStatus(message);
            setTimeout(() => setSaveStatus(null), 4000);
          }}
          profileName={profileName}
          viewingOther={activeTab && !LIVE_TABS.includes(activeTab.id) ? activeTab.title : null}
          cardsFrom={cardLog === 'game' ? null : activeTab?.title ?? null}
          focus={noticeCard}
          onFocusClose={() => setNoticeCard(null)}
          above={
            <>
              {noticeMissing && (
                <div className="flex items-start gap-2 px-3 py-1.5 rounded-lg bg-slate-950/60 border border-cyan-800/60 text-[11px] text-cyan-200 shrink-0">
                  <span className="flex-1">{t('monitor.cards.noticeMissing', { message: noticeMissing })}</span>
                  <button type="button" onClick={() => setNoticeMissing(null)} className="text-cyan-400 hover:text-cyan-200 cursor-pointer" title={t('monitor.cards.dismiss')}>
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
              {noticeLog ? <ZbExcludedNotice excluded={zbExcluded} place={noticeLog} /> : null}
            </>
          }
        />
      </div>
    </div>
  );
};
