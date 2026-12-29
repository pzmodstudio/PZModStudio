import './settingsLayout.css';
import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { DiagnosticsCard } from './DiagnosticsCard';
import { KeptVersionsCard } from './KeptVersionsCard';
import { StudioHomeCard } from './StudioHomeCard';
import { NoticeStripCard } from './NoticeStripCard';
import { McpCatalog } from './McpCatalog';
import { AppearanceCard } from './AppearanceCard';
import { InterfaceSoundsCard } from './InterfaceSoundsCard';
import { MediaCard } from './MediaCard';
import { Settings, FolderOpen, CheckCircle, AlertTriangle, RefreshCw, HardDrive, Wrench, Bell, Bot, Copy, Check, Terminal, Radio, Code2, Layers, Info, Lightbulb, ExternalLink, Loader2, Languages, Palette } from 'lucide-react';
import { AppUpdateStatus, PolyfillSection, ShimPatch } from '../../types';
import { TauriService, explainError } from '../../services/tauri';
import { clearRemoteCache } from '../../services/cache';
import { formatBytes } from '../../utils/bytes';
import { useTranslation } from 'react-i18next';
import { useChangeRevision } from '../../services/changes';
import { AVAILABLE_LANGUAGES, currentLanguageCode, setLanguage } from '../../i18n';
import { tHtml } from '../../i18n/html';
import { useModeText } from '../../hooks/useModeText';
import { UpdateNowButton } from '../layout/UpdateNotice';
import { useDeveloper } from '../../hooks/useDeveloper';
import { useUiMode } from '../../hooks/useUiMode';
import { isWindows } from '../../utils/platform';
import { PageHeader } from '../../theme/ui';
import { StartChoicePanel } from './StartChoicePanel';
import { MenuStylePanel } from './MenuStylePanel';
import { ShortcutsCard } from './ShortcutsCard';
import { TaskbarPanel } from './TaskbarPanel';
import { WorkLayoutPanel } from './WorkLayoutPanel';
import { useHelpReveal } from '../common/helpPlaces';
import { ask } from '../common/ask';
import { withPickedFolder } from '../../services/startPaths';
import { ZomboidFolderChoices } from '../common/ZomboidFolderChoices';

export interface StudioPathsUI {
  pz_install_dir: string;
  workshop_dir: string;
  user_zomboid_dir: string;
  mod_list_ini_path: string;
  is_valid: boolean;
}

interface SettingsModuleProps {
  paths: StudioPathsUI;
  /** What the Build 42 shim covers; shown as a list, not as switches. */
  onSavePaths: (updatedPaths: StudioPathsUI) => void;
  onAutoDetect: () => void;
  folderChoices?: string[];
}

/** The setup guide of each MCP client: its key under settings.mcp.guides, how many steps, and the tip's colour. */
const MCP_GUIDES: Record<string, { key: string; steps: number; tip?: 'cyan' | 'emerald' }> = {
  CLAUDE: { key: 'claude', steps: 4, tip: 'cyan' },
  CURSOR: { key: 'cursor', steps: 4, tip: 'cyan' },
  VSCODE_LOCAL: { key: 'vscode', steps: 4, tip: 'emerald' },
  ANTIGRAVITY: { key: 'antigravity', steps: 3, tip: 'cyan' },
  OPENAI_CODEX: { key: 'openai', steps: 3 },
};

const QUIET_BUTTON = 'pz-btn px-2.5 py-1 text-[11px] text-slate-300 hover:text-red-300 border border-slate-800 hover:border-red-900 cursor-pointer transition';
const QUIET_ROW = 'pz-quiet flex flex-wrap items-center gap-2 text-[11px] text-slate-400';

/** The tabs of the Settings screen. */
type SettingsTab = 'PATHS' | 'ALERTS' | 'APP' | 'LOOK' | 'ADVANCED' | 'POLYFILLS' | 'MCP';

