import { ZbExcludedNotice } from '../common/ZbExcludedNotice';
import { reviewJava } from '../common/javaReview';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useChangeRevision } from '../../services/changes';
import {
  Server,
  RefreshCw,
  Plus,
  Globe,
  Shield,
  Terminal,
  Zap,
  FileText,
  Play,
  Square,
  RotateCw,
  Users,
  Check,
  Cpu,
  Sliders,
  Share2,
  Trash2,
  Eye,
  EyeOff,
  MessageSquare,
  UserX,
  Ban,
  Send,
  Activity,
  Loader2,
} from 'lucide-react';
import {
  ModInfo,
  StudioPathsUI,
  PZServerConfig,
  DedicatedServerStatus,
  ConnectedPlayer,
  ServerQuickSettings,
  ServerModReport,
} from '../../types';
import { TauriService, explainError } from '../../services/tauri';
import { MpCheckPanel } from '../common/MpCheckPanel';
import { ExcludedMod, MpModReport } from '../../types';
import { tHtml } from '../../i18n/html';
import { DiscordPanel } from './DiscordPanel';
import { MpTestPanel } from './MpTestPanel';
import { ServerOptionsEditor } from './ServerOptionsEditor';
import { RestartsPanel } from './RestartsPanel';
import { DedicatedServerPanel } from './DedicatedServerPanel';
import { IssueRuns } from './IssueRuns';
import { useContextMenu } from '../common/ContextMenu';
import { ModItemList } from '../mods/ModItem';
import { flashPinTarget, pinMenuItem, usePinFocus } from '../../services/pins';
import { ask, askText, inform, tell } from '../common/ask';
import { useDeveloper } from '../../hooks/useDeveloper';
import { isFolderError, saidOnce } from '../../utils/saidOnce';

interface ServerModuleProps {
  paths: StudioPathsUI;
  mods: ModInfo[];
  /** Opens Diagnóstico > Server, where the running server's memory, CPU and log are. */
  onShowPerformance?: () => void;
}

type ServerSubTab = 'HOST' | 'RESTARTS' | 'MODS' | 'PLAYERS' | 'SETTINGS' | 'OPTIONS' | 'DISCORD' | 'MPTEST';

