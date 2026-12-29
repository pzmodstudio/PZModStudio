import React, { useState, useRef, useEffect } from 'react';
import { busyAttr } from '../../theme/stateAttrs';
import { ResourceMeter } from '../common/ResourceMeter';
import { QuickSearchButton } from '../quick/QuickSearchButton';
import { WikiButton } from '../common/WikiButton';
import { withKeys } from '../../utils/shortcuts';
import { runOnce } from '../../utils/playMemory';
import { useTaskbar } from '../../services/taskbar';
import { openModDiagnosis, useModFocus } from '../../services/modFocus';
import { diagnosisButton } from '../diagnosis/modDiagnosis';
import { openCompanion } from '../windows/open';
import { MessageCircleQuestion, Play, Activity, ChevronDown, Layout, Zap, Check, Layers, Crosshair, Home, Stethoscope, Gauge, Square, CheckSquare } from 'lucide-react';
import { TauriService } from '../../services/tauri';
import { GameLaunchMode, GameInstall, LaunchTarget } from '../../types';
import { StudioPathsUI } from '../settings/SettingsModule';
import { CustomLaunchDialog } from './CustomLaunchDialog';
import { isWindows } from '../../utils/platform';
import { reviewJava } from '../common/javaReview';
import { useTranslation } from 'react-i18next';
import { protectionWords } from '../builds/protection';
import { useUiMode } from '../../hooks/useUiMode';
import { chosenLaunchMode, defaultLaunchMode, simpleLaunchMode } from '../../utils/uiMode';
import { useGameBuilds } from '../builds/useGameBuilds';
import { BuildPicker } from '../builds/BuildPicker';
import { OPEN_PLAY_MENU_EVENT } from '../health/WaitingAuthorCard';
import { LAUNCHED_EVENT, SAVED_KEY, choiceLabel, pickChoice, selectorShown, openGameBuilds } from '../builds/gameBuilds';
import { GameRunChip } from './GameRunChip';
import './topbar.css';

interface StudioHeaderProps {
  /** Conflicts still needing a decision. */
  conflictCount: number;
  /** Conflicts already resolved or merged automatically. */
  resolvedConflictCount?: number;
  onNavigateToMerger?: () => void;
  activeProfileName?: string;
  /** The game build installed now, from the installed game's jar ("42.21"). */
  installedBuild?: string | null;
  /** The build the active profile was last played on from the Studio. */
  profileBuild?: string | null;
  /** The major build the active profile is set for by hand, when it is. */
  profileTarget?: string | null;
  /** Steam's view of the install: the branch and when it last updated. */
  install?: GameInstall | null;
  onNavigateToProfiles?: () => void;
  onRunSandbox: (mode: GameLaunchMode, target: LaunchTarget) => void | Promise<void>;
  /** For the Custom launch's lists of saves and servers. */
  paths?: StudioPathsUI;
  playStep?: string | null;
  activeProfileId?: string | null;
  /** The resource meter's click: Mod Health's Performance tab. */
  onOpenPerformance?: () => void;
  /** Opens the Doctor: a guided way through a problem. */
  onOpenDoctor?: () => void;
}

/** The modes; their words live in the locale files under header.modes.<id>. */
const LAUNCH_MODES: { id: GameLaunchMode; badgeColor: string; category: 'DEBUG' | 'NORMAL' }[] = [
  { id: 'DEBUG_FULLSCREEN', badgeColor: 'bg-emerald-950 text-emerald-300 border-emerald-800/80', category: 'DEBUG' },
  { id: 'DEBUG_WINDOWED', badgeColor: 'bg-cyan-950 text-cyan-300 border-cyan-800/80', category: 'DEBUG' },
  { id: 'NORMAL_FULLSCREEN', badgeColor: 'bg-amber-950 text-amber-300 border-amber-800/80', category: 'NORMAL' },
  { id: 'NORMAL_WINDOWED', badgeColor: 'bg-purple-950 text-purple-300 border-purple-800/80', category: 'NORMAL' },
];