export const SettingsModule: React.FC<SettingsModuleProps> = ({
  paths,
  onSavePaths,
  onAutoDetect,
  folderChoices = [],
}) => {
  /** What the shim covers, as the shim heads its own parts. */
  const [shimSections, setShimSections] = useState<PolyfillSection[]>([]);
  const shimLines = shimSections.reduce((n, s) => n + s.lines, 0);
  /** The per-mod patches of part 7, each with its switch. */
  const [shimPatches, setShimPatches] = useState<ShimPatch[]>([]);
  const [patchNote, setPatchNote] = useState<string | null>(null);
  const changeRev = useChangeRevision();
  useEffect(() => {
    if (!paths.user_zomboid_dir) return;
    void (async () => setShimPatches(await TauriService.shimPatches(paths.user_zomboid_dir)))();
  }, [paths.user_zomboid_dir, changeRev]);
  const togglePatch = async (patch: ShimPatch) => {
    try {
      const written = await TauriService.setShimPatch(paths.user_zomboid_dir, patch.name, !patch.enabled);
      setShimPatches((list) => list.map((p) => (p.name === patch.name ? { ...p, enabled: !patch.enabled } : p)));
      setPatchNote(t('settings.patchWritten', { label: patch.label, state: patch.enabled ? t('settings.stateOff') : t('settings.stateOn'), count: written }));
      setTimeout(() => setPatchNote(null), 6000);
    } catch {
      // Already shown by TauriService.
    }
  };

  useEffect(() => {
    void (async () => setShimSections(await TauriService.polyfillSections()))();
  }, []);
  const [activeSubTab, setActiveSubTab] = useState<SettingsTab>('PATHS');
  useHelpReveal('SETTINGS', (sub) => setActiveSubTab(sub as SettingsTab));
  /** Simple or Complete. Simple keeps the tabs a player needs: folders, notices, the app. */
  const [uiMode, setUiMode] = useUiMode();
  const simple = uiMode === 'simple';
  useEffect(() => {
    if (simple && (activeSubTab === 'ADVANCED' || activeSubTab === 'POLYFILLS' || activeSubTab === 'MCP')) setActiveSubTab('PATHS');
  }, [simple, activeSubTab]);
  /**
   * The MCP server, the Claude Agent and the in-game bridge are for people building things on
   * top of the Studio: they show with Dev on, the sub-switch of Complete in the column (or the
   * bar's "⋯" menu). Settings only follows it.
   */
  const showAdvanced = useDeveloper();
  useEffect(() => {
    if (!showAdvanced && activeSubTab === 'MCP') setActiveSubTab('ADVANCED');
  }, [showAdvanced, activeSubTab]);

  // ZombieBuddy's list of Java mods over the game's menu: what its option says now, and the choice.
  const [zbShow, setZbShow] = useState<boolean>(() => localStorage.getItem('pz_zb_watermark_show') === 'true');
  const [zbState, setZbState] = useState<{ known: boolean; players_own: boolean; changed: boolean } | null>(null);
  useEffect(() => {
    void TauriService.zbWatermark(paths, zbShow, false).then(setZbState).catch(() => setZbState(null));
  }, [paths, zbShow]);
  const toggleZbShow = async (on: boolean) => {
    setZbShow(on);
    localStorage.setItem('pz_zb_watermark_show', String(on));
    setZbState(await TauriService.zbWatermark(paths, on, true).catch(() => null));
  };
  const [selectedMcpClient, setSelectedMcpClient] = useState<'ANTIGRAVITY' | 'CLAUDE' | 'CURSOR' | 'VSCODE_LOCAL' | 'OPENAI_CODEX'>('ANTIGRAVITY');
  const [copiedMcpConfig, setCopiedMcpConfig] = useState<boolean>(false);
  const [formData, setFormData] = useState<StudioPathsUI>(paths);

  React.useEffect(() => {
    setFormData(paths);
  }, [paths]);

  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);
  const [noticeSilenced, setNoticeSilenced] = useState<boolean>(
    localStorage.getItem('pz_hide_autosort_notice') === 'true'
  );
  const [noMergeWarningSilenced, setNoMergeWarningSilenced] = useState<boolean>(
    localStorage.getItem('pz_skip_no_merge_warning') === 'true'
  );
  const [definitionWarningSilenced, setDefinitionWarningSilenced] = useState<boolean>(
    localStorage.getItem('pz_skip_definition_warning') === 'true'
  );
  const { t } = useTranslation();
  const { tm, context } = useModeText();
  /** Whether the launch button starts on the mode used last time (on) or always on Debug (off). */
  const [rememberLaunchMode, setRememberLaunchMode] = useState<boolean>(
    localStorage.getItem('pz_remember_launch_mode') !== 'false'
  );
  const toggleRememberLaunchMode = (on: boolean) => {
    setRememberLaunchMode(on);
    localStorage.setItem('pz_remember_launch_mode', String(on));
  };
  // The check for a newer PZ Mod Studio: its switch and "Check now".
  const [appUpdate, setAppUpdate] = useState<AppUpdateStatus | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  useEffect(() => {
    void TauriService.appUpdateStatus(paths.user_zomboid_dir).then(setAppUpdate);
  }, [paths.user_zomboid_dir, changeRev]);
  const toggleAppUpdate = async (on: boolean) => {
    try {
      setAppUpdate(await TauriService.setAppUpdateCheck(paths.user_zomboid_dir, on));
    } catch {
      // Already shown by TauriService.
    }
  };
  const checkUpdateNow = async () => {
    setCheckingUpdate(true);
    setAppUpdate(await TauriService.appUpdateStatus(paths.user_zomboid_dir, true));
    setCheckingUpdate(false);
  };
  /** A DeepL API key, kept in Windows Credential Manager; translations use it before the free services. */
  const [deeplSaved, setDeeplSaved] = useState(false);
  const [deeplInput, setDeeplInput] = useState('');
  const [deeplBusy, setDeeplBusy] = useState(false);
  const [deeplError, setDeeplError] = useState<string | null>(null);
  useEffect(() => {
    void TauriService.deeplKeyStatus().then(setDeeplSaved);
  }, []);
  const saveDeeplKey = async () => {
    setDeeplBusy(true);
    setDeeplError(null);
    try {
      await TauriService.setDeeplKey(deeplInput);
      setDeeplSaved(true);
      setDeeplInput('');
    } catch (err) {
      setDeeplError(String(err));
    } finally {
      setDeeplBusy(false);
    }
  };
  /** The translations kept on disk, and a way to start over. */
  const [translationCache, setTranslationCache] = useState<{ count: number; bytes: number }>({ count: 0, bytes: 0 });
  useEffect(() => {
    void TauriService.translationCacheInfo().then(setTranslationCache);
  }, []);
  const clearTranslationCache = async () => {
    if (!(await ask({ body: t('settings.translate.clearConfirm', { count: translationCache.count }), danger: true }))) return;
    try {
      await TauriService.clearTranslationCache();
      setTranslationCache({ count: 0, bytes: 0 });
    } catch (err) {
      setDeeplError(String(err));
    }
  };
  const [cacheBytes, setCacheBytes] = useState(0);
  const [cacheNote, setCacheNote] = useState('');
  const loadCache = () => void TauriService.cleanupInfo(paths).then((c) => setCacheBytes(c.cache_bytes)).catch(() => setCacheBytes(0));
  useEffect(loadCache, [paths]);
  const emptyCache = async () => {
    if (!(await ask({ body: t('settings.studioCache.clearConfirm', { size: formatBytes(cacheBytes) }), danger: true }))) return;
    try {
      const freed = await TauriService.cleanupClearCache(paths);
      clearRemoteCache();
      setCacheNote(t('settings.studioCache.done', { size: formatBytes(freed) }));
      setTranslationCache({ count: 0, bytes: 0 });
    } catch (err) {
      setCacheNote(explainError(err));
    } finally {
      loadCache();
    }
  };
  /** Every profile's photos (Mod Health), counted and cleared like the cache. */
  const [photos, setPhotos] = useState<[number, number]>([0, 0]);
  useEffect(() => {
    void TauriService.profileSnapshotInfo(paths).then(setPhotos);
  }, [paths]);
  const clearPhotos = async () => {
    if (!(await ask({ body: t('settings.photos.clearConfirm', { count: photos[0] }), danger: true }))) return;
    try {
      await TauriService.profileSnapshotClear(paths);
      setPhotos([0, 0]);
    } catch (err) {
      setDeeplError(String(err));
    }
  };
  const removeDeeplKey = async () => {
    if (!(await ask({ body: t('settings.translate.removeConfirm'), danger: true }))) return;
    try {
      await TauriService.deleteDeeplKey();
      setDeeplSaved(false);
    } catch (err) {
      setDeeplError(String(err));
    }
  };
  // Which Mods screen the game uses when another mod manager is on.
  const [screenChoice, setScreenChoice] = useState<string>('ask');
  const [backup, setBackup] = useState<[string, boolean]>(['auto', true]);
  const [savingBackup, setSavingBackup] = useState(false);
  const [syncSteam, setSyncSteam] = useState(false);
  const [webOnly, setWebOnly] = useState<boolean | null>(null);
  const changeSteamMode = async (enabled: boolean) => {
    setSyncBusy(true);
    try {
      setWebOnly(await invoke<boolean>('steam_web_only_cmd', { enabled }));
      window.dispatchEvent(new Event('pz-steam-mode'));
    } catch (err) {
      setBackupError(String(err));
    } finally {
      setSyncBusy(false);
    }
  };
  const [syncBusy, setSyncBusy] = useState(false);
  const changeSync = async (enabled: boolean) => {
    setSyncBusy(true);
    try {
      setSyncSteam(await invoke<boolean>('background_subscriptions_cmd', { enabled }));
    } catch (err) {
      setBackupError(String(err));
    } finally {
      setSyncBusy(false);
    }
  };
  const [backupError, setBackupError] = useState('');
  const saveBackup = async (choice: [string, boolean]) => {
    setSavingBackup(true);
    setBackupError('');
    try {
      setBackup(await invoke<[string, boolean]>('backup_preferences_cmd', { paths, choice }));
    } catch (e) {
      setBackupError(String(e));
    } finally {
      setSavingBackup(false);
    }
  };
  useEffect(() => {
    if (!paths.user_zomboid_dir) return;
    void invoke<[string, boolean]>('backup_preferences_cmd', { paths, choice: null }).then(setBackup).catch(e => setBackupError(String(e)));
    void invoke<boolean>('background_subscriptions_cmd', { enabled: null }).then(setSyncSteam).catch(e => setBackupError(String(e)));
    void invoke<boolean>('steam_web_only_cmd', { enabled: null }).then(setWebOnly).catch(e => setBackupError(String(e)));
    void TauriService.linkScreenChoice(paths).then(([c]) => setScreenChoice(c));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paths.user_zomboid_dir, changeRev]);

  // The window: opened as it was left, and what the close button does.
  const [rememberWindow, setRememberWindow] = useState(true);
  const [closeToTray, setCloseToTray] = useState(false);
  useEffect(() => {
    void TauriService.windowPrefs().then((p) => {
      if (!p) return;
      setRememberWindow(p.remember_window);
      setCloseToTray(p.close_to_tray);
    });
  }, []);
  const saveWindowPrefs = (remember_window: boolean, close_to_tray: boolean) => {
    setRememberWindow(remember_window);
    setCloseToTray(close_to_tray);
    void TauriService.setWindowPrefs({ remember_window, close_to_tray });
  };

  const handleRestoreNotice = () => {
    localStorage.removeItem('pz_hide_autosort_notice');
    setNoticeSilenced(false);
  };

  const handleRestoreNoMergeWarning = () => {
    localStorage.removeItem('pz_skip_no_merge_warning');
    setNoMergeWarningSilenced(false);
  };

  const handleSilenceNoMergeWarning = () => {
    localStorage.setItem('pz_skip_no_merge_warning', 'true');
    setNoMergeWarningSilenced(true);
  };

  const handleRestoreDefinitionWarning = () => {
    localStorage.removeItem('pz_skip_definition_warning');
    setDefinitionWarningSilenced(false);
  };

  const handleSilenceDefinitionWarning = () => {
    localStorage.setItem('pz_skip_definition_warning', 'true');
    setDefinitionWarningSilenced(true);
  };

  const handlePickFolder = async (field: keyof StudioPathsUI, currentVal: string) => {
    const selectedFolder = await TauriService.pickFolder(currentVal);
    if (selectedFolder) savePicked(withPickedFolder(formData, field, selectedFolder));
  };

  const savePicked = (updated: StudioPathsUI) => {
    setFormData(updated);
    onSavePaths(updated);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  /** The mod list is a file, so offer a file picker rather than a folder one. */
  const handlePickModListFile = async () => {
    const chosen = await TauriService.pickOpenFile(t('settings.modListFilter'), 'txt');
    if (!chosen) return;
    const updated = { ...formData, mod_list_ini_path: chosen };
    setFormData(updated);
    onSavePaths(updated);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  /** The real path on this PC, so the snippet can be pasted as it is. */
  const [mcpBinaryPath, setMcpBinaryPath] = useState<string>('pz-mcp-server.exe');
  useEffect(() => {
    TauriService.mcpServerPath().then(setMcpBinaryPath).catch(() => undefined);
  }, []);

  const getMcpConfigSnippet = () => {
    const binaryPath = mcpBinaryPath;
    // The console server takes no arguments; the app itself (an AppImage, or no console server beside it) serves MCP with --mcp.
    const mcpArgs = /pz-mcp-server(\.exe)?$/i.test(binaryPath) ? [] : ['--mcp'];
    if (selectedMcpClient === 'CLAUDE') {
      return JSON.stringify(
        {
          mcpServers: {
            'pz-mod-studio': {
              command: binaryPath,
              args: mcpArgs,
            },
          },
        },
        null,
        2
      );
    } else if (selectedMcpClient === 'CURSOR') {
      return JSON.stringify(
        {
          mcpServers: {
            'pz-mod-studio': {
              command: binaryPath,
              args: mcpArgs,
            },
          },
        },
        null,
        2
      );
    } else if (selectedMcpClient === 'VSCODE_LOCAL') {
      return JSON.stringify(
        {
          mcpServers: {
            'pz-mod-studio': {
              command: binaryPath,
              args: mcpArgs,
              disabled: false,
              autoApprove: [],
            },
          },
        },
        null,
        2
      );
    } else if (selectedMcpClient === 'OPENAI_CODEX') {
      return JSON.stringify(
        {
          mcpServers: {
            'pz-mod-studio': {
              command: binaryPath,
              args: mcpArgs,
              description: 'Project Zomboid Mod Studio MCP Server (Build 41/42)',
            },
          },
        },
        null,
        2
      );
    } else {
      // ANTIGRAVITY / GEMINI CLI
      return JSON.stringify(
        {
          mcpServers: {
            'pz-mod-studio': {
              command: binaryPath,
              args: mcpArgs,
              env: {},
            },
          },
        },
        null,
        2
      );
    }
  };

  const handleCopyMcpConfig = () => {
    navigator.clipboard.writeText(getMcpConfigSnippet());
    setCopiedMcpConfig(true);
    setTimeout(() => setCopiedMcpConfig(false), 2500);
  };

  return (
    <div className="pz-renew settings-layout min-w-0 flex-1 flex flex-col bg-slate-950 text-slate-100 overflow-y-auto p-6 font-sans">
      <div data-room="settings" data-tab={activeSubTab.toLowerCase()} className="max-w-[100rem] w-full mx-auto space-y-4">
        {/* Header like the other screens, then the tabs side by side */}
        <PageHeader
          icon={<Settings className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />}
          title={t('settings.title')}
          blurb={simple ? t('simple.settings.headerBlurb') : t('settings.blurb')}
        />
        {/* Simple or Complete: how much of the Studio is shown. Nothing is removed in Simple. */}
        <div data-help="settings.mode" data-room="settings-mode" className="pz-panel pz-surface-glass p-4 pz-grid items-center">
          <div className="pz-narrow">
            <div className="text-xs font-bold text-slate-200">{t('simple.settings.title')}</div>
            <p className="pz-quiet text-[11px] text-slate-400 max-w-3xl">{t('simple.settings.blurb')}</p>
          </div>
          <div role="radiogroup" aria-label={t('simple.settings.title')} className="pz-wide settings-choices">
            {(['simple', 'advanced'] as const).map((mode) => (
              <button data-tone="good"
                key={mode}
                type="button"
                role="radio"
                aria-checked={uiMode === mode}
                onClick={() => setUiMode(mode)}
                data-help={mode === 'simple' ? 'settings.mode.simple' : 'settings.mode.advanced'}
                className={`pz-btn p-3.5 rounded-xl border text-left transition cursor-pointer ${
                  uiMode === mode
                    ? 'bg-emerald-950/40 border-emerald-500 text-slate-100 ring-1 ring-emerald-500/50'
                    : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                }`}
              >
                <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  {uiMode === mode && <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />}
                  {t(`simple.mode.${mode}`)}
                </div>
                <p className="pz-quiet text-[11px] text-slate-400 mt-1 leading-relaxed">{t(`simple.settings.${mode}`)}</p>
              </button>
            ))}
          </div>
        </div>

        <div role="tablist" className="pz-tabs flex flex-wrap items-end gap-1">
          {(
            [
              ['PATHS', HardDrive, 'settings.tabPaths'],
              ['ALERTS', Bell, 'settings.tabAlerts'],
              ['APP', Layers, 'settings.tabApp'],
              ['LOOK', Palette, 'settings.tabLook'],
              ...(simple ? [] : ([['ADVANCED', Code2, 'settings.tabAdvanced'], ['POLYFILLS', Wrench, 'settings.tabShim']] as const)),
              ...(showAdvanced && !simple ? [['MCP', Bot, 'settings.tabMcp'] as const] : []),
            ] as const
          ).map(([id, Icon, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeSubTab === id}
              onClick={() => setActiveSubTab(id)}
              data-help={
                {
                  PATHS: 'settings.tab.paths',
                  ALERTS: 'settings.tab.alerts',
                  APP: 'settings.tab.app',
                  LOOK: 'settings.tab.look',
                  ADVANCED: 'settings.tab.advanced',
                  POLYFILLS: 'settings.tab.shim',
                  MCP: 'settings.tab.mcp',
                }[id]
              }
              className={`pz-seg pz-seg-s flex items-center gap-2 px-3 py-2 text-xs font-bold border border-b-0 -mb-px cursor-pointer transition ${
                activeSubTab === id ? 'bg-sky-900/40 border-sky-600 text-sky-100' : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:text-slate-200 hover:border-slate-600'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              {t(label)}
            </button>
          ))}
        </div>

        {savedSuccess && (
          <div className="pz-card p-3 bg-emerald-950/80 border border-emerald-500/40 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-400" />
            {t('settings.saved')}
          </div>
        )}

        {/* SUB-TAB 1: Directory Paths */}
        {activeSubTab === 'PATHS' && (
          <div className="pz-grid settings-paths">
            <div className="pz-full pz-actions flex flex-wrap gap-2 items-center justify-between">
              <span className="pz-label text-xs font-bold text-slate-400 uppercase tracking-wider">
                {t('settings.folders')}
              </span>

              <div className="flex items-center gap-2">
                <button data-tone="neutral"
                  onClick={onAutoDetect}
                  data-help="settings.paths.autodetect"
                  className="pz-btn pz-pill-s flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
                  {t('settings.autoDetect')}
                </button>
              </div>
            </div>

            {folderChoices.length > 0 && (
              <div role="alert" className="pz-full pz-card flex flex-wrap items-center gap-3 px-4 py-2 text-xs">
                <div className="flex flex-col gap-0.5 min-w-0">
                  <span className="pz-section-title font-semibold">{t('zomboidFolder.severalTitle')}</span>
                  <span className="pz-quiet">{t('zomboidFolder.severalBody')}</span>
                </div>
                <span className="ml-auto" />
                <ZomboidFolderChoices candidates={folderChoices} onUse={(dir) => savePicked(withPickedFolder(formData, 'user_zomboid_dir', dir))} />
              </div>
            )}

            {/* Card 1: PZ Installation Path */}
            <div data-help="settings.paths.game" className="pz-half pz-panel pz-surface-glass p-4 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-200">
                  {tm('settings.gameDir')}
                </label>
                {/* The backend is what knows whether the folder is really a game install. */}
                {!formData.pz_install_dir ? (
                  <span className="text-[10px] text-amber-400 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" aria-hidden="true" /> {t('settings.notSet')}
                  </span>
                ) : paths.is_valid ? (
                  <span className="text-[10px] text-emerald-400 flex items-center gap-1">
                    <CheckCircle className="w-3 h-3" aria-hidden="true" /> {t('settings.foundGame')}
                  </span>
                ) : (
                  <span className="text-[10px] text-amber-400 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" aria-hidden="true" /> {t('settings.notFoundHere')}
                  </span>
                )}
              </div>
              <p className="pz-quiet text-[11px] text-slate-400" dangerouslySetInnerHTML={{ __html: tHtml('settings.gameDirBlurb', { context }) }} />
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  title={formData.pz_install_dir}
                  value={formData.pz_install_dir}
                  className="pz-input pz-field min-w-0 flex-1 px-3 py-2 text-xs font-mono text-slate-300 cursor-not-allowed"
                />
                <button data-tone="go"
                  onClick={() => handlePickFolder('pz_install_dir', formData.pz_install_dir)}
                  className="pz-btn pz-pill-s flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4 text-emerald-400" />
                  {t('settings.browse')}
                </button>
              </div>
            </div>

            {/* Card 2: Steam Workshop / External Mods Path */}
            <div data-help="settings.paths.workshop" className="pz-half pz-panel pz-surface-glass p-4 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-200">
                  {tm('settings.workshopDir')}
                </label>
                {formData.workshop_dir ? (
                  <span className="text-[10px] text-slate-400 font-mono">{tm('settings.steamAppId')}</span>
                ) : (
                  <span className="text-[10px] text-cyan-300 font-mono bg-cyan-950/60 px-2 py-0.5 rounded border border-cyan-800/50">
                    {t('settings.optionalNoSteam')}
                  </span>
                )}
              </div>
              <p className="pz-quiet text-[11px] text-slate-400" dangerouslySetInnerHTML={{ __html: tHtml('settings.workshopDirBlurb', { context }) }} />
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  title={formData.workshop_dir}
                  value={formData.workshop_dir}
                  placeholder={t('settings.workshopPlaceholder')}
                  className="pz-input pz-field min-w-0 flex-1 px-3 py-2 text-xs font-mono text-slate-300 cursor-not-allowed"
                />
                <button data-tone="go"
                  onClick={() => handlePickFolder('workshop_dir', formData.workshop_dir)}
                  className="pz-btn pz-pill-s flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4 text-emerald-400" />
                  {t('settings.browse')}
                </button>
              </div>
            </div>

            {/* Card 3: User Zomboid Directory */}
            <div data-help="settings.paths.user" className="pz-half pz-panel pz-surface-glass p-4 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-200">
                  {tm('settings.userDir')}
                </label>
                {formData.user_zomboid_dir ? (
                  <span className="text-[10px] text-emerald-400 flex items-center gap-1">
                    <CheckCircle className="w-3 h-3" /> {tm('settings.universal')}
                  </span>
                ) : (
                  <span className="text-[10px] text-amber-400 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" /> {t('settings.required')}
                  </span>
                )}
              </div>
              <p className="pz-quiet text-[11px] text-slate-400" dangerouslySetInnerHTML={{ __html: tHtml('settings.userDirBlurb', { context }) }} />
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  title={formData.user_zomboid_dir}
                  value={formData.user_zomboid_dir}
                  className="pz-input pz-field min-w-0 flex-1 px-3 py-2 text-xs font-mono text-slate-300 cursor-not-allowed"
                />
                <button data-tone="go"
                  onClick={() => handlePickFolder('user_zomboid_dir', formData.user_zomboid_dir)}
                  className="pz-btn pz-pill-s flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4 text-emerald-400" />
                  {t('settings.browse')}
                </button>
              </div>
            </div>

            {/* Card 4: ModListData.ini Path. Simple shows it only while it is missing: it is found by itself. */}
            {!(simple && formData.mod_list_ini_path) && (
            <div data-help="settings.paths.modlist" className="pz-half pz-panel pz-surface-glass p-4 space-y-2">
              <label className="text-xs font-bold text-slate-200">
                {tm('settings.modListFile')}
              </label>
              <p className="pz-quiet text-[11px] text-slate-400" dangerouslySetInnerHTML={{ __html: tHtml('settings.modListBlurb', { context }) }} />
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  title={formData.mod_list_ini_path}
                  value={formData.mod_list_ini_path}
                  className="pz-input pz-field min-w-0 flex-1 px-3 py-2 text-xs font-mono text-slate-300 cursor-not-allowed"
                />
                <button data-tone="go"
                  onClick={() => handlePickModListFile()}
                  className="pz-btn pz-pill-s flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4 text-emerald-400" />
                  {t('settings.browse')}
                </button>
              </div>
            </div>
            )}

          </div>
        )}

        {/* Alerts: which warnings the Studio shows */}
        {activeSubTab === 'ALERTS' && (
          <div className="space-y-4">
            {/* Card 5: Unified App Notification & Warning Preferences */}
            <div data-help="settings.alerts.notifications" className="pz-panel pz-surface-glass p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-emerald-400" />
                  {t('settings.notifications')}
                </label>
                <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded bg-slate-950 text-slate-400 border border-slate-800">
                  {t('settings.uiPrefs')}
                </span>
              </div>
              <p className="pz-quiet text-[11px] text-slate-400">
                {t('settings.chooseWarnings')}
              </p>

              <div className="pz-grid settings-alerts">
                {/* 1. Warning before launching with no merge package */}
                <div className="pz-third pz-card-flat p-3.5 bg-slate-950/60 border border-slate-800 rounded-xl flex flex-col justify-between gap-3">
                  <div className="space-y-1 max-w-xl">
                    <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                      <span>{t('settings.noMergeWarning')}</span>
                    </div>
                    <p className="pz-quiet text-[11px] text-slate-400 leading-relaxed">
                      {t('settings.noMergeWarningBlurb')}
                    </p>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    {noMergeWarningSilenced ? (
                      <button data-tone="go"
                        onClick={handleRestoreNoMergeWarning}
                        className="pz-btn pz-btn-primary pz-go-s px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer shadow"
                      >
                        {t('settings.restoreWarning')}
                      </button>
                    ) : (
                      <button data-tone="neutral"
                        onClick={handleSilenceNoMergeWarning}
                        className="pz-btn pz-pill-s px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700 transition cursor-pointer"
                      >
                        {t('settings.silenceWarning')}
                      </button>
                    )}
                  </div>
                </div>

                {/* 1b. Notice before launching with definitions two mods disagree on */}
                <div className="pz-third pz-card-flat p-3.5 bg-slate-950/60 border border-slate-800 rounded-xl flex flex-col justify-between gap-3">
                  <div className="space-y-1 max-w-xl">
                    <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                      <Info className="w-3.5 h-3.5 text-sky-400" />
                      <span>{t('settings.definitionWarning')}</span>
                    </div>
                    <p className="pz-quiet text-[11px] text-slate-400 leading-relaxed">
                      {t('settings.definitionWarningBlurb')}
                    </p>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    {definitionWarningSilenced ? (
                      <button data-tone="go"
                        onClick={handleRestoreDefinitionWarning}
                        className="pz-btn pz-btn-primary pz-go-s px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer shadow"
                      >
                        {t('settings.restoreWarning')}
                      </button>
                    ) : (
                      <button data-tone="neutral"
                        onClick={handleSilenceDefinitionWarning}
                        className="pz-btn pz-pill-s px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700 transition cursor-pointer"
                      >
                        {t('settings.silenceWarning')}
                      </button>
                    )}
                  </div>
                </div>

                {/* 2. The auto-sort explanation */}
                <div className="pz-third pz-card-flat p-3.5 bg-slate-950/60 border border-slate-800 rounded-xl flex flex-col justify-between gap-3">
                  <div className="space-y-1 max-w-xl">
                    <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                      <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
                      <span>{t('settings.sortNotice')}</span>
                    </div>
                    <p className="pz-quiet text-[11px] text-slate-400 leading-relaxed">
                      {t('settings.sortNoticeBlurb')}
                    </p>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    {noticeSilenced ? (
                      <button data-tone="go"
                        onClick={handleRestoreNotice}
                        className="pz-btn pz-btn-primary pz-go-s px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer shadow"
                      >
                        {t('settings.restoreNotification')}
                      </button>
                    ) : (
                      <button data-tone="neutral"
                        onClick={() => {
                          localStorage.setItem('pz_hide_autosort_notice', 'true');
                          setNoticeSilenced(true);
                        }}
                        className="pz-btn pz-pill-s px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium border border-slate-700 transition cursor-pointer"
                      >
                        {t('settings.silenceNotification')}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

          </div>
        )}

        {/* The app itself: how it starts, its window, language, updates */}
        {activeSubTab === 'APP' && (
          <div className="space-y-4">
            {/* Card 6: Startup Screen Behavior */}
            <div data-help="settings.app.start" className="pz-panel pz-surface-glass p-4 space-y-3">
              <StartChoicePanel userZomboidDir={paths.user_zomboid_dir} />

              <div className="flex items-start justify-between gap-4 pt-2 border-t border-slate-800">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-slate-200">{t('settings.rememberWindow')}</div>
                  <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('settings.rememberWindowBlurb')}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={rememberWindow}
                  aria-label={t('settings.rememberWindow')}
                  onClick={() => saveWindowPrefs(!rememberWindow, closeToTray)}
                  className={`pz-toggle w-10 h-5 shrink-0 p-0.5 flex items-center transition cursor-pointer ${rememberWindow ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'}`}
                >
                  <span className="w-4 h-4 rounded-full bg-white shadow-md" />
                </button>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="text-xs font-bold text-slate-200">{t('settings.closeButton')}</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {([false, true] as const).map((tray) => (
                    <label key={String(tray)} className={`pz-card-flat p-3 rounded-xl border cursor-pointer flex items-start gap-3 ${closeToTray === tray ? 'bg-emerald-950/40 border-emerald-500 ring-1 ring-emerald-500/50' : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'}`}>
                      <input type="radio" name="closeButton" checked={closeToTray === tray} onChange={() => saveWindowPrefs(rememberWindow, tray)} className="mt-1 accent-emerald-500 cursor-pointer" />
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-slate-200">{tray ? t('settings.closeToTray') : t('settings.closeQuits')}</div>
                        <p className="pz-quiet text-[11px] text-slate-400 leading-relaxed">{tray ? t('settings.closeToTrayBlurb') : t('settings.closeQuitsBlurb')}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeSubTab === 'APP' && <MenuStylePanel />}

        {/* SUB-TAB 2: what the Build 42 compatibility shim covers */}
        {activeSubTab === 'APP' && (
          <div className="pz-grid settings-app-options">
            <div data-help="settings.app.language" className="pz-half pz-panel pz-surface-glass p-4 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-200">{t('settings.language.title')}</div>
                <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('settings.language.blurb')}</p>
                <p className="pz-quiet text-[11px] text-slate-500 max-w-2xl">{t('settings.language.contribute')}</p>
              </div>
              <select
                value={currentLanguageCode()}
                onChange={(e) => setLanguage(e.target.value)}
                aria-label={t('settings.language.title')}
                className="pz-input pz-field shrink-0 px-2.5 py-1.5 text-xs text-slate-200 cursor-pointer"
              >
                {AVAILABLE_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
              </select>
            </div>

            <div data-help="settings.app.remember" className="pz-half pz-panel pz-surface-glass p-4 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-200">{t('settings.rememberMode')}</div>
                <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">
                  {t('settings.rememberModeBlurb')}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={rememberLaunchMode}
                aria-label={t('settings.rememberMode')}
                onClick={() => toggleRememberLaunchMode(!rememberLaunchMode)}
                className={`pz-toggle w-10 h-5 shrink-0 p-0.5 flex items-center transition cursor-pointer ${
                  rememberLaunchMode ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white shadow-md" />
              </button>
            </div>

            <div className="pz-half pz-panel pz-surface-glass p-4 space-y-3 text-xs text-ink-2">
              <label className="flex items-center justify-between gap-4">
                {t('settings.modBackups')}
                <select className="pz-input pz-field px-2 py-1" disabled={savingBackup} value={backup[0]} onChange={e => void saveBackup([e.target.value, backup[1]])}>
                  <option value="auto">{t('settings.autoBackup')}</option>
                  <option value="ask">{t('settings.modsScreenAsk')}</option>
                  <option value="off">{t('settings.offBackup')}</option>
                </select>
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={backup[1]} disabled={savingBackup} onChange={e => void saveBackup([backup[0], e.target.checked])} />
                {t('settings.exitBackup')}
              </label>
              {backupError && <p role="alert" className="text-warn-300">{backupError}</p>}
            </div>
            <div className="pz-half pz-panel pz-surface-glass p-4 space-y-3 text-xs text-ink-2">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={webOnly === true} disabled={syncBusy || webOnly === null} onChange={e => void changeSteamMode(e.target.checked)} />
                {t('rights.webOnly')}
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={!webOnly && syncSteam} disabled={syncBusy || !!webOnly} onChange={e => void changeSync(e.target.checked)} />
                {t('rights.sync')}
              </label>
              <details>
                <summary className="cursor-pointer font-semibold">{t('rights.privacy')}</summary>
                <p className="mt-2 leading-relaxed">{t('rights.data')}</p>
              </details>
            </div>
            <div data-help="settings.app.modsScreen" className="pz-half pz-panel pz-surface-glass p-4 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-200">{t('settings.modsScreen')}</div>
                <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('settings.modsScreenBlurb')}</p>
              </div>
              <select
                value={screenChoice}
                onChange={(e) => {
                  const v = e.target.value as 'ask' | 'studio' | 'other';
                  setScreenChoice(v);
                  void TauriService.setLinkScreenChoice(paths, v);
                }}
                aria-label={t('settings.modsScreen')}
                className="pz-input pz-field shrink-0 px-2.5 py-1.5 text-xs text-slate-200 cursor-pointer"
              >
                <option value="ask">{t('settings.modsScreenAsk')}</option>
                <option value="studio">{t('settings.modsScreenStudio')}</option>
                <option value="other">{t('settings.modsScreenOther')}</option>
              </select>
            </div>

            <div data-help="settings.app.updates" className="pz-half pz-panel pz-surface-glass p-4 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-200">{t('settings.updateCheck')}</div>
                <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('settings.updateCheckBlurb')}</p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button type="button" disabled={checkingUpdate} onClick={() => void checkUpdateNow()}
                    className="flex items-center gap-1 px-2 py-1 rounded border border-slate-700 text-[11px] text-slate-300 hover:bg-slate-800 cursor-pointer disabled:opacity-60">
                    {checkingUpdate
                      ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                      : <RefreshCw className="w-3 h-3" aria-hidden="true" />}
                    {checkingUpdate ? t('settings.updateChecking') : t('settings.updateCheckNow')}
                  </button>
                  {appUpdate && !checkingUpdate && (
                    appUpdate.error && !appUpdate.latest ? (
                      <span className="text-[11px] text-amber-400">{t('settings.updateFailed', { error: appUpdate.error })}</span>
                    ) : appUpdate.newer && appUpdate.latest ? (
                      <>
                        <span className="text-[11px] text-emerald-300">{t('settings.updateAvailable', { latest: appUpdate.latest, current: appUpdate.current })}</span>
                        {isWindows && <UpdateNowButton version={appUpdate.latest} compact />}
                        <button type="button" onClick={() => appUpdate.url && TauriService.openExternalUrl(appUpdate.url)}
                          className="flex items-center gap-1 px-2 py-1 rounded border border-emerald-700 hover:bg-emerald-900/50 text-[11px] text-emerald-200 font-semibold cursor-pointer">
                          <ExternalLink className="w-3 h-3" aria-hidden="true" /> {t('settings.updateDownload')}
                        </button>
                      </>
                    ) : appUpdate.latest ? (
                      <span className="pz-quiet text-[11px] text-slate-400">{t('settings.updateUpToDate', { current: appUpdate.current })}</span>
                    ) : null
                  )}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={appUpdate?.enabled ?? true}
                aria-label={t('settings.updateCheck')}
                onClick={() => void toggleAppUpdate(!(appUpdate?.enabled ?? true))}
                className={`pz-toggle w-10 h-5 shrink-0 p-0.5 flex items-center transition cursor-pointer ${
                  appUpdate?.enabled ?? true ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white shadow-md" />
              </button>
            </div>
          </div>
        )}

        {activeSubTab === 'LOOK' && <AppearanceCard paths={paths} />}

        {activeSubTab === 'LOOK' && <InterfaceSoundsCard />}

        {activeSubTab === 'LOOK' && <MediaCard paths={paths} />}

        {activeSubTab === 'LOOK' && <WorkLayoutPanel />}

        {activeSubTab === 'LOOK' && <TaskbarPanel />}

        {activeSubTab === 'APP' && (
          <div className="pz-grid">
            <div className="pz-half"><NoticeStripCard /></div>
            <div className="pz-half"><StudioHomeCard paths={paths} /></div>
          </div>
        )}

        {activeSubTab === 'APP' && <KeptVersionsCard paths={paths} />}

        {activeSubTab === 'APP' && <ShortcutsCard />}

        {activeSubTab === 'ADVANCED' && <DiagnosticsCard paths={paths} />}

        {activeSubTab === 'APP' && (
          <div data-help="settings.app.translate" className="pz-panel pz-surface-glass p-4 space-y-3">
            <div className="space-y-1">
              <div className="text-xs font-bold text-slate-200 flex items-center gap-2">
                <Languages className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" /> {t('settings.translate.title')}
              </div>
              <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('settings.translate.blurb')}</p>
            </div>
            {deeplSaved ? (
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="flex items-center gap-1.5 text-emerald-300">
                  <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" /> {t('settings.translate.saved')}
                </span>
                <button data-tone="danger" type="button" onClick={() => void removeDeeplKey()}
                  className={QUIET_BUTTON}>
                  {t('settings.remove')}
                </button>
              </div>
            ) : (
              <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void saveDeeplKey(); }}>
                <button data-tone="go" type="button" onClick={() => TauriService.openExternalUrl('https://www.deepl.com/pro-api')}
                  className="pz-btn pz-pill-s flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer">
                  <ExternalLink className="w-3 h-3" aria-hidden="true" /> {t('settings.translate.get')}
                </button>
                <input type="password" autoComplete="off" spellCheck={false} value={deeplInput} onChange={(e) => setDeeplInput(e.target.value)}
                  placeholder={t('settings.translate.paste')} aria-label={t('settings.translate.label')}
                  className="pz-input pz-field flex-1 min-w-[220px] px-2.5 py-1.5 focus:border-sky-700 text-[11px] text-slate-100 outline-none placeholder:text-slate-600" />
                <button data-tone="go" type="submit" disabled={deeplBusy || !deeplInput.trim()}
                  className="pz-btn pz-btn-primary pz-go-s flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold bg-sky-700 hover:bg-sky-600 text-white cursor-pointer disabled:opacity-50">
                  {deeplBusy && <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />} {t('settings.checkAndSave')}
                </button>
              </form>
            )}
            <div className={QUIET_ROW}>
              <span>{t('settings.translate.cached', { count: translationCache.count, size: formatBytes(translationCache.bytes) })}</span>
              {translationCache.count > 0 && (
                <button data-tone="neutral" type="button" onClick={() => void clearTranslationCache()}
                  className={QUIET_BUTTON}>
                  {t('settings.translate.clear')}
                </button>
              )}
            </div>
            <div className={QUIET_ROW}>
              <span>{t('settings.studioCache.kept', { size: formatBytes(cacheBytes) })}</span>
              {cacheBytes > 0 && (
                <button data-tone="neutral" type="button" onClick={() => void emptyCache()}
                  className={QUIET_BUTTON}>
                  {t('settings.studioCache.clear')}
                </button>
              )}
              {cacheNote && <span>{cacheNote}</span>}
            </div>
            <div className={QUIET_ROW}>
              <span>{t('settings.photos.kept', { count: photos[0], size: formatBytes(photos[1]) })}</span>
              {photos[0] > 0 && (
                <button data-tone="neutral" type="button" onClick={() => void clearPhotos()}
                  className={QUIET_BUTTON}>
                  {t('settings.photos.clear')}
                </button>
              )}
            </div>
            {deeplError && <p className="text-[11px] text-red-300">{deeplError}</p>}
          </div>
        )}

        {activeSubTab === 'ADVANCED' && showAdvanced && zbState?.known && (
          <div className="pz-panel pz-surface-glass p-4 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-bold text-slate-200">{t('settings.zbList')}</div>
              <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">
                {t(zbState.players_own ? 'settings.zbListOwn' : 'settings.zbListBlurb')}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={zbShow}
              aria-label={t('settings.zbList')}
              disabled={zbState.players_own}
              onClick={() => void toggleZbShow(!zbShow)}
              className={`pz-toggle w-10 h-5 shrink-0 p-0.5 flex items-center transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                zbShow ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-white shadow-md" />
            </button>
          </div>
        )}

        {activeSubTab === 'POLYFILLS' && (
          <div className="space-y-4">
            <div className="pz-panel pz-surface-glass p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <Wrench className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h3 className="pz-section-title text-xs font-bold text-slate-100">{t('settings.shimTitle')}</h3>
                  <p className="pz-quiet text-[11px] text-slate-400 leading-relaxed max-w-3xl">
                    {t('settings.shimBlurb')}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800">
                <div className="flex items-baseline justify-between mb-2">
                  <div className="pz-label text-[10px] font-bold uppercase tracking-wider text-slate-500">{t('settings.whatItCovers')}</div>
                  <div className="text-[10px] text-slate-500 font-mono">
                    {t('settings.readFromShim')}{shimLines > 0 ? t('settings.linesOfLua', { count: shimLines }) : ''}
                  </div>
                </div>
                <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5">
                  {shimSections.map((section) => (
                    <li key={section.number} className="pz-body flex items-start gap-2 text-[11px] text-slate-300">
                      <Check className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        {section.title}
                        <span className="block text-[10px] text-slate-500 font-mono">
                          {t('settings.partLines', { number: section.number, lines: section.lines })}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
                {shimSections.length === 0 && (
                  <p className="pz-quiet text-[11px] text-slate-500">{t('settings.shimUnreadable')}</p>
                )}
              </div>

              {/* Part 7, one switch per mod: off means the shim leaves that mod alone. */}
              {shimPatches.length > 0 && (
                <div className="pt-3 border-t border-slate-800">
                  <div className="flex items-baseline justify-between mb-2">
                    <div className="pz-label text-[10px] font-bold uppercase tracking-wider text-slate-500">{t('settings.perModPatches')}</div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      {t('settings.perModNote')}
                    </div>
                  </div>
                  <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5">
                    {shimPatches.map((patch) => (
                      <li key={patch.name} className="pz-body flex items-center justify-between gap-3 text-[11px] text-slate-300">
                        <span>
                          {patch.label}
                          <span className="block text-[10px] text-slate-500 font-mono">{patch.name}</span>
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={patch.enabled}
                          onClick={() => void togglePatch(patch)}
                          className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-mono font-bold border cursor-pointer transition ${
                            patch.enabled
                              ? 'bg-emerald-950/80 text-emerald-300 border-emerald-700/70 hover:bg-emerald-900/80'
                              : 'bg-slate-900 text-slate-400 border-slate-700 hover:bg-slate-800'
                          }`}
                          title={patch.enabled ? t('settings.patchOnTitle') : t('settings.patchOffTitle')}
                        >
                          {patch.enabled ? t('settings.on') : t('settings.off')}
                        </button>
                      </li>
                    ))}
                  </ul>
                  {patchNote && <p className="text-[11px] text-emerald-300 mt-2">{patchNote}</p>}
                  <p className="pz-quiet text-[10px] text-slate-500 mt-2 leading-relaxed" dangerouslySetInnerHTML={{ __html: tHtml('settings.switchNote') }} />
                </div>
              )}
            </div>
          </div>
        )}

        {/* SUB-TAB 3: Model Context Protocol (MCP) Agent Server */}
        {activeSubTab === 'MCP' && (
          <div className="space-y-6">
            {/* Header Banner */}
            <div className="pz-card bg-gradient-to-r from-slate-900 via-slate-900/90 to-cyan-950/40 border border-cyan-500/30 rounded-xl p-5 shadow-lg">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-cyan-950 text-cyan-400 border border-cyan-800">
                      <Bot className="w-5 h-5" />
                    </span>
                    <h3 className="pz-section-title text-base font-bold text-slate-100 flex items-center gap-2">
                      {t('settings.mcp.title')}
                      <span className="pz-chip text-[10px] font-mono font-semibold px-2 py-0.5 bg-emerald-950 text-emerald-300 border border-emerald-800 flex items-center gap-1">
                        <Radio className="w-2.5 h-2.5 text-emerald-400 animate-pulse" />
                        {t('settings.mcp.ready')}
                      </span>
                    </h3>
                  </div>
                  <p className="pz-body text-xs text-slate-300 max-w-3xl leading-relaxed">
                    {t('settings.mcp.blurb')}
                  </p>
                </div>
              </div>
            </div>

            {/* Quick Setup / Client Configuration */}
            <div className="pz-panel pz-surface-glass p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h4 className="pz-label text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                    <Terminal className="w-4 h-4 text-cyan-400" />
                    {t('settings.mcp.generator')}
                  </h4>
                  <p className="pz-quiet text-[11px] text-slate-400 mt-0.5">
                    {t('settings.mcp.generatorBlurb')}
                  </p>
                </div>

                {/* Client Selector Pills */}
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-1 flex flex-wrap gap-1 text-[11px]">
                  <button
                    onClick={() => setSelectedMcpClient('ANTIGRAVITY')}
                    className={`px-2.5 py-1 rounded font-medium transition cursor-pointer ${
                      selectedMcpClient === 'ANTIGRAVITY'
                        ? 'bg-cyan-950 text-cyan-300 font-bold border border-cyan-800'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Antigravity / Gemini
                  </button>
                  <button
                    onClick={() => setSelectedMcpClient('CLAUDE')}
                    className={`px-2.5 py-1 rounded font-medium transition cursor-pointer ${
                      selectedMcpClient === 'CLAUDE'
                        ? 'bg-cyan-950 text-cyan-300 font-bold border border-cyan-800'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Claude Desktop
                  </button>
                  <button
                    onClick={() => setSelectedMcpClient('CURSOR')}
                    className={`px-2.5 py-1 rounded font-medium transition cursor-pointer ${
                      selectedMcpClient === 'CURSOR'
                        ? 'bg-cyan-950 text-cyan-300 font-bold border border-cyan-800'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Cursor / Windsurf
                  </button>
                  <button
                    onClick={() => setSelectedMcpClient('VSCODE_LOCAL')}
                    className={`px-2.5 py-1 rounded font-medium transition cursor-pointer ${
                      selectedMcpClient === 'VSCODE_LOCAL'
                        ? 'bg-cyan-950 text-cyan-300 font-bold border border-cyan-800'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    VS Code (Roo / Cline / Ollama Local)
                  </button>
                  <button
                    onClick={() => setSelectedMcpClient('OPENAI_CODEX')}
                    className={`px-2.5 py-1 rounded font-medium transition cursor-pointer ${
                      selectedMcpClient === 'OPENAI_CODEX'
                        ? 'bg-cyan-950 text-cyan-300 font-bold border border-cyan-800'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    OpenAI / Codex / ChatGPT
                  </button>
                </div>
              </div>

              {/* JSON Code Box */}
              <div className="pz-card-flat relative bg-slate-950 border border-slate-800 p-4 font-mono text-xs text-slate-300 overflow-x-auto">
                <button data-tone="good"
                  onClick={handleCopyMcpConfig}
                  className={`pz-btn absolute top-3 right-3 px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow ${
                    copiedMcpConfig
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                  }`}
                >
                  {copiedMcpConfig ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      {t('settings.mcp.copied')}
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      {t('settings.mcp.copy')}
                    </>
                  )}
                </button>
                <pre>{getMcpConfigSnippet()}</pre>
              </div>

              {/* Step-by-Step Instructions per Client */}
              {(() => {
                const guide = MCP_GUIDES[selectedMcpClient];
                if (!guide) return null;
                const base = `settings.mcp.guides.${guide.key}`;
                return (
                  <div className="pz-card-flat bg-slate-950/70 border border-slate-800 p-4 space-y-2.5 text-xs">
                    <div className="flex items-center gap-2 text-cyan-300 font-bold">
                      <Info className="w-4 h-4 text-cyan-400" />
                      <span>{t(`${base}.title`)}</span>
                    </div>
                    <ol className="pz-body list-decimal list-inside space-y-1.5 text-slate-300 leading-relaxed pl-1 text-[11px] [&_code]:bg-slate-900 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-cyan-300 [&_code]:font-mono [&_code]:text-[10px] [&_kbd]:px-1 [&_kbd]:py-0.5 [&_kbd]:rounded [&_kbd]:bg-slate-800 [&_kbd]:font-mono [&_kbd]:text-[10px] [&_kbd]:text-slate-200">
                      {Array.from({ length: guide.steps }, (_, i) => (
                        <li key={i} dangerouslySetInnerHTML={{ __html: tHtml(`${base}.s${i + 1}`, { path: mcpBinaryPath }) }} />
                      ))}
                    </ol>
                    {guide.tip && (
                      <div
                        className={`p-2 rounded text-[11px] ${guide.tip === 'emerald' ? 'bg-emerald-950/30 border border-emerald-900/60 text-emerald-200' : 'bg-cyan-950/30 border border-cyan-900/60 text-cyan-200'}`}
                        dangerouslySetInnerHTML={{ __html: tHtml(`${base}.tip`) }}
                      />
                    )}
                  </div>
                );
              })()}

              {/* FAQ / How Stdio Works Card */}
              <div className="pz-card-flat p-3.5 bg-amber-950/20 border border-amber-500/30 text-xs text-amber-200 space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-amber-300">
                  <Lightbulb className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{t('settings.mcp.important')}</span>
                </div>
                <p className="text-[11px] text-amber-300/80 leading-relaxed" dangerouslySetInnerHTML={{ __html: tHtml('settings.mcp.importantBlurb') }} />
              </div>

              <div className="pz-quiet text-[11px] text-slate-400 flex flex-wrap items-center gap-2 pt-1 border-t border-slate-800/60">
                <span className="font-semibold text-slate-300">{t('settings.mcp.executable')}</span>
                <code className="bg-slate-950 px-2 py-0.5 rounded border border-slate-800 text-cyan-300 font-mono text-[10px]">
                  &lt;PZ-Mod-Studio-Folder&gt;\PZ-Mod-Studio-Portable\pz-mcp-server.exe
                </code>
                <span>{t('settings.mcp.orFlag')}</span>
                <code className="bg-slate-950 px-2 py-0.5 rounded border border-slate-800 text-cyan-300 font-mono text-[10px]">
                  Project-Zomboid-Mod-Studio.exe --mcp
                </code>
              </div>
            </div>

            {/* The tool and resource catalogue, from mcpTools.ts */}
            <McpCatalog />
          </div>
        )}
      </div>
    </div>
  );
};