export const ServerModule: React.FC<ServerModuleProps> = ({ paths, mods, onShowPerformance }) => {
  const { t } = useTranslation();
  const changeRev = useChangeRevision();
  const [servers, setServers] = useState<PZServerConfig[]>([]);
  const [selectedServer, setSelectedServer] = useState<PZServerConfig | null>(null);
  const showMenu = useContextMenu();
  // A pin of the modules column: that server picked and in view.
  const [pinServer, pinServerDone] = usePinFocus('server');
  useEffect(() => {
    const srv = pinServer ? servers.find((s) => s.name === pinServer) : undefined;
    if (!srv) return;
    setSelectedServer(srv);
    flashPinTarget(`server:${srv.name}`);
    pinServerDone();
  }, [pinServer, servers, pinServerDone]);
  const [newServerName, setNewServerName] = useState('');
  const [activeSubTab, setActiveSubTab] = useState<ServerSubTab>('HOST');
  // The one-player test is for everyone; its second player (a Zomboid folder of its own) shows
  // with "Developer features" in Settings, as the Developer screen does.
  const developer = useDeveloper();
  const [isLoading, setIsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const folderSaid = useRef(saidOnce());
  const sayFolderError = (err: unknown): boolean => {
    if (!isFolderError(err)) return false;
    const text = explainError(err);
    if (folderSaid.current.first(text)) setStatusMessage(text);
    return true;
  };

  // Dedicated Server Running State
  const [serverStatus, setServerStatus] = useState<DedicatedServerStatus>({ is_running: false });
  // Moderation over RCON: the message to all players, and the server's last answer.
  const [broadcast, setBroadcast] = useState('');
  const [modBusy, setModBusy] = useState(false);
  const [modAnswer, setModAnswer] = useState<{ ok: boolean; text: string } | null>(null);
  const [selectedRam, setSelectedRam] = useState<number>(4);
  const [isNoSteam, setIsNoSteam] = useState<boolean>(false);
  const [isLaunching, setIsLaunching] = useState<boolean>(false);
  // Stop waits for the server to save and close (up to 90 s), so the button says so meanwhile.
  const [isStopping, setIsStopping] = useState<boolean>(false);
  // A server seen running: the card says how it was started, and the next start begins the same.
  const runningPid = serverStatus.is_running ? serverStatus.pid : null;
  const runningNoSteam = serverStatus.is_running && serverStatus.nosteam != null ? Boolean(serverStatus.nosteam) : null;
  useEffect(() => {
    if (runningPid && runningNoSteam !== null) setIsNoSteam(runningNoSteam);
  }, [runningPid, runningNoSteam]);
  // Not kept between sessions on purpose: a server password does not belong in the browser
  // storage this window runs on. It is typed when the server is started.
  const [adminPassword, setAdminPassword] = useState<string>('');
  const [showAdminPassword, setShowAdminPassword] = useState<boolean>(false);
  const [showServerPassword, setShowServerPassword] = useState<boolean>(false);

  const handleAdminPasswordChange = (val: string) => setAdminPassword(val);

  useEffect(() => {
    // An older build stored this here; clear it out.
    localStorage.removeItem('pz_server_admin_password');
  }, []);

  // Live Players & Moderation State
  const [players, setPlayers] = useState<ConnectedPlayer[]>([]);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Quick Settings State
  const [settingsFor, setSettingsFor] = useState<string | null>(null);
  const [loadedSettings, setQuickSettings] = useState<ServerQuickSettings | null>(null);
  const quickSettings = settingsFor === selectedServer?.file_path ? loadedSettings : null;
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  /** What the selected .ini says about mods, and what does not add up. */
  const [modReport, setModReport] = useState<ServerModReport | null>(null);
  /** The multiplayer check over the active list: what client code does that only the server should. */
  const [mpReports, setMpReports] = useState<MpModReport[] | null>(null);
  const [mpBusy, setMpBusy] = useState(false);

  const activeMods = mods.filter((m) => m.enabled);
  const activeWorkshopIds = Array.from(
    new Set(activeMods.map((m) => m.workshop_id).filter((id): id is string => Boolean(id)))
  );

  const loadServerConfigs = useCallback(
    async (isManual = false) => {
      setIsLoading(true);
      try {
        const list: PZServerConfig[] = await TauriService.listServerConfigs(paths.user_zomboid_dir);
        folderSaid.current.reset();
        setServers(list);
        if (list.length > 0) {
          setSelectedServer((prev) => {
            if (!prev) return list[0];
            const matching = list.find((s) => s.file_path === prev.file_path || s.name === prev.name);
            return matching || list[0];
          });
        } else {
          setSelectedServer(null);
        }
        if (isManual) {
          setStatusMessage(t('servers.status.found', { count: list.length }));
        }
      } catch (err: any) {
        if (!sayFolderError(err)) console.error('Error loading server configs:', err);
      } finally {
        setIsLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [paths.user_zomboid_dir]
  );

  /**
   * A server that was running and is not, without Stop: it closed by itself (often at boot). Said
   * here, with the cause when its log names one (a Java mod ZombieBuddy left out), instead of the
   * button just turning back to Start.
   */
  const wasRunning = useRef(false);
  const stoppedByUser = useRef(false);
  const [closedAlone, setClosedAlone] = useState<ExcludedMod[] | null>(null);

  const refreshServerStatusAndPlayers = useCallback(async () => {
    try {
      const status: DedicatedServerStatus = await TauriService.getDedicatedServerStatus(
        paths.user_zomboid_dir || ''
      );
      setServerStatus(status);
      if (status.is_running) {
        wasRunning.current = true;
        stoppedByUser.current = false;
        setClosedAlone(null);
      } else if (wasRunning.current) {
        wasRunning.current = false;
        if (!stoppedByUser.current && paths.user_zomboid_dir) {
          setClosedAlone(await TauriService.zbExclusions(paths.user_zomboid_dir, 'server'));
        }
      }

      if (status.is_running) {
        const playerList = await TauriService.getConnectedPlayers(paths.user_zomboid_dir || '');
        setPlayers(playerList);
      } else {
        setPlayers([]);
      }
    } catch (err: any) {
      if (!sayFolderError(err)) console.error('Error polling server status:', err);
    }
  }, [paths.user_zomboid_dir]);

  useEffect(() => {
    loadServerConfigs(false);
  }, [loadServerConfigs, changeRev]);

  useEffect(() => {
    refreshServerStatusAndPlayers();
    const interval = setInterval(refreshServerStatusAndPlayers, 3500);
    return () => clearInterval(interval);
  }, [refreshServerStatusAndPlayers]);

  useEffect(() => {
    const file = selectedServer?.file_path;
    if (!file) return;
    let current = true;
    TauriService.getServerQuickSettings(file).then(value => {
      if (!current) return;
      setSettingsFor(file);
      setQuickSettings(value);
    }).catch(err => {
      if (current && !sayFolderError(err)) console.error('Error loading server quick settings:', err);
    });
    return () => { current = false; };
  }, [selectedServer, changeRev]);

  const handleCreateServer = async () => {
    if (!newServerName.trim()) {
      void inform(t('servers.status.nameRequired'));
      return;
    }
    try {
      const created: PZServerConfig = await TauriService.createNewServerConfig(
        paths.user_zomboid_dir,
        newServerName.trim()
      );
      setNewServerName('');
      setStatusMessage(t('servers.status.created', { name: created.name }));
      await loadServerConfigs();
      setSelectedServer(created);
    } catch (err: any) {
      void tell(t('servers.status.errorCreating', { error: explainError(err) }));
    }
  };

  const handleDeleteServer = async (e: React.MouseEvent, srv: PZServerConfig) => {
    e.stopPropagation();
    if (!(await ask({ body: t('servers.status.confirmDelete', { name: srv.name }), danger: true }))) {
      return;
    }
    try {
      await TauriService.deleteServerConfig(paths.user_zomboid_dir, srv.file_path, srv.name);
      setStatusMessage(t('servers.status.deleted', { name: srv.name }));
      const list = await TauriService.listServerConfigs(paths.user_zomboid_dir);
      setServers(list);
      if (selectedServer?.file_path === srv.file_path) {
        setSelectedServer(list.length > 0 ? list[0] : null);
      }
    } catch (err: any) {
      void tell(t('servers.status.errorDeleting', { error: explainError(err) }));
    }
  };

  const checkSelectedServer = useCallback(async () => {
    if (!selectedServer) {
      setModReport(null);
      return;
    }
    setModReport(await TauriService.checkServerMods(paths, selectedServer.file_path, isNoSteam));
  }, [paths, selectedServer, isNoSteam]);

  /** Workshop mods that need a (fresh) copy in Zomboid/mods: missing for a NoSteam server, linked
   *  there (a NoSteam server crashes with some links), or copied and outdated since. */
  const COPY_CODES = ['server_mod_workshop_only', 'server_mod_workshop_linked', 'server_mod_copy_stale'];
  const toCopy = (modReport?.issues ?? []).filter((i) => COPY_CODES.includes(i.code));
  const [copying, setCopying] = useState(false);
  const handleCopyWorkshopMods = async () => {
    if (!selectedServer) return;
    setCopying(true);
    try {
      const made = await TauriService.copyWorkshopModsForServer(paths, selectedServer.file_path, isNoSteam);
      setStatusMessage(t('servers.mods.copied', { list: made.join(', ') }));
      await checkSelectedServer();
    } catch (err: any) {
      void tell(t('servers.mods.copyError', { error: explainError(err) }));
    } finally {
      setCopying(false);
    }
  };
  /** The dedicated server's folder lacks ZombieBuddy's files and the game's folder has them: one press copies them. */
  const zbToCopy = (modReport?.issues ?? []).find((i) => i.code === 'server_java_no_agent_dedicated');
  const [copyingZb, setCopyingZb] = useState(false);
  const handleCopyZombieBuddy = async () => {
    setCopyingZb(true);
    try {
      const copied = await TauriService.copyZombieBuddyToDedicated(paths);
      setStatusMessage(t('servers.mods.zbCopied', { list: copied.join(', '), folder: zbToCopy?.params?.folder ?? '' }));
      await checkSelectedServer();
    } catch (err: any) {
      void tell(t('servers.mods.copyError', { error: explainError(err) }));
    } finally {
      setCopyingZb(false);
    }
  };
  /** ZombieBuddy in Mods=: the launcher adds its agent (B42 Java mods). */
  const listsZombieBuddy = (selectedServer?.mods ?? []).some((m) => m.replace(/^\\/, '').toLowerCase() === 'zombiebuddy');

  // The three lines are only right together, so they are checked whenever the file or the list
  // changes rather than only after a sync.
  useEffect(() => {
    void checkSelectedServer();
  }, [checkSelectedServer, mods]);

  const handleSyncToServer = async () => {
    if (!selectedServer) return;
    try {
      const written = await TauriService.syncClientToServer(
        paths,
        selectedServer.file_path,
        activeMods.map((m) => m.mod_id)
      );
      setStatusMessage(
        t('servers.status.synced', {
          name: selectedServer.name,
          mods: written.mods.length,
          workshop: written.workshop_items.length,
          maps: written.maps.length,
          mapList: written.maps.join(', '),
        })
      );
      await loadServerConfigs();
      await checkSelectedServer();
    } catch (err: any) {
      void tell(t('servers.status.errorSync', { error: explainError(err) }));
    }
  };

  const handleLaunchDedicatedServer = async () => {
    if (!selectedServer) return;
    if (!paths.pz_install_dir) {
      void inform(t('servers.status.needInstallPath'));
      return;
    }
    setIsLaunching(true);
    try {
      if (!(await reviewJava({ paths, server: selectedServer.name }))) return;
      const pid = await TauriService.launchDedicatedServer(
        paths.pz_install_dir,
        paths.user_zomboid_dir,
        selectedServer.name,
        selectedRam,
        isNoSteam,
        adminPassword || undefined
      );
      setStatusMessage(t('servers.status.launched', { pid }));
      await refreshServerStatusAndPlayers();
    } catch (err: any) {
      void tell(t('servers.status.errorLaunch', { error: explainError(err) }));
    } finally {
      setIsLaunching(false);
    }
  };

  const handleStopDedicatedServer = async () => {
    if (!paths.user_zomboid_dir || isStopping) return;
    stoppedByUser.current = true;
    setIsStopping(true);
    try {
      await TauriService.stopDedicatedServer(paths.user_zomboid_dir, serverStatus.pid || undefined);
      setStatusMessage(t('servers.status.stopped'));
      await refreshServerStatusAndPlayers();
    } catch (err: any) {
      void tell(t('servers.status.errorStop', { error: explainError(err) }));
    } finally {
      setIsStopping(false);
    }
  };

  const handleRestartDedicatedServer = async () => {
    await handleStopDedicatedServer();
    setTimeout(async () => {
      await handleLaunchDedicatedServer();
    }, 1500);
  };


  const handleSaveSettings = async () => {
    if (!selectedServer || !quickSettings) return;
    setIsSavingSettings(true);
    try {
      await TauriService.saveServerQuickSettings(selectedServer.file_path, quickSettings);
      setStatusMessage(t('servers.status.settingsSaved', { name: selectedServer.name }));
    } catch (err: any) {
      void tell(t('servers.status.errorSaving', { error: explainError(err) }));
    } finally {
      setIsSavingSettings(false);
    }
  };

  /** Kick, ban or message over RCON, on the server that runs (the one selected otherwise). */
  const moderate = async (action: 'kick' | 'ban' | 'message', player: string | null) => {
    const server = serverStatus.server_name || selectedServer?.name;
    if (!server) return;
    let text = '';
    if (action === 'message') {
      text = broadcast.trim();
      if (!text) return;
    } else {
      const reason = (await askText(t(action === 'ban' ? 'servers.players.banPrompt' : 'servers.players.kickPrompt', { name: player }), ''));
      if (reason === null) return;
      text = reason;
    }
    setModBusy(true);
    setModAnswer(null);
    try {
      const answer = await TauriService.serverPlayerAction(paths, server, action, player, text);
      setModAnswer({ ok: true, text: answer || t('servers.players.sent') });
      if (action === 'message') setBroadcast('');
    } catch (err) {
      setModAnswer({ ok: false, text: explainError(err) });
    } finally {
      setModBusy(false);
    }
  };

  const handleCopyInviteLink = () => {
    if (!selectedServer) return;
    const port = quickSettings?.port || 16261;
    const srvName = quickSettings?.public_name || selectedServer.name;
    const pwd = quickSettings?.password
      ? '\n' + t('servers.header.invitePassword', { password: quickSettings.password })
      : '';

    // Your public address is not something this app can know: the invite leaves a blank for it,
    // rather than handing friends 127.0.0.1, which only ever reaches their own PC.
    const inviteText = t('servers.header.invite', {
      name: srvName,
      port,
      maxPlayers: quickSettings?.max_players || 16,
      pwd,
      mods: selectedServer.mods.length,
    });

    navigator.clipboard.writeText(inviteText);
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 2500);
  };

  return (
    <div className="pz-renew space-y-4">
      {/* The hosted server's state, and what to do with it */}
      <div className="pz-panel pz-surface-glass pz-workhead pz-actions flex flex-wrap items-center gap-3 px-4 py-2.5">
        {serverStatus.is_running ? (
          <span className="pz-chip pz-stamp-s flex items-center gap-1.5 text-[11px] font-mono font-bold bg-emerald-950 text-emerald-300 border border-emerald-600/60 px-2.5 py-0.5 ">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>{t('servers.header.online', { pid: serverStatus.pid })}</span>
          </span>
        ) : (
          <span className="pz-chip flex items-center gap-1.5 text-[11px] font-mono font-bold bg-slate-900 text-slate-400 border border-slate-700 px-2 py-0.5 ">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
            <span>{t('servers.header.offline')}</span>
          </span>
        )}
        <p className="pz-quiet flex-1 min-w-[240px] text-[11px] text-slate-400 leading-relaxed">{t('servers.header.subtitle')}</p>
        {onShowPerformance && (
          <button data-tone="neutral"
            onClick={onShowPerformance}
            className="pz-btn px-3 py-1.5 pz-pill-s bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            title={t('servers.header.performanceTitle')}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{t('servers.header.performance')}</span>
          </button>
        )}
        {selectedServer && (
          <button data-tone="good"
            onClick={handleCopyInviteLink}
            className="pz-btn px-3 py-1.5 pz-pill-s bg-slate-800 hover:bg-slate-700 text-purple-300 border border-purple-800/50 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow"
            title={t('servers.header.shareTitle')}
          >
            {copiedInvite ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span className="text-emerald-400">{t('servers.header.copied')}</span>
              </>
            ) : (
              <>
                <Share2 className="w-4 h-4 text-purple-400" />
                <span>{t('servers.header.share')}</span>
              </>
            )}
          </button>
        )}

        <button data-tone="neutral"
          onClick={() => loadServerConfigs(true)}
          className="pz-btn pz-btn-icon p-2 pz-pill-s bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition cursor-pointer"
          title={t('servers.header.reload')}
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {closedAlone && (
        <div className="space-y-2">
          <div className="pz-card p-3 bg-red-950/40 border border-red-800/70 rounded-xl text-xs text-red-100 flex items-start justify-between gap-3">
            <span>{t('servers.status.closedAlone')}</span>
            <button onClick={() => setClosedAlone(null)} className="text-red-300 hover:underline cursor-pointer shrink-0">
              {t('servers.status.close')}
            </button>
          </div>
          <ZbExcludedNotice excluded={closedAlone} />
        </div>
      )}
      {statusMessage && (
        <div className="p-3 bg-purple-950/80 border border-purple-700/80 rounded-xl text-xs text-purple-200 font-bold flex items-center justify-between animate-fade-in shadow-lg">
          <span>{statusMessage}</span>
          <button onClick={() => setStatusMessage(null)} className="text-purple-400 hover:underline cursor-pointer">
            {t('servers.status.close')}
          </button>
        </div>
      )}

      {/* Main Grid: Server Explorer & Control Center */}
      <div className="pz-grid items-start">
        {/* Left Column: Server (.ini) Files */}
        <div className="pz-narrow min-w-0 pz-panel pz-surface-glass p-4 space-y-4 flex flex-col">
          <div className="border-b border-slate-800 pb-3 flex items-center justify-between">
            <h3 className="pz-section-title text-sm font-bold text-slate-200 flex items-center gap-2">
              <FileText className="w-4 h-4 text-purple-400" />
              <span>{t('servers.list.title')}</span>
            </h3>
            <span className="text-[10px] font-mono text-slate-400 font-bold">
              {t('servers.list.found', { count: servers.length })}
            </span>
          </div>

          {/* New Server Config Form */}
          <div className="flex gap-2">
            <input
              type="text"
              placeholder={t('servers.list.placeholder')}
              value={newServerName}
              onChange={(e) => setNewServerName(e.target.value)}
              className="flex-1 pz-input pz-field px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-purple-500 font-medium"
            />
            <button data-tone="good"
              onClick={handleCreateServer}
              className="pz-btn pz-btn-primary px-3 py-1.5 pz-go-s bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer shadow"
            >
              <Plus className="w-4 h-4" />
              <span>{t('servers.list.create')}</span>
            </button>
          </div>

          {/* Server List Cards */}
          <div className="space-y-2 flex-1 max-h-[500px] overflow-y-auto pr-1">
            {servers.length > 0 ? (
              servers.map((srv, idx) => {
                const isSelected = selectedServer?.file_path === srv.file_path;
                const isRunning = serverStatus.is_running && serverStatus.server_name === srv.name;
                return (
                  <div
                    key={idx}
                    data-pin-target={`server:${srv.name}`}
                    onContextMenu={(e) => showMenu(e, [
                      ...(isSelected ? [] : [{ label: t('contextMenu.subject.open'), icon: Server, tone: 'go' as const, onSelect: () => setSelectedServer(srv) }]),
                      pinMenuItem({ kind: 'server', id: srv.name, name: srv.name }, false),
                      { label: t('servers.list.deleteTitle', { name: srv.name }), icon: Trash2, danger: true, separatorBefore: true, onSelect: () => void handleDeleteServer(e, srv) },
                    ], { label: srv.name, icon: Server })}
                    onClick={() => setSelectedServer(srv)} data-on={isSelected} data-object="server"
                    className={`pz-list-row pz-pick p-3.5 rounded-xl border transition cursor-pointer flex items-center justify-between ${
                      isSelected
                        ? 'bg-purple-950/70 border-purple-500 text-purple-200 shadow-md font-bold'
                        : 'bg-slate-950/80 hover:bg-slate-800/80 border-slate-800 text-slate-300'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="text-xs flex items-center gap-2">
                        <Server className="w-3.5 h-3.5 text-purple-400" />
                        <span>{srv.name}.ini</span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 flex items-center gap-2">
                        <span>{t('servers.list.mods', { count: srv.mods.length })}</span>
                        <span>•</span>
                        <span>{t('servers.list.workshop', { count: srv.workshop_items.length })}</span>
                      </div>
                      {isRunning && (
                        <div className="flex items-center gap-1 mt-0.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          <span className="text-[10px] font-bold text-emerald-400 uppercase">{t('servers.list.running')}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {isSelected && (
                        <span className="w-2 h-2 rounded-full bg-purple-400 animate-pulse" />
                      )}
                      <button data-tone="danger"
                        onClick={(e) => handleDeleteServer(e, srv)}
                        className="pz-btn pz-btn-icon p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                        title={t('servers.list.deleteTitle', { name: srv.name })}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="pz-card-flat p-6 text-center space-y-3 border border-dashed border-slate-800 rounded-xl bg-slate-950/40">
                <p className="pz-quiet text-xs text-slate-400" dangerouslySetInnerHTML={{ __html: tHtml('servers.list.empty') }} />
                <button data-tone="neutral"
                  onClick={async () => {
                    setNewServerName('servertest');
                    try {
                      const created = await TauriService.createNewServerConfig(paths.user_zomboid_dir, 'servertest');
                      setStatusMessage(t('servers.status.created', { name: 'servertest' }));
                      await loadServerConfigs(false);
                      setSelectedServer(created);
                    } catch (err: any) {
                      void tell(t('servers.status.error', { error: explainError(err) }));
                    }
                  }}
                  className="pz-btn px-3 py-1.5 bg-purple-900/60 hover:bg-purple-800/80 border border-purple-600/50 text-purple-200 text-xs font-semibold transition cursor-pointer"
                >
                  {t('servers.list.createDefault')}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Multi-tab Dedicated Control Center */}
        <div className="pz-wide min-w-0 pz-panel pz-surface-glass p-4 space-y-5 flex flex-col">
          {selectedServer ? (
            <div className="space-y-4 flex-1 flex flex-col">
              <div className="pz-card-flat grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3 p-3 bg-slate-950/70 border border-slate-800 rounded-xl text-xs [overflow-wrap:anywhere]">
                <div className="min-w-0 flex flex-col gap-1 text-slate-400">
                    <span>{t('servers.host.publicName')}</span>
                    <b className="text-slate-200">{quickSettings?.public_name || selectedServer.name}</b>
                  </div>
                  <div className="min-w-0 flex flex-col gap-1 text-slate-400">
                    <span>{t('servers.host.port')}</span>
                    <b className="text-purple-300 font-mono">{quickSettings?.port ?? '—'}</b>
                  </div>
                  <div className="min-w-0 flex flex-col gap-1 text-slate-400">
                    <span>{t('servers.host.pvpMode')}</span>
                    <b className={quickSettings?.pvp ? 'text-rose-400' : 'text-emerald-400'}>
                      {!quickSettings ? '—' : quickSettings.pvp ? t('servers.host.enabled') : t('servers.host.disabled')}
                    </b>
                  </div>
                <div className="pz-card-flat self-center text-[11px] font-mono text-purple-300 font-bold bg-purple-950/60 px-2.5 py-1 border border-purple-800/40">
                  {selectedServer.name}.ini
                </div>
              </div>
              {/* Navigation Sub-Tabs */}
              <div className="flex flex-wrap items-center justify-between border-b border-slate-800 pb-3 gap-2">
                <div className="pz-tabs pz-subtabs min-w-0 w-full flex flex-wrap items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800" role="tablist" data-menu-subject="tab">
                  <button
                    onClick={() => setActiveSubTab('HOST')}
                    role="tab" aria-selected={activeSubTab === 'HOST'}
                    className={`pz-seg pz-seg-s px-2 py-1.5 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                      activeSubTab === 'HOST'
                        ? 'bg-purple-600 text-white shadow'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{t('servers.tabs.host')}</span>
                  </button>

                  <button
                    onClick={() => setActiveSubTab('RESTARTS')}
                    role="tab" aria-selected={activeSubTab === 'RESTARTS'}
                    className={`pz-seg pz-seg-s px-2 py-1.5 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                      activeSubTab === 'RESTARTS'
                        ? 'bg-purple-600 text-white shadow'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                    }`}
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>{t('servers.tabs.restarts')}</span>
                  </button>

                  <button
                    onClick={() => setActiveSubTab('MODS')}
                    role="tab" aria-selected={activeSubTab === 'MODS'}
                    className={`pz-seg pz-seg-s px-2 py-1.5 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                      activeSubTab === 'MODS'
                        ? 'bg-purple-600 text-white shadow'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>{t('servers.tabs.mods')}</span>
                  </button>

                  <button
                    onClick={() => setActiveSubTab('PLAYERS')}
                    role="tab" aria-selected={activeSubTab === 'PLAYERS'}
                    className={`pz-seg pz-seg-s px-2 py-1.5 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                      activeSubTab === 'PLAYERS'
                        ? 'bg-purple-600 text-white shadow'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>{t('servers.tabs.players')}</span>
                    <span className="pz-chip text-[10px] bg-slate-800 text-purple-300 px-1.5 py-0.5 font-mono">
                      {players.length}
                    </span>
                  </button>



                  <button
                    onClick={() => setActiveSubTab('SETTINGS')}
                    role="tab" aria-selected={activeSubTab === 'SETTINGS'}
                    className={`pz-seg pz-seg-s px-2 py-1.5 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                      activeSubTab === 'SETTINGS'
                        ? 'bg-purple-600 text-white shadow'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                    }`}
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>{t('servers.tabs.settings')}</span>
                  </button>

                  <button
                    onClick={() => setActiveSubTab('OPTIONS')}
                    role="tab" aria-selected={activeSubTab === 'OPTIONS'}
                    className={`pz-seg pz-seg-s px-2 py-1.5 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                      activeSubTab === 'OPTIONS'
                        ? 'bg-purple-600 text-white shadow'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                    }`}
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>{t('servers.tabs.options')}</span>
                  </button>

                  <button
                    onClick={() => setActiveSubTab('DISCORD')}
                    role="tab" aria-selected={activeSubTab === 'DISCORD'}
                    className={`pz-seg pz-seg-s px-2 py-1.5 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                      activeSubTab === 'DISCORD'
                        ? 'bg-purple-600 text-white shadow'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{t('servers.tabs.discord')}</span>
                  </button>

                  <button
                    onClick={() => setActiveSubTab('MPTEST')}
                    role="tab" aria-selected={activeSubTab === 'MPTEST'}
                    className={`pz-seg pz-seg-s px-2 py-1.5 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                      activeSubTab === 'MPTEST'
                        ? 'bg-purple-600 text-white shadow'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>{t('servers.tabs.mpTest')}</span>
                  </button>
                </div>

              </div>

              {/* Sub-Tab 1: Host & Dedicated Launcher */}
              {activeSubTab === 'HOST' && (
                <div className="space-y-4 flex-1 flex flex-col justify-between">
                  <div className="space-y-4">
                    {/* Launch Options Grid */}
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3">
                      {/* RAM Allocation Selector */}
                      <div className="pz-card-flat p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                            <Cpu className="w-4 h-4 text-purple-400" />
                            <span>{t('servers.host.memory')}</span>
                          </label>
                          <span className="text-xs font-mono font-bold text-purple-400">{selectedRam} GB</span>
                        </div>
                        <div className="grid grid-cols-4 gap-1 pt-1" role="group" data-menu-subject="choice" aria-label={t('servers.host.memory')}>
                          {[4, 8, 12, 16].map((ram) => (
                            <button
                              key={ram}
                              onClick={() => setSelectedRam(ram)}
                              aria-pressed={selectedRam === ram}
                              className={`pz-seg pz-seg-s py-1.5 text-xs font-bold transition cursor-pointer ${
                                selectedRam === ram
                                  ? 'bg-purple-600 text-white shadow'
                                  : 'bg-slate-900 hover:bg-slate-800 text-slate-400 border border-slate-800'
                              }`}
                            >
                              {ram}G
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Admin Password Input */}
                      <div className="pz-card-flat p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
                        <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                          <Shield className="w-4 h-4 text-purple-400" />
                          <span>{t('servers.host.adminPassword')}</span>
                        </label>
                        <div className="relative">
                          <input
                            type={showAdminPassword ? 'text' : 'password'}
                            placeholder={t('servers.host.adminPlaceholder')}
                            value={adminPassword}
                            onChange={(e) => handleAdminPasswordChange(e.target.value)}
                            className="w-full pz-input pz-field pl-2.5 pr-8 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-purple-500 font-mono"
                            title={t('servers.host.adminTitle')}
                          />
                          <button
                            type="button"
                            onClick={() => setShowAdminPassword(!showAdminPassword)}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-purple-300 cursor-pointer p-0.5"
                            title={showAdminPassword ? t('servers.host.hidePassword') : t('servers.host.showPassword')}
                          >
                            {showAdminPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      {/* Network & Steam Mode */}
                      <div className="pz-card-flat p-4 bg-slate-950 rounded-xl border border-slate-800 space-y-2">
                        <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                          <Globe className="w-4 h-4 text-purple-400" />
                          <span>{t('servers.host.authNetwork')}</span>
                        </label>
                        {runningNoSteam !== null && (
                          <div className={`flex items-center gap-1.5 text-[11px] font-bold ${runningNoSteam ? 'text-amber-300' : 'text-emerald-300'}`}>
                            <span className={`w-2 h-2 rounded-full ${runningNoSteam ? 'bg-amber-400' : 'bg-emerald-400'}`} aria-hidden="true" />
                            {t('servers.host.runningNow', { mode: runningNoSteam ? t('servers.host.runningNoSteam') : t('servers.host.runningSteam') })}
                          </div>
                        )}
                        {runningNoSteam !== null && <div className="pz-quiet text-[11px] text-slate-400">{t('servers.host.nextStart')}</div>}
                        <div className="pz-body flex items-center justify-between pt-0.5 text-xs text-slate-300">
                          <button data-tone="neutral"
                            onClick={() => setIsNoSteam(!isNoSteam)}
                            className={`pz-btn w-full py-1.5 text-xs font-bold transition cursor-pointer ${
                              !isNoSteam
                                ? 'bg-emerald-950 text-emerald-300 border border-emerald-600/50'
                                : 'bg-amber-950 text-amber-300 border border-amber-600/50'
                            }`}
                          >
                            {!isNoSteam ? t('servers.host.steamEnabled') : t('servers.host.noSteam')}
                          </button>
                        </div>
                      </div>
                    </div>

                    <DedicatedServerPanel paths={paths} serverRunning={serverStatus.is_running} />

                    {listsZombieBuddy && (
                      <div className="pz-card-flat p-3 bg-indigo-950/50 border border-indigo-700/60 rounded-xl text-[11px] leading-relaxed text-indigo-200 flex items-start gap-2.5">
                        <Cpu className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{t('servers.host.zombieBuddyAgent')}</span>
                      </div>
                    )}

                  </div>

                  {/* Launch / Stop Action Controls */}
                  <div className="pz-actions pt-3 border-t border-slate-800 flex flex-wrap items-center gap-3">
                    {!serverStatus.is_running ? (
                      <button data-tone="good"
                        onClick={handleLaunchDedicatedServer}
                        disabled={isLaunching || isStopping}
                        className="pz-btn pz-button pz-btn-primary flex-1 w-full py-3.5 text-xs"
                      >
                        <Play className="w-4 h-4 fill-white" />
                        <span>{t('servers.host.launch', { name: selectedServer.name })}</span>
                      </button>
                    ) : (
                      <>
                        <button data-tone="danger"
                          onClick={handleStopDedicatedServer}
                          disabled={isStopping}
                          aria-busy={isStopping}
                          className="pz-btn pz-btn-danger flex-1 w-full py-3.5 bg-rose-600 hover:bg-rose-500 disabled:bg-rose-900 disabled:text-rose-200 disabled:cursor-wait disabled:hover:bg-rose-900 text-white rounded-xl text-xs font-bold transition cursor-pointer shadow-lg flex items-center justify-center gap-2"
                        >
                          {isStopping ? <Loader2 className="w-4 h-4 animate-spin" /> : <Square className="w-4 h-4 fill-white" />}
                          <span>{isStopping ? t('servers.host.stopping') : t('servers.host.stop')}</span>
                        </button>
                        <button data-tone="neutral"
                          onClick={handleRestartDedicatedServer}
                          disabled={isStopping}
                          className="pz-btn px-5 py-3.5 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-amber-600 text-white rounded-xl text-xs font-bold transition cursor-pointer shadow-lg flex items-center justify-center gap-2"
                        >
                          <RotateCw className="w-4 h-4" />
                          <span>{t('servers.host.restart')}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Sub-Tab 2: Mods & Sync */}
              {activeSubTab === 'MODS' && (
                <div className="space-y-4 flex-1 flex flex-col justify-between">
                  <div className="space-y-4">
                    {/* Direct Sync Comparison Card */}
                    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3 font-mono text-xs">
                      <div className="pz-card-flat p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-1">
                        <div className="pz-quiet text-[10px] text-slate-400 font-bold uppercase">{t('servers.mods.clientState')}</div>
                        <div className="text-emerald-400 font-bold text-sm">{t('servers.mods.activeMods', { count: activeMods.length })}</div>
                        <div className="text-cyan-400 text-[11px]">{t('servers.mods.workshopIds', { count: activeWorkshopIds.length })}</div>
                      </div>

                      <div className="pz-card-flat p-3 bg-slate-950 rounded-xl border border-slate-800 space-y-1">
                        <div className="pz-quiet text-[10px] text-slate-400 font-bold uppercase">{t('servers.mods.iniState')}</div>
                        <div className="text-purple-300 font-bold text-sm">{t('servers.mods.registeredMods', { count: selectedServer.mods.length })}</div>
                        <div className="text-purple-400 text-[11px]">{t('servers.mods.workshopItems', { count: selectedServer.workshop_items.length })}</div>
                      </div>
                    </div>

                    {/* The server's own Mods= line, as the shared mod rows (picture, state, right-click). */}
                    {selectedServer.mods.length > 0 && (
                      <div className="pz-card-flat rounded-xl border border-slate-800 bg-slate-950 p-2">
                        <ModItemList kind="server" numbered label={t('modItem.serverMods', { count: selectedServer.mods.length })} items={selectedServer.mods.map((id) => ({ id, on: true }))} maxHeight="min(46vh, 420px)" />
                      </div>
                    )}

                    {/* What the .ini gets wrong: the three lines only work together. */}
                    {modReport && (
                      <div className="rounded-xl border border-slate-800 bg-slate-950 overflow-hidden">
                        <div className="px-3 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
                          <span className="text-[11px] font-bold text-slate-300">
                            {t('servers.mods.thisIni', {
                              mods: modReport.mods.length,
                              workshop: modReport.workshop_items.length,
                              maps: modReport.maps.length,
                            })}
                          </span>
                          {modReport.issues.length === 0 ? (
                            <span className="text-[10px] text-emerald-400 font-mono">{t('servers.mods.nothingToFix')}</span>
                          ) : (
                            <span className="text-[10px] text-amber-300 font-mono">
                              {t('servers.mods.toLookAt', { count: modReport.issues.length })}
                            </span>
                          )}
                        </div>
                        {modReport.issues.length > 0 && <IssueRuns issues={modReport.issues} nameOf={(id) => mods.find((m) => m.mod_id === id)?.name ?? id} />}
                        {toCopy.length > 0 && (
                          <div className="px-3 py-2 border-t border-slate-800">
                            <button data-tone="neutral"
                              type="button"
                              disabled={copying}
                              onClick={() => void handleCopyWorkshopMods()}
                              title={t('servers.mods.copyWorkshopTitle')}
                              className="pz-btn px-2.5 py-1 text-[11px] font-bold bg-amber-900/60 hover:bg-amber-800/80 border border-amber-600/50 text-amber-100 cursor-pointer disabled:opacity-50"
                            >
                              {copying ? t('servers.mods.copying') : t('servers.mods.copyWorkshop', { count: toCopy.length })}
                            </button>
                          </div>
                        )}
                        {zbToCopy && (
                          <div className="px-3 py-2 border-t border-slate-800">
                            <button data-tone="neutral"
                              type="button"
                              disabled={copyingZb}
                              onClick={() => void handleCopyZombieBuddy()}
                              title={t('servers.mods.zbCopyTitle')}
                              className="pz-btn px-2.5 py-1 text-[11px] font-bold bg-amber-900/60 hover:bg-amber-800/80 border border-amber-600/50 text-amber-100 cursor-pointer disabled:opacity-50"
                            >
                              {copyingZb ? t('servers.mods.copying') : t('servers.mods.zbCopy')}
                            </button>
                          </div>
                        )}
                        {modReport.maps.length > 0 && (
                          <div className="px-3 py-2 border-t border-slate-800 text-[10px] font-mono text-slate-500">
                            Map= {modReport.maps.join(' ; ')}
                          </div>
                        )}
                      </div>
                    )}

                    {/* What the active mods' client code does that only the server should, in multiplayer. */}
                    <div className="pz-card-flat rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[11px] font-bold text-slate-300">{t('servers.mods.mpTitle')}</div>
                        <button data-tone="neutral"
                          type="button"
                          disabled={mpBusy}
                          onClick={() => {
                            setMpBusy(true);
                            void TauriService.mpCheckMods(paths, activeMods.map((m) => m.mod_id))
                              .then((r) => setMpReports(r))
                              .finally(() => setMpBusy(false));
                          }}
                          className="pz-btn px-2.5 py-1 text-[11px] font-bold pz-pill-s bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer disabled:opacity-50"
                          title={t('servers.mods.mpTooltip')}
                        >
                          {mpBusy ? t('servers.mods.checking') : mpReports ? t('servers.mods.checkAgain') : t('servers.mods.check')}
                        </button>
                      </div>
                      {mpReports && (
                        mpReports.length === 0
                          ? <div className="pz-quiet text-[11px] text-slate-500">{t('servers.mods.mpClean')}</div>
                          : <MpCheckPanel reports={mpReports} />
                      )}
                    </div>

                    {/* Warning / Master Patch Inclusion */}
                    <div className="pz-card-flat p-3 bg-indigo-950/50 border border-indigo-700/60 rounded-xl text-xs text-indigo-300 flex items-center gap-2.5">
                      <Shield className="w-5 h-5 text-indigo-400 shrink-0" />
                      <div className="text-[11px] leading-relaxed" dangerouslySetInnerHTML={{ __html: tHtml('servers.mods.syncNote') }} />
                    </div>
                  </div>

                  {/* 1-Click Sync Button */}
                  <button data-tone="go"
                    onClick={handleSyncToServer}
                    className="pz-btn pz-btn-primary w-full py-3 bg-gradient-to-r pz-go-s from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold transition cursor-pointer shadow-lg flex items-center justify-center gap-2 mt-4"
                  >
                    <Zap className="w-4 h-4 fill-white" />
                    <span>{t('servers.mods.syncButton')}</span>
                  </button>
                </div>
              )}

              {/* Sub-Tab 3: Players & Moderation */}
              {activeSubTab === 'PLAYERS' && (
                <div className="space-y-4 flex-1 flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="pz-quiet pz-card-flat flex items-start gap-2 px-3 py-2 rounded-xl border border-slate-800 bg-slate-900/60 text-[11px] text-slate-400">
                      <Users className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-500" aria-hidden="true" />
                      <span>{t('servers.players.note')}</span>
                    </div>

                    {/* A message to everyone in the game, over RCON. */}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={broadcast}
                        maxLength={200}
                        disabled={!serverStatus.is_running || modBusy}
                        onChange={(e) => setBroadcast(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') void moderate('message', null); }}
                        placeholder={t('servers.players.messagePlaceholder')}
                        className="flex-1 pz-input pz-field px-3 py-1.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-purple-600 disabled:opacity-50"
                      />
                      <button data-tone="go"
                        type="button"
                        disabled={!serverStatus.is_running || modBusy || !broadcast.trim()}
                        onClick={() => void moderate('message', null)}
                        className="pz-btn pz-btn-primary flex items-center gap-1.5 px-3 py-1.5 pz-go-s bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-default"
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" /> {t('servers.players.sendMessage')}
                      </button>
                    </div>
                    {modAnswer && (
                      <div className={`pz-card-flat text-[11px] px-3 py-1.5 border ${modAnswer.ok ? 'border-emerald-800 bg-emerald-950/40 text-emerald-300' : 'border-rose-800 bg-rose-950/40 text-rose-300'}`}>
                        {modAnswer.text}
                      </div>
                    )}

                    {/* Connected Players Table */}
                    <div className="bg-slate-950 rounded-xl border border-slate-800 overflow-hidden">
                      <div className="p-3 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-xs font-bold text-slate-300">
                        <span className="flex items-center gap-2">
                          <Users className="w-4 h-4 text-purple-400" />
                          <span>{t('servers.players.connected', { count: players.length })}</span>
                        </span>
                        <span className="pz-quiet text-[10px] text-slate-400 font-normal">{t('servers.players.fromLog')}</span>
                      </div>

                      <div className="divide-y divide-slate-800 max-h-64 overflow-y-auto">
                        {players.length > 0 ? (
                          players.map((p, i) => (
                            <div key={i} className="p-3 flex flex-wrap items-center gap-2 justify-between text-xs hover:bg-slate-900/60 transition">
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2 font-bold text-slate-200">
                                  <span>{p.username}</span>
                                  {p.role.toLowerCase() === 'admin' ? (
                                    <span className="text-[10px] bg-rose-950 text-rose-300 border border-rose-800 px-1.5 py-0.5 rounded font-mono font-bold">
                                      {t('servers.players.admin')}
                                    </span>
                                  ) : (
                                    <span className="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded font-mono">
                                      {t('servers.players.player')}
                                    </span>
                                  )}
                                  {p.died && (
                                    <span className="text-[10px] bg-slate-800 text-slate-300 border border-slate-600 px-1.5 py-0.5 rounded font-mono font-bold">
                                      {t('servers.players.died')}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] font-mono text-slate-400 flex flex-wrap items-center gap-3">
                                  {p.steam_id && <span>Steam {p.steam_id}</span>}
                                  {p.x !== 0 && (
                                    <>
                                      {p.steam_id && <span>•</span>}
                                      <span>{t(p.died ? 'servers.players.diedAt' : 'servers.players.enteredAt', { x: p.x, y: p.y, z: p.z })}</span>
                                    </>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={!serverStatus.is_running || modBusy}
                                  onClick={() => void moderate('kick', p.username)}
                                  title={t('servers.players.kickTitle', { name: p.username })}
                                  className="flex items-center gap-1 px-2 py-1 rounded border border-slate-700 text-[11px] text-slate-300 hover:bg-slate-800 cursor-pointer disabled:opacity-50 disabled:cursor-default"
                                >
                                  <UserX className="w-3 h-3" aria-hidden="true" /> {t('servers.players.kick')}
                                </button>
                                <button
                                  type="button"
                                  disabled={!serverStatus.is_running || modBusy}
                                  onClick={() => void moderate('ban', p.username)}
                                  title={t('servers.players.banTitle', { name: p.username })}
                                  className="flex items-center gap-1 px-2 py-1 rounded border border-rose-900 text-[11px] text-rose-300 hover:bg-rose-950/60 cursor-pointer disabled:opacity-50 disabled:cursor-default"
                                >
                                  <Ban className="w-3 h-3" aria-hidden="true" /> {t('servers.players.ban')}
                                </button>
                              </div>
                            </div>
                          ))
                        ) : (
                          <div className="pz-quiet p-8 text-center text-xs text-slate-500 space-y-1">
                            <div>{t('servers.players.none')}</div>
                            <div className="text-[10px] text-slate-600">
                              {serverStatus.is_running
                                ? t('servers.players.listening')
                                : t('servers.players.startHint')}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-Tab 5: Quick Settings Editor */}
              {activeSubTab === 'OPTIONS' && <ServerOptionsEditor paths={paths} server={selectedServer.name} />}

              {activeSubTab === 'RESTARTS' && <RestartsPanel paths={paths} server={selectedServer.name} />}
              {activeSubTab === 'DISCORD' && <DiscordPanel paths={paths} server={selectedServer.name} filePath={selectedServer.file_path} />}

              {activeSubTab === 'MPTEST' && <MpTestPanel paths={paths} server={selectedServer.name} developer={developer} />}

              {activeSubTab === 'SETTINGS' && quickSettings && (
                <div className="space-y-4 flex-1 flex flex-col justify-between">
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),1fr))] gap-3 text-xs">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-300">{t('servers.settings.publicName')}</label>
                      <input
                        type="text"
                        value={quickSettings.public_name}
                        onChange={(e) => setQuickSettings({ ...quickSettings, public_name: e.target.value })}
                        className="w-full pz-input pz-field px-3 py-1.5 text-slate-200 focus:outline-none focus:border-purple-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-300">{t('servers.settings.password')}</label>
                      <div className="relative">
                        <input
                          type={showServerPassword ? 'text' : 'password'}
                          placeholder={t('servers.settings.passwordPlaceholder')}
                          value={quickSettings.password}
                          onChange={(e) => setQuickSettings({ ...quickSettings, password: e.target.value })}
                          className="w-full pz-input pz-field pl-3 pr-8 py-1.5 text-slate-200 focus:outline-none focus:border-purple-500 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowServerPassword(!showServerPassword)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-purple-300 cursor-pointer p-0.5"
                          title={showServerPassword ? t('servers.host.hidePassword') : t('servers.host.showPassword')}
                        >
                          {showServerPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-300">{t('servers.settings.adminPassword')}</label>
                      <div className="relative">
                        <input
                          type={showAdminPassword ? 'text' : 'password'}
                          placeholder={t('servers.settings.adminPlaceholder')}
                          value={adminPassword}
                          onChange={(e) => handleAdminPasswordChange(e.target.value)}
                          className="w-full pz-input pz-field pl-3 pr-8 py-1.5 text-slate-200 focus:outline-none focus:border-purple-500 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowAdminPassword(!showAdminPassword)}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-purple-300 cursor-pointer p-0.5"
                          title={showAdminPassword ? t('servers.host.hidePassword') : t('servers.host.showPassword')}
                        >
                          {showAdminPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-300">{t('servers.settings.maxPlayers')}</label>
                      <input
                        type="number"
                        min="1"
                        max="128"
                        value={quickSettings.max_players}
                        onChange={(e) =>
                          setQuickSettings({ ...quickSettings, max_players: parseInt(e.target.value) || 16 })
                        }
                        className="w-full pz-input pz-field px-3 py-1.5 text-slate-200 focus:outline-none focus:border-purple-500 font-mono"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-300">{t('servers.settings.defaultPort')}</label>
                      <input
                        type="number"
                        value={quickSettings.port}
                        onChange={(e) =>
                          setQuickSettings({ ...quickSettings, port: parseInt(e.target.value) || 16261 })
                        }
                        className="w-full pz-input pz-field px-3 py-1.5 text-slate-200 focus:outline-none focus:border-purple-500 font-mono"
                      />
                    </div>

                    <div className="col-span-full space-y-1">
                      <label className="text-[11px] font-bold text-slate-300">{t('servers.settings.description')}</label>
                      <input
                        type="text"
                        value={quickSettings.public_description}
                        onChange={(e) => setQuickSettings({ ...quickSettings, public_description: e.target.value })}
                        className="w-full pz-input pz-field px-3 py-1.5 text-slate-200 focus:outline-none focus:border-purple-500"
                      />
                    </div>

                    <div className="pz-card-flat flex items-center justify-between p-3 bg-slate-950 rounded-xl border border-slate-800">
                      <span className="font-bold text-slate-300">{t('servers.settings.pvp')}</span>
                      <input
                        type="checkbox"
                        checked={quickSettings.pvp}
                        onChange={(e) => setQuickSettings({ ...quickSettings, pvp: e.target.checked })}
                        className="pz-input pz-field text-purple-600 cursor-pointer"
                      />
                    </div>

                    <div className="pz-card-flat flex items-center justify-between p-3 bg-slate-950 rounded-xl border border-slate-800">
                      <span className="font-bold text-slate-300">{t('servers.settings.pauseEmpty')}</span>
                      <input
                        type="checkbox"
                        checked={quickSettings.pause_empty}
                        onChange={(e) => setQuickSettings({ ...quickSettings, pause_empty: e.target.checked })}
                        className="pz-input pz-field text-purple-600 cursor-pointer"
                      />
                    </div>
                  </div>

                  <button data-tone="go"
                    onClick={handleSaveSettings}
                    disabled={isSavingSettings}
                    className="pz-btn pz-btn-primary w-full py-3 pz-go-s bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition cursor-pointer shadow-lg flex items-center justify-center gap-2 mt-4"
                  >
                    <Sliders className="w-4 h-4" />
                    <span>{t('servers.settings.save')}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-slate-800/80 border border-slate-700/60 flex items-center justify-center shadow">
                <Terminal className="w-7 h-7 text-purple-400" />
              </div>
              <div className="space-y-1 max-w-md">
                <h3 className="pz-section-title text-sm font-bold text-slate-200">{t('servers.list.selectTitle')}</h3>
                <p className="pz-quiet text-xs text-slate-400 leading-relaxed">
                  {t('servers.list.selectHint')}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Kick Player Modal */}
    </div>
  );
};