export const StudioHeader: React.FC<StudioHeaderProps> = ({
  conflictCount,
  resolvedConflictCount = 0,
  onNavigateToMerger,
  activeProfileName,
  installedBuild = null,
  profileBuild = null,
  profileTarget = null,
  install = null,
  onNavigateToProfiles,
  onRunSandbox,
  paths,
  playStep,
  activeProfileId = null,
  onOpenPerformance,
  onOpenDoctor,
}) => {
  const { t, i18n } = useTranslation();
  // Simple leaves out the Merger's conflict count and the resource meter: Complete has them.
  const [uiMode] = useUiMode();
  const simple = uiMode === 'simple';
  const taskbarOn = useTaskbar().on;
  // A mod in view: the button is that mod's diagnosis; with none, the Diagnostics screen.
  const diag = diagnosisButton(useModFocus());
  const modeText = (id: GameLaunchMode) => ({
    title: t(`header.modes.${id}.title`),
    badge: t(`header.modes.${id}.badge`),
    // Simple shows only the two normal modes, said without "-debug".
    description: t(simple && (id === 'NORMAL_FULLSCREEN' || id === 'NORMAL_WINDOWED') ? `simple.header.${id}` : `header.modes.${id}.description`),
    buttonLabel: t(`header.modes.${id}.button`),
  });
  // The launch mode last used, when the player wants it remembered (Settings; on by default).
  // Without it every start of the Studio went back to Debug and the player changed it each time.
  const [chosenMode, setChosenMode] = useState<GameLaunchMode | null>(() => chosenLaunchMode());
  // Simple has no Debug modes: a Debug pick from Complete starts the same game without -debug.
  const pickedMode = chosenMode ?? defaultLaunchMode();
  const selectedMode = simple ? simpleLaunchMode(pickedMode) : pickedMode;
  const shownModes = simple ? LAUNCH_MODES.filter((m) => m.category === 'NORMAL') : LAUNCH_MODES;
  const setSelectedMode = (mode: GameLaunchMode) => {
    setChosenMode(mode);
    localStorage.setItem('pz_last_launch_mode', mode);
  };
  // Where the game goes once it starts: the main menu, one save or one server ("Custom"),
  // remembered like the mode.
  const [target, setTargetRaw] = useState<LaunchTarget>(() => {
    if (localStorage.getItem('pz_remember_launch_mode') === 'false') return { kind: 'menu' };
    try {
      const saved = JSON.parse(localStorage.getItem('pz_launch_target') ?? 'null') as LaunchTarget | null;
      if (saved && (saved.kind === 'save' || saved.kind === 'server' || saved.kind === 'menu')) return saved;
    } catch {
      // a broken value: the main menu
    }
    return { kind: 'menu' };
  });
  const setTarget = (next: LaunchTarget) => {
    setTargetRaw(next);
    try {
      localStorage.setItem('pz_launch_target', JSON.stringify(next));
    } catch {
      // only a convenience
    }
  };
  const [customOpen, setCustomOpen] = useState(false);
  // Which build Play starts (stable, a frozen copy, the pre-release), when there is a choice.
  const builds = useGameBuilds(paths, true, 30000, 3000);
  const [buildKey, setBuildKey] = useState<string | null>(() => localStorage.getItem(SAVED_KEY));
  const chosenBuild = pickChoice(builds.view, buildKey);
  useEffect(() => {
    const picked = () => setBuildKey('steam');
    window.addEventListener('pz-stable-picked', picked);
    return () => window.removeEventListener('pz-stable-picked', picked);
  }, []);
  const showBuild = selectorShown(builds.view);
  const readBuilds = builds.read;
  const pickBuild = (key: string) => {
    setBuildKey(key);
    localStorage.setItem(SAVED_KEY, key);
  };
  const [dismissedWrong, setDismissedWrong] = useState(0);
  const wrongLaunch = builds.view?.last_launch?.state === 'wrong' && builds.view.last_launch.started_at !== dismissedWrong ? builds.view.last_launch : null;
  useEffect(() => {
    const again = () => void readBuilds();
    window.addEventListener(LAUNCHED_EVENT, again);
    return () => window.removeEventListener(LAUNCHED_EVENT, again);
  }, [readBuilds]);
  const targetName = target.kind === 'save' ? target.label : target.kind === 'server' ? target.name : '';
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const open = () => setIsDropdownOpen(true);
    window.addEventListener(OPEN_PLAY_MENU_EVENT, open);
    return () => window.removeEventListener(OPEN_PLAY_MENU_EVENT, open);
  }, []);
  // Measuring which mods take the most time (the Studio's in-game profiler), decided here before
  // the game opens: the list it goes into is only written while the game is closed.
  const [profilerOn, setProfilerOn] = useState<boolean | null>(null);
  const [profilerBusy, setProfilerBusy] = useState(false);
  const [profilerNote, setProfilerNote] = useState<string | null>(null);
  useEffect(() => {
    if (!isDropdownOpen || !paths?.is_valid) return;
    setProfilerNote(null);
    void TauriService.profilerStatus(paths).then((s) => setProfilerOn(s.on)).catch(() => setProfilerOn(null));
  }, [isDropdownOpen, paths]);
  const toggleProfiler = async () => {
    if (!paths || profilerOn === null || profilerBusy) return;
    setProfilerBusy(true);
    try {
      const s = await TauriService.setProfiler(paths, !profilerOn);
      setProfilerOn(s.on);
      setProfilerNote(null);
    } catch {
      setProfilerNote(t('header.measure.running'));
    } finally {
      setProfilerBusy(false);
    }
  };

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isDropdownOpen]);

  const activeModeConfig = modeText(selectedMode);

  /** Play is doing its work (checks, saving the list, starting the game): data-busy on its button. */
  const [launching, setLaunching] = useState(false);
  const launchingRef = useRef(false);
  const run = (mode: GameLaunchMode, next: LaunchTarget) => {
    void runOnce(launchingRef, async () => {
      setLaunching(true);
      try {
        await onRunSandbox(mode, next);
      } finally {
        setLaunching(false);
      }
    }).catch(() => undefined);
  };

  const handleSelectMode = (mode: GameLaunchMode, executeImmediately = false) => {
    setSelectedMode(mode);
    setIsDropdownOpen(false);
    if (executeImmediately) {
      run(mode, target);
    }
  };

  return (
    <header data-help="shell.topbar" className="pz-top h-14 bg-slate-900 border-b border-slate-800 px-4 flex items-center justify-between select-none shrink-0 shadow-md relative z-40">
      {/* App Branding & Logo */}
      <div className="shrink-0 flex items-center gap-3">
        <img src="/app-badge.png" alt="" draggable={false} className="pz-top-badge w-9 h-9 shrink-0 drop-shadow-md" />
        <div>
          <h1 className="pz-top-title text-sm font-bold text-slate-100 leading-none flex items-center gap-2">
            PZ Mod Studio
            <span className="pz-top-chip text-[10px] font-normal text-emerald-400 bg-emerald-950/60 border border-emerald-800/80 px-1.5 py-0.5 rounded font-mono">
              v{__APP_VERSION__}
            </span>
          </h1>
          <p className="pz-top-tag max-w-[11rem] text-[11px] text-slate-400 leading-tight mt-0.5 font-mono" title={t('header.tagline')}>
            {t('header.tagline')}
          </p>
        </div>
      </div>

      {/* Center Status Indicators */}
      <div className="pz-top-mid hidden md:flex min-w-0 flex-1 justify-center items-center gap-3 mx-3 text-xs">
        <WikiButton />
        <QuickSearchButton />
        {/* Active Profile Badge */}
        <button data-tone="go"
          onClick={onNavigateToProfiles}
          data-help="shell.profile"
          className="pz-btn pz-prof pz-ink pz-top-chip flex items-center gap-2 px-3 py-1 rounded-full bg-slate-950 border border-slate-800 hover:border-emerald-600/60 transition cursor-pointer group shadow-inner"
          title={activeProfileName ? `${activeProfileName}\n${t('header.profileTitle')}` : t('header.profileTitle')}
        >
          <Layers className="w-3.5 h-3.5 text-emerald-400 group-hover:scale-110 transition-transform" />
          <span className="pz-top-label text-slate-400 font-mono text-[11px]">{t('header.profile')}</span>
          <span className="pz-top-name font-bold font-mono text-emerald-300 group-hover:text-emerald-200 truncate">
            {activeProfileName || t('header.noProfile')}
          </span>
        </button>

        {/* The installed build, and whether this profile was last played on it: saves do not cross builds. */}
        {installedBuild && (() => {
          const major = (v: string) => v.split('.')[0];
          // A build set by hand speaks for the profile; else the one it was last played on.
          const targetCrossed = !!profileTarget && profileTarget !== major(installedBuild);
          const other = targetCrossed || (!profileTarget && profileBuild && profileBuild !== installedBuild);
          const crossed = targetCrossed || (!profileTarget && other && major(profileBuild!) !== major(installedBuild));
          return (
            <span
              className={`pz-top-chip flex items-center gap-1.5 px-3 py-1 rounded-full border font-mono text-[11px] shadow-inner ${
                crossed
                  ? 'bg-red-950/60 border-red-700/70 text-red-200'
                  : other
                  ? 'bg-amber-950/50 border-amber-700/60 text-amber-200'
                  : 'bg-slate-950 border-slate-800 text-slate-300'
              }`}
              title={(() => {
                const steam = install ? t('header.steamBranch', { branch: install.branch, updated: install.last_updated ? t('header.steamUpdated', { date: install.last_updated }) : '' }) : '';
                if (targetCrossed) return t('header.buildTargetCrossed', { target: profileTarget, installed: installedBuild });
                if (crossed) return t('header.buildCrossed', { played: profileBuild, installed: installedBuild, playedMajor: major(profileBuild!), installedMajor: major(installedBuild) });
                if (other) return t('header.buildOther', { played: profileBuild, installed: installedBuild });
                if (profileBuild) return t('header.buildSame', { installed: installedBuild, steam });
                return t('header.buildUnknown', { installed: installedBuild, steam });
              })()}
            >
              <span className="text-slate-400">{t('header.build')}</span>
              <span className="font-bold">{installedBuild}</span>
              {install && install.branch !== 'stable' && <span className="text-[10px] text-cyan-300">{install.branch}</span>}
              {other && <span className="text-[10px]">{t('header.profileOn', { build: profileBuild })}</span>}
            </span>
          );
        })()}

        {!simple && (
        <button data-tone="neutral"
          type="button"
          onClick={onNavigateToMerger}
          className="pz-btn pz-chip pz-chip-s pz-top-chip flex items-center gap-2 px-3 py-1 rounded-full bg-slate-950 border border-slate-800 hover:border-emerald-600/60 transition cursor-pointer"
          title={t('header.conflictsTitle', { pending: conflictCount, resolved: resolvedConflictCount })}
        >
          <span className={`w-2 h-2 rounded-full ${conflictCount > 0 ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`}></span>
          <span className="pz-top-label text-slate-400 font-mono">{t('header.conflicts')}</span>
          <span className={`pz-top-val font-bold font-mono ${conflictCount > 0 ? 'text-amber-400' : 'text-emerald-300'}`}>{t('header.pending', { count: conflictCount })}</span>
          {resolvedConflictCount > 0 && <span className="font-mono text-slate-500">{t('header.resolved', { count: resolvedConflictCount })}</span>}
        </button>
        )}

        {/* The game's numbers are on the live strip under this bar; here only the Studio's server. */}
        {/* With the bar on, its tray says the server runs. */}
        {paths && !simple && !taskbarOn && <ResourceMeter paths={paths} compact only="server" onOpen={onOpenPerformance} />}

        {paths && <button type="button" data-tone="go" data-window-keep onClick={openCompanion} title={t('doctorChat.title')} aria-label={t('doctorChat.title')} className="pz-btn pz-chip pz-chip-s pz-top-chip flex items-center gap-1 px-2 py-1 rounded-full">
          <MessageCircleQuestion size={15} /><span className="hidden xl:inline">{t('doctorChat.title')}</span>
        </button>}
        {onOpenDoctor && (
          <button data-tone="go"
            type="button"
            onClick={diag.mode === 'mod' ? () => openModDiagnosis(diag.target, diag.name) : onOpenDoctor}
            data-help="shell.diagnostics"
            data-window-keep
            title={diag.mode === 'mod' ? t('modDiagnosis.button.modTitle', { name: diag.name }) : t('modDiagnosis.button.allTitle')}
            className="pz-btn pz-chip pz-chip-s pz-top-chip flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-950 border border-sky-800/70 hover:border-sky-500 text-sky-200 font-bold cursor-pointer"
          >
            {/* With no mod in view, the sidebar's name for the same page: one name for one place. */}
            <Stethoscope className="w-3.5 h-3.5" aria-hidden="true" /> {diag.mode === 'mod' ? t('modDiagnosis.button.mod') : t('nav.health')}
          </button>
        )}

      </div>

      {/* An empty place for a look to show the game's state (html[data-game], html[data-server]); out of the flow. */}
      <span className="pz-bar-status" aria-hidden="true" />

      {/* Right Actions: Launch Sandbox */}
      <div className="shrink-0 flex items-center gap-2.5">
        <GameRunChip />
        {builds.view?.steam?.queued && <button type="button" data-tone="neutral" className="pz-btn text-warn-300 text-xs max-w-40 truncate" onClick={()=>openGameBuilds('')} title={protectionWords(i18n.language).title}>{protectionWords(i18n.language).queued}</button>}
        {playStep && (
          <span role="status" className="pz-quiet max-w-[220px] truncate text-[11px] text-ink-4">
            {playStep}
          </span>
        )}
        {wrongLaunch && (
          <button data-tone="neutral" type="button" onClick={() => setDismissedWrong(wrongLaunch.started_at)} title={t('builds.launch.wrong', { seen: wrongLaunch.seen ?? '?', expected: wrongLaunch.expected_dir })}
            className="pz-btn max-w-[260px] truncate px-3 py-1 rounded-full border border-red-700/70 bg-red-950/60 text-red-200 text-[11px] font-bold cursor-pointer">
            {t('builds.launch.wrongShort')}
          </button>
        )}
        {/* Launch Game with Dropdown */}
        <div ref={dropdownRef} className="relative flex items-center">
          <div data-help="shell.play" className="pz-play-split flex items-center shadow-lg rounded-lg overflow-hidden border border-emerald-600/40">
            {/* Main Action Button */}
            <button
              onClick={() => run(selectedMode, target)}
              disabled={launching || customOpen}
              {...busyAttr(launching)}
              data-shortcut="play"
              aria-keyshortcuts="Control+Enter"
              className="pz-play flex items-center gap-2 px-3.5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold transition cursor-pointer"
              title={withKeys(t, target.kind === 'menu' ? t('header.executeIn', { mode: activeModeConfig.title }) : t('header.target.title', { name: targetName, mode: activeModeConfig.title }), 'play')}
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span className="pz-play-label truncate">{target.kind === 'menu' ? (simple ? t('header.play') : activeModeConfig.buttonLabel) : t(`header.target.${target.kind}Button`, { name: targetName })}</span>
              {showBuild && chosenBuild && <span className="pz-play-build max-w-[120px] truncate text-[10px] font-normal text-emerald-100/90">· {choiceLabel(chosenBuild, t)}</span>}
              {(selectedMode === 'DEBUG_FULLSCREEN' || selectedMode === 'MONITORED') && (
                <Activity className="w-3.5 h-3.5 text-emerald-200 animate-pulse" />
              )}
              {(selectedMode === 'DEBUG_WINDOWED' || selectedMode === 'WINDOWED') && (
                <Layout className="w-3.5 h-3.5 text-cyan-200" />
              )}
              {selectedMode === 'NORMAL_FULLSCREEN' && (
                <Zap className="w-3.5 h-3.5 text-amber-200" />
              )}
              {(selectedMode === 'NORMAL_WINDOWED' || selectedMode === 'NORMAL') && (
                <Layout className="w-3.5 h-3.5 text-purple-200" />
              )}
            </button>

            {/* Dropdown Chevron Button */}
            <button
              disabled={customOpen || launching}
              onClick={() => setIsDropdownOpen((prev) => !prev)}
              className="pz-play-more px-2 py-2 bg-teal-700 hover:bg-teal-600 text-teal-100 transition cursor-pointer border-l border-teal-600/50 flex items-center justify-center"
              title={t('header.selectMode')}
            >
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {/* Dropdown Menu Popup */}
          {isDropdownOpen && (
            <div className="absolute right-0 top-full mt-2 w-88 bg-slate-900/95 border border-slate-700/80 rounded-xl shadow-2xl p-1.5 z-50 backdrop-blur-md space-y-1 animate-fade-in">
              <div className="pz-quiet px-2.5 py-1.5 text-[11px] font-bold text-slate-400 border-b border-slate-800 flex items-center justify-between">
                <span>{t('header.launchModes')}</span>
                <span className="text-[10px] font-mono text-slate-500">Project Zomboid</span>
              </div>

              {!simple && (
                <div className="pz-label px-2.5 pt-1 text-[10px] font-bold text-emerald-400 uppercase tracking-wider font-mono">
                  {t('header.debugModes')}
                </div>
              )}

              {shownModes.filter((m) => m.category === 'DEBUG').map((mode) => {
                const isSelected = selectedMode === mode.id;
                const words = modeText(mode.id);
                return (
                  <button
                    key={mode.id}
                    onClick={() => handleSelectMode(mode.id)}
                    className={`pz-card w-full text-left p-2.5 transition cursor-pointer flex items-start gap-2.5 ${
                      isSelected
                        ? 'bg-slate-800/90 border border-emerald-500/40 text-slate-100 shadow-inner'
                        : 'hover:bg-slate-800/50 text-slate-300 border border-transparent'
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">
                      {mode.id === 'DEBUG_FULLSCREEN' && (
                        <div className="w-6 h-6 rounded-md bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                          <Activity className="w-3.5 h-3.5" />
                        </div>
                      )}
                      {mode.id === 'DEBUG_WINDOWED' && (
                        <div className="w-6 h-6 rounded-md bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                          <Layout className="w-3.5 h-3.5" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span className="text-xs font-bold text-slate-200 truncate">{words.title}</span>
                        <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border shrink-0 ${mode.badgeColor}`}>
                          {words.badge}
                        </span>
                      </div>
                      <p className="pz-quiet text-[10px] text-slate-400 leading-tight">{words.description}</p>
                    </div>

                    {isSelected && <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />}
                  </button>
                );
              })}

              <div className={`pz-label px-2.5 pt-2 text-[10px] font-bold text-amber-400 uppercase tracking-wider font-mono ${simple ? '' : 'border-t border-slate-800/80'}`}>
                {simple ? t('simple.header.how') : t('header.normalModes')}
              </div>

              {LAUNCH_MODES.filter((m) => m.category === 'NORMAL').map((mode) => {
                const isSelected = selectedMode === mode.id;
                const words = modeText(mode.id);
                return (
                  <button
                    key={mode.id}
                    onClick={() => handleSelectMode(mode.id)}
                    className={`pz-card w-full text-left p-2.5 transition cursor-pointer flex items-start gap-2.5 ${
                      isSelected
                        ? 'bg-slate-800/90 border border-emerald-500/40 text-slate-100 shadow-inner'
                        : 'hover:bg-slate-800/50 text-slate-300 border border-transparent'
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">
                      {mode.id === 'NORMAL_FULLSCREEN' && (
                        <div className="w-6 h-6 rounded-md bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                          <Zap className="w-3.5 h-3.5" />
                        </div>
                      )}
                      {mode.id === 'NORMAL_WINDOWED' && (
                        <div className="w-6 h-6 rounded-md bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400">
                          <Layout className="w-3.5 h-3.5" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span className="text-xs font-bold text-slate-200 truncate">{words.title}</span>
                        <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border shrink-0 ${mode.badgeColor}`}>
                          {words.badge}
                        </span>
                      </div>
                      <p className="pz-quiet text-[10px] text-slate-400 leading-tight">{words.description}</p>
                    </div>

                    {isSelected && <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />}
                  </button>
                );
              })}

              {!simple && profilerOn !== null && (
                <>
                  <div className="pz-label px-2.5 pt-2 pb-1 text-[10px] font-bold text-violet-300 uppercase tracking-wider font-mono border-t border-slate-800/80 mt-1">
                    {t('header.measure.section')}
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleProfiler()}
                    disabled={profilerBusy}
                    className={`pz-card w-full text-left p-2.5 transition cursor-pointer flex items-start gap-2.5 border disabled:opacity-60 ${profilerOn ? 'bg-slate-800/80 border-violet-600/50' : 'hover:bg-slate-800/50 border-transparent'}`}
                  >
                    {profilerOn ? <CheckSquare className="w-4 h-4 text-violet-300 shrink-0 mt-0.5" aria-hidden="true" /> : <Square className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                        <Gauge className="w-3.5 h-3.5 text-violet-300" aria-hidden="true" />
                        {t('header.measure.title')}
                      </div>
                      <p className="pz-quiet text-[10px] text-slate-400 leading-tight mt-0.5">{profilerNote ?? (profilerOn ? t('header.measure.on') : t('header.measure.off'))}</p>
                    </div>
                  </button>
                </>
              )}

              {builds.view && <BuildPicker view={builds.view} chosen={chosenBuild} onPick={pickBuild} onClose={() => setIsDropdownOpen(false)} />}

              <div className="pz-label px-2.5 pt-2 pb-1 text-[10px] font-bold text-sky-400 uppercase tracking-wider font-mono border-t border-slate-800/80 mt-1">
                {t('header.target.section')}
              </div>
              {paths && <button type="button" className="pz-card w-full text-left px-3 py-2 text-xs text-info hover:bg-surface-up"
                onClick={() => { setIsDropdownOpen(false); void reviewJava({ paths, build: chosenBuild, manual: true }); }}>
                {t('javaReview.title')}
              </button>}
              {paths && <button type="button" className="pz-card w-full text-left px-3 py-2 text-xs text-info hover:bg-surface-up"
                onClick={() => { setIsDropdownOpen(false); openGameBuilds('sessions'); }}>{t('fz.title')}</button>}
              <button
                type="button"
                onClick={() => {
                  setTarget({ kind: 'menu' });
                  setIsDropdownOpen(false);
                }}
                className={`pz-card w-full text-left p-2.5 transition flex items-center gap-3 cursor-pointer border ${target.kind === 'menu' ? 'bg-slate-800/80 border-emerald-700/60' : 'hover:bg-slate-800/50 border-transparent'}`}
              >
                <div className="w-8 h-8 rounded-md flex items-center justify-center shrink-0 bg-slate-950 border border-slate-700 text-slate-300">
                  <Home className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-slate-200">{t('header.target.menu')}</div>
                  <p className="pz-quiet text-[10px] text-slate-400 leading-tight">{t('header.target.menuBlurb')}</p>
                </div>
                {target.kind === 'menu' && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsDropdownOpen(false);
                  setCustomOpen(true);
                }}
                disabled={!paths}
                className={`pz-card w-full text-left p-2.5 transition flex items-center gap-3 cursor-pointer border ${target.kind !== 'menu' ? 'bg-slate-800/80 border-emerald-700/60' : 'hover:bg-slate-800/50 border-transparent'}`}
              >
                <div className="w-8 h-8 rounded-md flex items-center justify-center shrink-0 bg-sky-950 border border-sky-800 text-sky-300">
                  <Crosshair className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-slate-200">{t('header.target.custom')}</div>
                  <p className="pz-quiet text-[10px] text-slate-400 leading-tight truncate">
                    {target.kind === 'menu' ? t(!simple && isWindows ? 'externalLaunch.blurb' : 'header.target.customBlurb') : t(`header.target.${target.kind}Now`, { name: targetName })}
                  </p>
                </div>
                {target.kind !== 'menu' && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
              </button>
            </div>
          )}
          {customOpen && paths && (
            <CustomLaunchDialog
              paths={paths}
              allowExternal={!simple && isWindows}
              activeProfileId={activeProfileId}
              initial={target}
              modes={shownModes.map((m) => m.id)}
              mode={selectedMode}
              onCancel={() => setCustomOpen(false)}
              onConfirm={(next, mode, start) => {
                setCustomOpen(false);
                setTarget(next);
                setSelectedMode(mode);
                if (start) run(mode, next);
              }}
            />
          )}
        </div>
      </div>
    </header>
  );
};
