import { invoke as rawInvoke, InvokeArgs, InvokeOptions } from '@tauri-apps/api/core';
import { cached, clearRemoteCache, prefetch } from './cache';
import { listen, UnlistenFn } from '@tauri-apps/api/event';
import { openUrl } from '@tauri-apps/plugin-opener';
import i18next from 'i18next';
import { ChangeScope, noteChange } from './changes';
import type { ScanTick } from '../components/layout/splashProgress';
import type { CommitCheck } from '../utils/playGate';
import type { ResolvedEntry } from '../utils/noticeCard';
import { StudioPathsUI } from '../components/settings/SettingsModule';
import { openingPaths } from './startPaths';
import { LOG_COMMAND, createFailedCallLog } from './failedCalls';
import type { ZomboidFolderState } from '../types';
import { BrainMarkReport, BrainModHistory, BrainOnset, BrainOverview, BrainPeriodReport, BrainPrelaunch, BrainSuspect, BrainDoubt, LearnedSummary, MpAutomation, MpSecondCheck, MpSecondPlan, MpTestStatus, MpTestPrepareReport, MpTestPrepareProgress, GameResources, LiveSnapshot, SharedFix, FixOutcome } from '../types';
import { AppInstance, MissingModsReport, VfsConflict,ModInfo, TranslatedErrorCard,DedicatedServerStatus, ConnectedPlayer, ServerQuickSettings, PZServerConfig, ModHealth, SortResult, NexusSearchResult, NexusSort, InstallResult, ModOrigin, WorkshopItem, WorkshopLookup, SteamDownloads, DownloadsView, DownloadOrigin, WorkshopSearchResult, CompatResult, AutoMergeResult, NexusCategory, NexusModDetails, WorkshopItemDetails, WorkshopComments, WorkshopBrowseQuery, SubscribeOutcome, BisectSession, HuntEstimate, HealthIssue, ServerLines, ServerModReport, ModListVersion, PolyfillSection, ShimPatch, KeptVersion, KeptVersionsSummary, KeptVersionsMoved, ModErrorStat, UserRule, CommunityIndex, LoadTimes, BootTimes, GameMemory, ProfilerStatus, ModList, ModListItem, ModValidation, DraftStatus, DraftReport, ModApiReport, WorkshopItemMeta, UploadPreview, PublishOutcome, PublishProgress, DevReloadEvent, DiscordCommandsStatus, DiscordSettings, DiscordView, GameBot, ModChangelog, ModJavaPatches, NewMod, CreatedMod, MapTools, MpReport, MpModReport, UrlInstallPlan, SandboxPresetInfo, PresetSandbox, ModFile, RequireAnswer, SavesOverview, SaveBackupOutcome, SaveBackupEntry, RequiredChain, SessionDiff, SaveMissingMod, SaveMaps, SaveMapsFix, SaveProfileMods, SaveAddedProfileMods, SaveInside, ErrorHistoryView, PackageFileState, Translation, SmoothFramesReport, DiskReport, Cleanup, GameLaunchMode, WhatsNew, MapCells, MapImage, WindowPrefs, ModMeta, PublicServer, ServerRules, SavedServer, AppUpdateStatus, HealthInputs, ExcludedMod, ServerSettingsSchema, ServerSettingsValues, DedicatedView, DedicatedConfig, DedicatedInstallProgress, RestartView, RestartSchedule } from '../types';

/** Where a deleted package went (delete_merged_package_cmd): the Studio's bin, the Recycle Bin, or gone when no copy was on disk. */
export interface PackageDeleted {
  to: 'studio_bin' | 'recycle' | 'gone';
  /** Where the main copy is now. */
  folder: string;
  copies: number;
  list_error?: string | null;
}

/** A process holding a file Windows would not let the Studio touch. */
export interface FileHolder {
  pid: number;
  exe: string;
  /** "server" (a Project Zomboid server), "game" or "other". */
  role: string;
  /** A server's name; "2" for player 2's game of a multiplayer test. */
  label: string;
}

const ACCESS_DENIED = /Access is denied|os error 5\b|os error 32\b|being used by another process/i;
/** The line added to such an error: readable where an error is shown as it came. */
const HELD_BY = /\n\(open in: [^\n]*\)$/;
/** The holders of each such error text, for `explainError` to say them in the player's language. */
const HOLDERS = new Map<string, FileHolder[]>();

const logFailedCall = createFailedCallLog((text) => {
  console.warn(text);
  void rawInvoke(LOG_COMMAND, { level: 'WARN', text }).catch(() => undefined);
});

/**
 * Every backend call. When Windows refused a file (open in another program), the error comes back
 * with who holds it, so the message can name the program instead of guessing it is the game.
 */
async function invoke<T>(cmd: string, args?: InvokeArgs, options?: InvokeOptions): Promise<T> {
  try {
    return await rawInvoke<T>(cmd, args, options);
  } catch (err) {
    const text = typeof err === 'string' ? err : err instanceof Error ? err.message : String(err ?? '');
    logFailedCall(cmd, text);
    if (cmd === 'who_holds_cmd' || !ACCESS_DENIED.test(text) || HELD_BY.test(text)) throw err;
    let holders: FileHolder[] = [];
    try {
      holders = await rawInvoke<FileHolder[]>('who_holds_cmd', { text });
    } catch {
      // Not knowing who holds it is no reason to lose the error itself.
    }
    if (holders.length === 0) throw err;
    const said = `${text}\n(open in: ${holders.map((h) => `${h.exe}, PID ${h.pid}`).join('; ')})`;
    if (HOLDERS.size > 50) HOLDERS.clear();
    HOLDERS.set(said.replace(/^Error:\s*/i, '').trim(), holders);
    throw said;
  }
}

/** How a holder is said: the game, a server by name, or the program's own name. */
const holderName = (h: FileHolder): string =>
  h.role === 'server'
    ? i18next.t('backend.holder.server', { name: h.label || h.exe })
    : h.role === 'game'
      ? h.label === '2' ? i18next.t('backend.holder.game2') : i18next.t('backend.holder.game')
      : i18next.t('backend.holder.other', { exe: h.exe, pid: h.pid });

export interface SandboxLogPayload {
  line: string;
  is_error: boolean;
}

export interface MasterPatchResultUI {
  success: boolean;
  patch_mod_dir: string;
  files_written: number;
  polyfill_shim_written: boolean;
  /** The package folder that was published. */
  package_folder?: string;
  /** The package asked for, when it was built for another profile and the active profile's own was published instead. */
  instead_of?: string | null;
  list_error?: string | null;
}

export interface MasterPatchStatusInfoUI {
  is_packaged: boolean;
  created_at?: string;
  packaged_mods: string[];
  merged_files: string[];
  missing_active_mods: string[];
}

export interface MergedPackageInfoUI {
  folder_name: string;
  display_name: string;
  mod_id: string;
  description?: string;
  is_packaged: boolean;
  is_active_in_modlist: boolean;
  is_companion_bridge: boolean;
  /** The Studio Link mod (also a locked system mod). */
  is_studio_link?: boolean;
  created_at?: string;
  packaged_mods: string[];
  merged_files: string[];
  /** Only on an import: what is missing here and which copies differ from the sender's. */
  version_check?: MissingModsReport | null;
  /** The profile that was active when it was last published. */
  built_for_profile?: string | null;
  /** That profile's id: a package belongs to the profile it was built for. */
  built_for_profile_id?: string | null;
  list_error?: string | null;
}

const STORAGE_KEY_PATHS = 'pz_mod_studio_paths_profile';

/** Window event fired when a backend operation fails; App shows it to the user. */
export const BACKEND_ERROR_EVENT = 'pzms-backend-error';
/** Something the Studio did on its own that the player should know about (a green toast). */
export const NOTICE_EVENT = 'pzms-notice';
export const reportNotice = (text: string): void => {
  window.dispatchEvent(new CustomEvent<string>(NOTICE_EVENT, { detail: text }));
};

/**
 * A package belongs to the profile it was built for: when the one asked for was another
 * profile's, the backend published the active profile's own instead, and the player is told.
 */
const tellPublishedInstead = (result: MasterPatchResultUI): MasterPatchResultUI => {
  if (result.instead_of && result.package_folder) {
    reportNotice(i18next.t('merger.publishedInstead', { folder: result.package_folder, other: result.instead_of }));
  }
  return tellListNotWritten(result);
};

const tellListNotWritten = <T extends { list_error?: string | null }>(result: T): T => {
  if (result.list_error) reportBackendError('Updating the package in the mod list', result.list_error);
  return result;
};

export interface BackendErrorDetail {
  action: string;
  message: string;
}

/** What the backend says when a write of the mod list meets a search for the guilty mod. */
export const BISECT_LIST_HELD = 'A search for the guilty mod is running: the mod list stays as the search set it until you stop the search.';

const errorMessage = (err: unknown): string =>
  typeof err === 'string' ? err : err instanceof Error ? err.message : JSON.stringify(err);

/**
 * What Rust writes in English (errors, and a few notes such as the end of a bisect hunt), in the
 * chosen language: the pattern of each known text, its values as named groups, and its key under
 * `backend.say`. The first match wins, so the more specific patterns come first.
 */
const SAID: [RegExp, string][] = [
  // Bisect
  [/^There is nothing to halve: (?<on>\d+) of the (?<total>\d+) switched-on mods/, 'bisectNothingToHalve'],
  [/^There is no hunt in progress to answer/, 'bisectNoHuntAnswer'],
  [/^There is no hunt in progress to stop/, 'bisectNoHuntStop'],
  [/^A search for the guilty mod is running: stop the search before switching profile/, 'bisectSwitchHeld'],
  [/^A search for the guilty mod is running: the mod list stays/, 'bisectListHeld'],
  [/^The search for the guilty mod was started on the profile "(?<name>.+?)": switch back/s, 'bisectOtherProfile'],
  [/^(?<mod>.+?) on its own does not do it\. Two mods together/s, 'bisectPair'],
  [/^No mod under suspicion is doing it/, 'bisectNoSuspect'],
  [/^(?<with>.+?) and (?<mod>.+?) together do not do it either/s, 'bisectPairNot'],
  [/^No other mod makes it happen together with (?<with>.+?). It may not/s, 'bisectNoPartner'],
  // Developer tools and the folders they may open
  [/^That folder is outside your game and Zomboid folders/, 'outsideFolders'],
  [/^That file is outside your game and Zomboid folders/, 'outsideFoldersFile'],
  [/^That folder has no mod\.info/, 'noModInfo'],
  [/^Windows could not open that file: (?<why>.+)$/s, 'cantOpenFile'],
  [/^Windows could not open that folder: (?<why>.+)$/s, 'cantOpenFolder'],
  [/^Nothing to reload\./, 'nothingToReload'],
  [/^The id is the folder and the list entry/, 'badModId'],
  [/^The mod needs a name/, 'modNeedsName'],
  [/^There is already a folder (?<id>.+) in Zomboid\/mods/, 'folderExists'],
  [/^Only TileZed\.exe and WorldEd\.exe/, 'onlyMapTools'],
  // Servers
  [/^Invalid server name '(?<name>[^']*)'/, 'badServerName'],
  [/^Invalid server name\.$/, 'badServerNameShort'],
  [/^A server named '(?<name>.+)' already exists/, 'serverExists'],
  [/^The server '(?<name>.+)' is running: stop it before deleting it/, 'serverRunningDelete'],
  [/^Invalid Zomboid directory/, 'badZomboidDir'],
  [/^Failed to write server log snapshot: (?<why>.+)$/s, 'snapshotFailed'],
  [/^Install directory not found: (?<what>.*)$/s, 'noInstallDir'],
  [/^The admin password cannot contain any of/, 'badAdminPassword'],
  [/^A server is already running \(PID (?<pid>\d+)\)/, 'serverAlreadyRunning'],
  [/^Could not find java\.exe, ProjectZomboidServer\.bat/, 'noServerLauncher'],
  [/^Failed to spawn dedicated server: (?<why>.+)$/s, 'serverSpawnFailed'],
  [/^Could not stop server process (?<pid>\d+): (?<why>.+)$/s, 'serverStopFailed'],
  [/^Failed to open log file '(?<what>.+)': (?<why>.+)$/s, 'logOpenFailed'],
  [/^Server \.ini file not found/, 'serverIniMissing'],
  [/^RCON refused the password/, 'rconPassword'],
  [/^RCON: (?<why>.+)$/s, 'rcon'],
  // Browse: links, downloads, archives, Steam and Nexus
  [/^Only http and https links can be installed from/, 'onlyHttp'],
  [/^That is a Steam Workshop link/, 'steamLink'],
  [/^Nexus Mods does not allow downloading without/, 'nexusLink'],
  [/^That link does not point at a \.zip/, 'notZipLink'],
  [/^GitHub is rate-limiting this machine/, 'githubRateLimit'],
  [/^GitHub could not be reached about (?<repo>\S+): (?<why>.+)$/s, 'githubUnreachable'],
  [/^GitHub has no repository (?<repo>\S+?)\./, 'githubNoRepo'],
  [/^Unexpected answer from (?<who>GitHub|Nexus Mods|Steam|the Steam Workshop|the Steam helper)\b/, 'unexpectedAnswer'],
  [/^Cannot create a download folder: (?<why>.+)$/s, 'noDownloadFolder'],
  [/^The download failed: (?<why>.+)$/s, 'downloadFailed'],
  [/^That file is larger than (?<mb>\d+) MB/, 'tooLarge'],
  [/^What came back is not a zip file/, 'notAZip'],
  [/^Cannot save the download: (?<why>.+)$/s, 'cannotSaveDownload'],
  [/^Not a readable zip archive/, 'badZip'],
  [/^Not a readable 7z archive/, 'bad7z'],
  [/^The archive has (?:\d+ entries \(limit (?<limit>\d+)\)|more than (?<limit2>\d+) entries)/, 'tooManyEntries'],
  [/^Damaged archive entry/, 'damagedEntry'],
  [/^Refusing unsafe path in archive: (?<what>.+)$/s, 'unsafePath'],
  [/^The archive unpacks to more than 4 GB/, 'tooBigUnpacked'],
  [/^Archive entry (?<what>.+) is larger than it claims/, 'entryLies'],
  [/^No Project Zomboid mod found: there is no mod\.info/, 'noModFound'],
  [/^Unusable mod folder name: (?<what>.+)$/s, 'badFolderName'],
  [/^The source folder is inside Zomboid\/mods already/, 'sourceInside'],
  [/^Zomboid\/mods\/(?<what>.+?) already exists and is not a fixed copy made by the Studio/s, 'folderNotCompat'],
  [/^Zomboid\/mods\/(?<what>.+?) already exists \(an earlier fixed copy\)/s, 'earlierCompat'],
  [/^The copy of (?<what>.+?) stays: the server (?<server>.+?) lists it/s, 'copyStaysForServer'],
  [/^Cannot move the old copy aside: the dedicated server (?<server>.*?) is running and has the mod's files open/s, 'copyAsideServer'],
  [/^Cannot move the old copy aside \((?<why>.+?)\): a program has a file of Zomboid\/mods\/(?<what>.+?) open/s, 'copyAsideOpen'],
  [/^Cannot move the old (?<what>.+?) aside: (?<why>.+)$/s, 'cannotMoveAside'],
  [/^Copying (?<what>.+?) failed: (?<why>.+)$/s, 'copyFailed'],
  [/^Nexus Mods rejected the (?<what>.+?): (?<why>.+)$/s, 'nexusRejected'],
  [/^Nexus Mods has no mod with this id/, 'nexusNoMod'],
  [/^The Steam Workshop page could not be read/, 'workshopPageUnreadable'],
  [/^Steam rejected the Web API key/, 'badApiKey'],
  [/^Steam has no public item with this id/, 'noWorkshopItem'],
  [/^Steam refused the request/, 'steamRefused'],
  [/^The package is in use and could not be replaced/, 'packageInUse'],
  // Isolated profiles: moved only while no game or server runs
  [/^Close Project Zomboid first \(process (?<pid>\d+)\): the saves, game options and mod settings of isolated profiles/, 'profilesCloseGame'],
  [/^The Project Zomboid server "(?<name>.+?)" is running \(process (?<pid>\d+)\)\. Stop it first/s, 'profilesStopServer'],
  [/^A Project Zomboid server is running \(process (?<pid>\d+)\)\. Stop it first/, 'profilesStopAnyServer'],
  [/^"(?<set>.+)" is not a saves set$/s, 'profilesNotASet'],
  [/^Switch to a profile that is not isolated first/, 'profilesSwitchFirst'],
  // Files and folders, last: other texts start the same way
  [/^(?<what>.+) is not there any more\.$/s, 'notThereAnyMore'],
  [/^(?<what>.+) is not there\.$/s, 'notThere'],
  [/^(?<what>.+) is not a folder\.$/s, 'notAFolder'],
  [/^(?<name>TileZed\.exe|WorldEd\.exe) would not start: (?<why>.+)$/s, 'wouldNotStart'],
  [/^Cannot write (?<what>.+?): (?<why>.+)$/s, 'cannotWrite'],
  [/^Cannot read (?<what>.+?): (?<why>.+)$/s, 'cannotRead'],
  [/^Cannot open (?<what>.+?): (?<why>.+)$/s, 'cannotOpen'],
  [/^Cannot back up (?<what>.+?): (?<why>.+)$/s, 'cannotBackUp'],
  [/^Cannot delete (?<what>.+?): (?<why>.+)$/s, 'cannotDelete'],
  [/^Cannot make (?<what>.+?): (?<why>.+)$/s, 'cannotMake'],
  [/^Cannot move (?!the )(?<what>.+?) to (?<to>.+?): (?<why>.+)$/s, 'cannotMoveTo'],
  [/^Cannot move (?!the )(?<what>(?:(?! away \().)+?): (?<why>.+)$/s, 'cannotMove'],
  [/^Cannot keep (?<what>.+?) in (?<to>.+?): (?<why>.+)$/s, 'cannotKeep'],
  [/^Cannot copy (?<what>.+?): (?<why>.+)$/s, 'cannotCopy'],
  [/^Cannot put the copy in (?<what>.+?): (?<why>.+)$/s, 'cannotPutCopy'],
];

/** A text the backend wrote, in the chosen language when it is a known one; else as it came. */
export function backendSays(text: string): string {
  if (i18next.resolvedLanguage === 'en') return text;
  for (const [pattern, key] of SAID) {
    const match = pattern.exec(text);
    if (match) {
      const values: Record<string, string> = { ...(match.groups ?? {}) };
      if (values.limit2) values.limit = values.limit2;
      return i18next.t(`backend.say.${key}`, values);
    }
  }
  return text;
}

/**
 * Backend errors are written for the log, not for a player. This turns the ones we know about
 * into something a person can act on, and leaves anything else as it came.
 */
export function explainError(err: unknown): string {
  const full = String(err ?? '').replace(/^Error:\s*/i, '').trim();
  if (full === 'rights.webOnly' || full === 'rights.serverKey') return i18next.t(full);
  // Who holds the file, when Windows refused it: named instead of guessed.
  const holders = HOLDERS.get(full);
  if (holders && holders.length > 0) {
    const names = [...new Set(holders.map(holderName))];
    return i18next.t('backend.explain.accessDeniedBy', { who: names.join(', ') });
  }
  const raw = full.replace(HELD_BY, '').trim();
  const said = backendSays(raw);
  if (said !== raw) return said;
  const known: [RegExp, string][] = [
    [/Zomboid folder not found|^zomboid_(missing|not_chosen):/i, 'noZomboid'],
    [/ProjectZomboid64\.exe not found/i, 'noExe'],
    [/steam_api64\.dll was not found/i, 'notPzFolder'],
    [/Steam is not running/i, 'steamNotRunning'],
    [/Steam Workshop busy/i, 'steamBusy'],
    [/could not be reached|os error 10051|dns error/i, 'noConnection'],
    // GitHub's own limit is said above: this one is Steam's.
    [/Steam is rate-limiting|rate-limit/i, 'rateLimit'],
    [/Access is denied|os error 5/i, 'accessDenied'],
    [/os error 2|No such file/i, 'gone'],
  ];
  const match = known.find(([pattern]) => pattern.test(raw));
  if (match) return i18next.t(`backend.explain.${match[1]}`);
  // Nothing recognised: show it, but without the Rust decoration.
  return raw.replace(/^[A-Za-z_:]+Error\(|\)$/g, '') || i18next.t('backend.somethingWrong');
}

/** Logs a failed backend call and tells the UI about it, so failures never look like success. */
export const reportBackendError = (action: string, err: unknown): void => {
  console.error(`${action} failed:`, err);
  // Into the Studio's own log too, so a bug report has it.
  void invoke('log_from_window_cmd', { level: 'ERROR', text: `${action} failed: ${errorMessage(err)}` }).catch(() => undefined);
  window.dispatchEvent(
    new CustomEvent<BackendErrorDetail>(BACKEND_ERROR_EVENT, { detail: { action, message: errorMessage(err) } })
  );
};

/**
 * Service layer wrapping all native Tauri Rust backend IPC calls
 */
export const TauriService = {
  recordDiagnostic: (diagnostic: number[]) => invoke('measure_startup_cmd', { marks: [null, null, null, null, null], diagnostic }),
  recordStartup: async () => {
    const marks = ['paths','profiles','mods','opening','ready'].map(phase => {
      const mark = performance.getEntriesByName(`studio:init:${phase}`, 'mark').pop();
      return mark ? Math.round(mark.startTime) : null;
    });
    const total = await invoke<number | null>('measure_startup_cmd', { marks });
    if (total !== null) reportNotice(i18next.t('mapCheck.timing', { ms: total }));
  },
  /**
   * Opens any external web URL in the user's default system browser
   */
  openExternalUrl: async (url: string): Promise<void> => {
    try {
      await openUrl(url);
      return;
    } catch (pluginErr) {
      console.warn('Tauri openUrl plugin fallback:', pluginErr);
    }

    try {
      await invoke('open_external_url_cmd', { url });
      return;
    } catch (ipcErr) {
      console.warn('Tauri open_external_url_cmd fallback:', ipcErr);
    }

    try {
      window.open(url, '_blank');
    } catch (winErr) {
      console.error('Failed to open external URL:', winErr);
    }
  },

  loadSavedPathsProfile: async (): Promise<StudioPathsUI> => {
    const saved = await invoke<StudioPathsUI | null>('saved_paths_cmd').catch(() => null);
    let cached: StudioPathsUI | null = null;
    try {
      const text = localStorage.getItem(STORAGE_KEY_PATHS);
      cached = text ? (JSON.parse(text) as StudioPathsUI) : null;
    } catch (err) {
      console.warn('Failed to load cached paths profile:', err);
    }
    return await openingPaths({
      saved,
      cached,
      validate: TauriService.validatePaths,
      detect: TauriService.getAutoPaths,
      candidates: async () => (await TauriService.zomboidFolderState())?.candidates ?? [],
      save: TauriService.savePathsProfile,
    });
  },

  zomboidFolderState: async (windowFolder?: string): Promise<ZomboidFolderState | null> => {
    try {
      return await invoke<ZomboidFolderState>('zomboid_folder_state_cmd', { windowFolder: windowFolder ?? null });
    } catch (err) {
      console.warn('zomboid_folder_state_cmd failed:', err);
      return null;
    }
  },

  zomboidCandidates: (): Promise<string[]> => invoke<string[]>('zomboid_candidates_cmd').catch(() => []),

  /**
   * Saves directory paths profile persistently to LocalStorage
   */
  savePathsProfile: async (paths: StudioPathsUI): Promise<StudioPathsUI> => {
    const validated = await TauriService.validatePaths(paths);
    localStorage.setItem(STORAGE_KEY_PATHS, JSON.stringify(validated));
    return validated;
  },

  /**
   * Auto-detects Project Zomboid installation and user directories
   */
  getAutoPaths: async (): Promise<StudioPathsUI> => {
    try {
      return await invoke<StudioPathsUI>('get_auto_paths');
    } catch (err) {
      console.warn('Fallback to default paths:', err);
      return {
        pz_install_dir: '',
        workshop_dir: '',
        user_zomboid_dir: '',
        mod_list_ini_path: '',
        is_valid: false,
      };
    }
  },

  /**
   * Validates custom or manually entered directory paths
   */
  validatePaths: async (customPaths: StudioPathsUI): Promise<StudioPathsUI> => {
    try {
      return await invoke<StudioPathsUI>('set_and_validate_paths', { customPaths });
    } catch (err) {
      console.error('Failed to validate paths:', err);
      return customPaths;
    }
  },

  /**
   * Opens native Windows Explorer folder picker dialog
   */
  pickFolder: async (defaultPath?: string): Promise<string | null> => {
    try {
      return await invoke<string | null>('pick_folder_cmd', { defaultPath });
    } catch (err) {
      console.error('Folder picker error:', err);
      return null;
    }
  },

  /**
   * Scans Virtual File System for real conflicts between active mods
   */
  scanConflicts: async (paths: StudioPathsUI, packageFolder?: string | null): Promise<VfsConflict[]> => {
    try {
      const rawConflicts = await invoke<any[]>('scan_conflicts_cmd', { paths, packageFolder: packageFolder ?? null });
      if (!rawConflicts || rawConflicts.length === 0) {
        return [];
      }
      return rawConflicts.map((c) => ({
        id: c.id,
        relative_path: c.relative_path,
        file_type: c.file_type,
        start_line: c.start_line ?? 1,
        end_line: c.end_line ?? 10,
        conflict_line: c.conflict_line ?? 1,
        total_file_lines: c.total_file_lines ?? c.base_content.split('\n').length ?? 1,
        base_content: c.base_content,
        merged_output: c.merged_output || c.base_content,
        auto_ast_output: c.auto_ast_output || c.merged_output || c.base_content,
        is_identical_noise: c.is_identical_noise ?? false,
        competing_mods: c.competing_files.map((f: any) => ({
          mod_id: f.mod_id,
          mod_name: f.mod_name,
          absolute_path: f.absolute_path,
          content: f.content,
        })),
        status: (c.status as any) || (c.is_identical_noise ? ('AUTO_MERGED' as const) : ('MANUAL_CONFLICT' as const)),
        mod_changes: c.mod_changes ?? [],
        collisions: c.collisions ?? [],
        strategy: c.strategy ?? '',
        auto_mergeable: c.auto_mergeable ?? false,
        on_purpose: c.on_purpose ?? false,
      }));
    } catch (err) {
      console.warn('Scan conflicts error:', err);
      return [];
    }
  },

  /**
   * Scans all subscribed Workshop & local mods, ordering active ones first according to ModListData.ini
   */
  scanAllInstalledMods: async (paths: StudioPathsUI): Promise<ModInfo[] | null> => {
    try {
      const rawMods = await invoke<any[]>('scan_all_installed_mods_cmd', { paths });
      // The scan takes the mods unsubscribed or no longer on disk out of the profiles and the
      // game's list: the player is told, and the screens that show profiles read them again.
      const forgotten = await invoke<{ unsubscribed: string[]; gone: string[] }>('take_forgotten_mods_cmd').catch(() => null);
      const listed = (ids: string[]) => ids.slice(0, 12).join(', ') + (ids.length > 12 ? ` (+${ids.length - 12})` : '');
      if (forgotten && forgotten.unsubscribed.length > 0) {
        reportNotice(i18next.t('notices.modsUnsubscribed', { mods: listed(forgotten.unsubscribed) }));
      }
      if (forgotten && forgotten.gone.length > 0) {
        reportNotice(i18next.t('notices.modsGone', { mods: listed(forgotten.gone) }));
      }
      if (forgotten && forgotten.unsubscribed.length + forgotten.gone.length > 0) {
        noteChange('profiles');
      }
      if (!Array.isArray(rawMods)) return null;
      if (rawMods.length === 0) return [];
      return rawMods.map((m, idx) => ({
        mod_id: m.id,
        name: m.name || m.id,
        description: m.description,
        workshop_id: m.workshop_id,
        author: m.author,
        version: m.version,
        pzversion: m.pzversion,
        url: m.url,
        dependencies: m.require || [],
        load_mod_after: m.load_mod_after || [],
        incompatible: m.incompatible || [],
        enabled: m.enabled ?? false,
        icon_path: m.icon_path,
        poster_url: m.poster_url,
        is_library: m.is_library ?? false,
        is_map_mod: m.is_map_mod ?? false,
        is_packaged: m.is_packaged,
        loadable_on_installed_build: m.loadable_on_installed_build,
        not_installed: m.not_installed ?? false,
        installed_at: m.installed_at ?? null,
        load_order_index: idx + 1,
      }));
    } catch (err) {
      reportBackendError('Scanning installed mods', err);
      return null;
    }
  },

  /**
   * Read-only health check of the active load order (game rules: build, dependencies, order,
   * incompatibilities). Throws on backend failure so callers can show it.
   */
  getModHealth: async (paths: StudioPathsUI, active: string[], quick = false, buildVersion: string | null = null): Promise<ModHealth> => {
    // quick: in well under a second, the slow file-reading findings taken from the last full check.
    return await invoke<ModHealth>('get_mod_health_cmd', { paths, active, quick, buildVersion });
  },

  /** Java mods ZombieBuddy left out of the last game or server session, with the addons that failed without them. */
  zbExclusions: async (userZomboidDir: string, log: 'game' | 'server'): Promise<ExcludedMod[]> => {
    try {
      return await invoke<ExcludedMod[]>('zb_exclusions_cmd', { userZomboidDir, log });
    } catch {
      return [];
    }
  },

  /** What a full check depends on, read without opening mod files: says whether checking again would find anything new. */
  healthInputs: async (paths: StudioPathsUI, active: string[]): Promise<HealthInputs> => {
    return await invoke<HealthInputs>("health_inputs_cmd", { paths, active });
  },

  /** Project Zomboid mods on Nexus Mods (public API). Throws on failure. */
  nexusSearch: async (query: string, category: string | null, sort: NexusSort, offset: number, count: number): Promise<NexusSearchResult> => {
    return await cached(`nexus:search:${sort}:${category ?? ''}:${offset}:${count}:${query}`, () =>
      invoke<NexusSearchResult>('nexus_search_cmd', { query: query || null, category: category || null, sort, offset, count })
    );
  },

  /** Project Zomboid categories on Nexus with mod counts. Throws on failure. */
  nexusCategories: async (): Promise<NexusCategory[]> => {
    return await cached('nexus:categories', () => invoke<NexusCategory[]>('nexus_categories_cmd'));
  },

  /** Description, requirements and files of one Nexus mod. Throws on failure. */
  nexusModDetails: async (modId: number): Promise<NexusModDetails> => {
    return await cached(`nexus:mod:${modId}`, () => invoke<NexusModDetails>('nexus_mod_details_cmd', { modId }));
  },

  /** Full description, screenshots and required items of one Workshop item (no key). Throws on failure. */
  workshopItemDetails: async (id: string): Promise<WorkshopItemDetails> => {
    return await cached(`workshop:item:${id}`, () => invoke<WorkshopItemDetails>('workshop_item_details_cmd', { id }));
  },

  /** One page of a Workshop item's public comments, newest first (start 0 = newest). Throws on failure. */
  workshopComments: async (id: string, start: number, count: number): Promise<WorkshopComments> => {
    return await cached(`workshop:comments:${id}:${start}:${count}`, () => invoke<WorkshopComments>('workshop_comments_cmd', { id, start, count }));
  },

  /**
   * Installs the mod(s) in a downloaded .zip or an extracted folder into Zomboid/mods.
   * Rejects with a message starting with INSTALL_CONFLICT: (JSON {existing_folders}) when
   * folders already exist and replaceExisting is false.
   */
  /** Forgets cached Workshop/Nexus answers (after installing, or on a manual refresh). */
  clearRemoteCache,
  /** Warms a cache key in the background. */
  prefetch,

  installMods: async (source: string, paths: StudioPathsUI, replaceExisting: boolean, origin?: ModOrigin): Promise<InstallResult> => {
    return await invoke<InstallResult>('install_mods_cmd', { source, paths, replaceExisting, origin: origin ?? null });
  },

  /** Steam Workshop details for item ids (no key needed). Throws on failure. */
  workshopDetails: async (ids: string[]): Promise<WorkshopItem[]> => {
    return await cached(`workshop:details:${[...ids].sort().join(',')}`, () => invoke<WorkshopItem[]>('workshop_details_cmd', { ids }));
  },

  /** Copies a mod the installed build won't load into Zomboid/mods and adapts it. Throws with the reason. */
  makeCompatibleCopy: async (paths: StudioPathsUI, modId: string, replaceExisting: boolean): Promise<CompatResult> => {
    return await invoke<CompatResult>('make_compatible_copy_cmd', { paths, modId, replaceExisting });
  },
  compatRequirePreview: async (paths: StudioPathsUI, modId: string): Promise<string[]> => await invoke<string[]>('compat_require_preview_cmd', { paths, modId }),

  /** Merges the given conflicting files into the active patch package (safe cases only). Throws with the reason. */
  autoMergeConflicts: async (paths: StudioPathsUI, relativePaths: string[]): Promise<AutoMergeResult> => {
    return await invoke<AutoMergeResult>('auto_merge_conflicts_cmd', { paths, relativePaths });
  },

  /** Removes a compatible copy (moved to Zomboid/PZModStudio_Backups/mods). */
  removeCompatibleCopy: async (paths: StudioPathsUI, folder: string): Promise<void> => {
    await invoke('remove_compatible_copy_cmd', { paths, folder });
  },
  /** ZombieBuddy's list of Java mods over the game's menu: hidden unless `show`; `apply` false only reads. */
  zbWatermark: async (paths: StudioPathsUI, show: boolean, apply: boolean): Promise<{ known: boolean; opacity: number | null; changed: boolean; players_own: boolean }> =>
    invoke('zb_watermark_cmd', { paths, show, apply }),
  /** A note for the author of a mod the Studio keeps a compatible copy of (English, to paste in the Workshop comments). */
  compatAuthorSuggestion: async (paths: StudioPathsUI, modId: string): Promise<string> => invoke<string>('compat_author_suggestion_cmd', { paths, modId }),
  /** Takes a mod that is only a folder in Zomboid/mods out of it (moved to the backups folder); returns where it went. */
  removeLocalMod: async (paths: StudioPathsUI, modId: string): Promise<string> => invoke<string>('remove_local_mod_cmd', { paths, modId }),
  /** The multiplayer test on this PC: server and games, memory, CPU, folders, logs, states. */
  mpTestStatus: async (paths: StudioPathsUI): Promise<MpTestStatus> => invoke<MpTestStatus>('mp_test_status_cmd', { paths }),
  /** Gets the second player's Zomboid folder ready for this server (its mods copied or linked). */
  mpTestPrepare: async (paths: StudioPathsUI, server: string): Promise<MpTestPrepareReport> => invoke<MpTestPrepareReport>('mp_test_prepare_cmd', { paths, server }),
  /** Each mod "Get player 2 ready" copies or links, as it starts on it, and once at the end. */
  listenMpTestPrepareProgress: async (callback: (p: MpTestPrepareProgress) => void): Promise<UnlistenFn> =>
    listen<MpTestPrepareProgress>('mp-test-prepare-progress', (event) => callback(event.payload)),
  /** Starts the server without Steam, then the games once it has started. */
  mpTestStart: async (paths: StudioPathsUI, server: string, memoryGb: number, players: number, automation: MpAutomation, adminPassword?: string): Promise<number> =>
    invoke<number>('mp_test_start_cmd', { paths, server, memoryGb, players, automation, adminPassword: adminPassword || null }),
  /** Closes the games and stops the server (it saves). */
  mpTestStop: async (paths: StudioPathsUI): Promise<number[]> => invoke<number[]>('mp_test_stop_cmd', { paths }),
  /** Whether player 2's folder has what the server needs. */
  mpTestSecondCheck: async (paths: StudioPathsUI, server: string): Promise<MpSecondCheck> => invoke<MpSecondCheck>('mp_test_second_check_cmd', { paths, server }),
  /** What getting player 2 ready would make and take, measured, and the places the test uses. */
  mpTestSecondPlan: async (paths: StudioPathsUI, server: string): Promise<MpSecondPlan> => invoke<MpSecondPlan>('mp_test_second_plan_cmd', { paths, server }),
  /** Opens the folder of one place of the test, by key. */
  mpTestOpenPlace: async (paths: StudioPathsUI, server: string, key: string): Promise<void> => {
    try {
      await invoke('mp_test_open_place_cmd', { paths, server, key });
    } catch (err) {
      reportBackendError('Opening the folder', err);
    }
  },
  /** Starts one game of the running test again (1 or 2). */
  mpTestRestart: async (paths: StudioPathsUI, slot: number): Promise<number> => invoke<number>('mp_test_restart_cmd', { paths, slot }),
  /** The last lines of player 2's console (Zomboid2/console.txt). */
  mpTestPlayer2Log: async (paths: StudioPathsUI, lines = 1500, player = 2): Promise<string[]> => invoke<string[]>('mp_test_player2_log_cmd', { paths, lines, player }),
  /** Opens a test process's Zomboid folder or log (pid 0: the second player's folder). */
  mpTestOpen: async (paths: StudioPathsUI, pid: number, log: boolean): Promise<void> => invoke('mp_test_open_cmd', { paths, pid, log }),
  /** Lets the Studio keep a copy of a Workshop mod made by hand in Zomboid/mods (writes its marker). */
  adoptWorkshopCopy: async (paths: StudioPathsUI, folder: string): Promise<void> => {
    await invoke('adopt_workshop_copy_cmd', { paths, folder });
  },
  /** Copies a Workshop mod into Zomboid/mods again, over the Studio's outgrown copy. */
  recopyWorkshop: async (paths: StudioPathsUI, modId: string): Promise<string[]> => {
    return await invoke<string[]>('recopy_workshop_cmd', { paths, modId });
  },

  /** Keeps a copy of the mod as installed today, under Zomboid/PZModStudio_Snapshots. */
  keepModVersion: async (paths: StudioPathsUI, modId: string): Promise<KeptVersion> => {
    try {
      return await invoke<KeptVersion>('keep_mod_version_cmd', { paths, modId });
    } catch (err) {
      reportBackendError('Keeping a copy of the mod', err);
      throw err;
    }
  },

  /** The Studio's mod index as the app carries it, less the issues this player dismissed; null on failure. */
  communityIndex: async (paths: StudioPathsUI): Promise<CommunityIndex | null> => {
    try {
      return await invoke<CommunityIndex>('community_index_cmd', { paths });
    } catch {
      return null;
    }
  },

  /** What this PC learned from its own sessions (sessions read, errors seen in three or more); null on failure. */
  learnedSummary: async (paths: StudioPathsUI): Promise<LearnedSummary | null> => {
    try {
      return await invoke<LearnedSummary>('learned_summary_cmd', { paths });
    } catch {
      return null;
    }
  },

  /** The brain's view of this PC's sessions; null on failure. `active`: the list to judge (default.txt by default). */
  brainOverview: async (paths: StudioPathsUI, active?: string[]): Promise<BrainOverview | null> => {
    try {
      return await invoke<BrainOverview>('brain_overview_cmd', { paths, active: active ?? null });
    } catch {
      return null;
    }
  },

  /** One mod's history on this PC; null on failure. */
  brainModHistory: async (paths: StudioPathsUI, modId: string): Promise<BrainModHistory | null> => {
    try {
      return await invoke<BrainModHistory>('brain_mod_history_cmd', { paths, modId });
    } catch {
      return null;
    }
  },

  /** The warning before launching this list, when its last sessions went badly; null when none (or on failure). */
  commitGuard: async (paths: StudioPathsUI, buildDir: string | null, active: string[], withPeak = true): Promise<CommitCheck | null> => {
    try {
      return await invoke<CommitCheck | null>('commit_guard_cmd', { paths, buildDir, active, withPeak });
    } catch {
      return null;
    }
  },

  brainPrelaunch: async (paths: StudioPathsUI, active: string[]): Promise<BrainPrelaunch | null> => {
    try {
      return await invoke<BrainPrelaunch | null>('brain_prelaunch_cmd', { paths, active });
    } catch {
      return null;
    }
  },

  /** What changed from the last game session before `since` (unix seconds) to the latest; null when none. */
  brainChangesSince: async (paths: StudioPathsUI, since: number): Promise<BrainOnset | null> => {
    try {
      return await invoke<BrainOnset | null>('brain_changes_since_cmd', { paths, since });
    } catch {
      return null;
    }
  },

  /** The mods on in the sessions that went wrong far more than in the others; [] on failure. */
  brainSuspects: async (paths: StudioPathsUI, what: 'any' | 'failed_to_start' | 'crash' = 'any', since?: number | null): Promise<BrainSuspect[]> => {
    try {
      return await invoke<BrainSuspect[]>('brain_suspects_cmd', { paths, what, since: since ?? null });
    } catch {
      return [];
    }
  },

  brainDoubts: async (paths: StudioPathsUI): Promise<BrainDoubt[]> => {
    try {
      return await invoke<BrainDoubt[]>('brain_doubts_cmd', { paths });
    } catch {
      return [];
    }
  },

  /** The moments the player marked in the game (Studio Link), newest first; [] on failure. */
  brainMarks: async (paths: StudioPathsUI): Promise<BrainMarkReport[]> => {
    try {
      return await invoke<BrainMarkReport[]>('brain_marks_cmd', { paths });
    } catch {
      return [];
    }
  },

  /** What the Doctor says first, for the game's main menu card (Studio Link); failures are quiet. */
  writeLinkDoctor: async (paths: StudioPathsUI, lines: [string, string][]): Promise<void> => {
    try {
      await invoke('write_link_doctor_cmd', { paths, lines });
    } catch {
      // the card simply keeps what it had
    }
  },

  linkMarkResolved: async (paths: StudioPathsUI, entry: ResolvedEntry): Promise<void> => {
    await invoke('link_mark_resolved_cmd', { paths, modName: entry.mod, place: entry.place, message: entry.message }).catch(() => undefined);
  },

  brainPeriod: async (paths: StudioPathsUI, since: number): Promise<BrainPeriodReport | null> => {
    try {
      return await invoke<BrainPeriodReport>('brain_period_cmd', { paths, since });
    } catch {
      return null;
    }
  },

  /** Notes a fix Diagnostics applied, so later sessions tell whether it worked (failures are quiet). */
  brainNoteFix: async (paths: StudioPathsUI, modId: string, action: string, code: string, key?: string | null): Promise<void> => {
    try {
      await invoke('brain_note_fix_cmd', { paths, modId, action, code, key: key ?? null });
    } catch {
      // only a memory: the fix itself went on
    }
  },

  /** The Studio's note on a mod (empty removes it); the player's own note is never touched. */
  setStudioNote: async (paths: StudioPathsUI, modId: string, note: string): Promise<ModMeta> => {
    try {
      return await invoke<ModMeta>('set_studio_note_cmd', { paths, modId, note });
    } catch (err) {
      reportBackendError('Saving the Studio note', err);
      throw err;
    }
  },

  /** The MCP server's tools as its tools/list gives them (descriptions in English); empty when it cannot be read. */
  mcpToolList: async (): Promise<{ name: string; description: string }[]> =>
    invoke<{ name: string; description: string }[]>('mcp_tool_list_cmd').catch(() => []),

  /** One of the app's MCP tools for the Doctor's chat: reading ones alone, changing ones with `confirmed`. */
  doctorTool: async <T = unknown>(tool: string, args: Record<string, unknown>, confirmed = false): Promise<T> =>
    invoke<T>('doctor_tool_cmd', { tool, args, confirmed }),

  /** Shows again every known issue this player dismissed; how many. */
  restoreIndexIssues: async (paths: StudioPathsUI): Promise<number> => {
    try {
      return await invoke<number>('restore_index_issues_cmd', { paths });
    } catch (err) {
      reportBackendError('Showing the dismissed issues again', err);
      throw err;
    }
  },

  /** Marks a known issue of the index as no longer happening on this PC (`dismissed: false` brings it back). */
  dismissIndexIssue: async (paths: StudioPathsUI, modId: string, title: string, dismissed = true): Promise<void> => {
    try {
      await invoke('dismiss_index_issue_cmd', { paths, modId, title, dismissed });
    } catch (err) {
      reportBackendError('Marking a known issue', err);
      throw err;
    }
  },

  /** Kick, ban or message the players of a server this Studio runs, over RCON; the server's answer. */
  serverPlayerAction: async (paths: StudioPathsUI, server: string, action: 'kick' | 'ban' | 'message', player: string | null, text: string): Promise<string> => {
    // The players screen shows a failure itself, beside the buttons.
    return await invoke<string>('server_player_action_cmd', { paths, server, action, player, text });
  },

  /** Whether a newer PZ Mod Studio is out (GitHub, once a day while the check is on). */
  appUpdateStatus: async (userZomboidDir: string, force = false): Promise<AppUpdateStatus | null> => {
    try {
      return await invoke<AppUpdateStatus>('app_update_status_cmd', { userZomboidDir, force });
    } catch {
      return null;
    }
  },

  setAppUpdateCheck: async (userZomboidDir: string, enabled: boolean): Promise<AppUpdateStatus> => {
    try {
      return await invoke<AppUpdateStatus>('set_app_update_check_cmd', { userZomboidDir, enabled });
    } catch (err) {
      reportBackendError('Switching the update check', err);
      throw err;
    }
  },

  /** "Not now" on the notice: quiet until the next version. */
  /** Downloads, checks and puts the release `version` in place; the app then restarts itself. */
  selfUpdate: async (version: string): Promise<void> => {
    await invoke('self_update_cmd', { version });
  },
  dismissAppUpdate: async (userZomboidDir: string, version: string): Promise<void> => {
    try {
      await invoke('dismiss_app_update_cmd', { userZomboidDir, version });
    } catch (err) {
      reportBackendError('Hiding the update notice', err);
    }
  },


  /** The player's own load-order rules. */
  listLoadRules: async (paths: StudioPathsUI): Promise<UserRule[]> => {
    try {
      return await invoke<UserRule[]>('list_load_rules_cmd', { paths });
    } catch {
      return [];
    }
  },

  addLoadRule: async (paths: StudioPathsUI, modId: string, after: string, note: string | null): Promise<UserRule[]> => {
    try {
      return await invoke<UserRule[]>('add_load_rule_cmd', { paths, modId, after, note });
    } catch (err) {
      reportBackendError('Adding the load-order rule', err);
      throw err;
    }
  },

  removeLoadRule: async (paths: StudioPathsUI, modId: string, after: string): Promise<UserRule[]> => {
    try {
      return await invoke<UserRule[]>('remove_load_rule_cmd', { paths, modId, after });
    } catch (err) {
      reportBackendError('Removing the load-order rule', err);
      throw err;
    }
  },

  /** What each mod did to the last session's log, from console.txt as it is now. */
  /** Every Lua and script file of a mod checked; throws with the reason. */
  /** The player's own Workshop items (Zomboid/Workshop/<item>). */
  workshopUploads: async (paths: StudioPathsUI): Promise<WorkshopItemMeta[]> => {
    return await invoke<WorkshopItemMeta[]>('workshop_uploads_cmd', { paths });
  },
  workshopUploadSaveMeta: async (paths: StudioPathsUI, folder: string, title: string, description: string, tags: string[], visibility: string): Promise<WorkshopItemMeta> => {
    return await invoke<WorkshopItemMeta>('workshop_upload_save_meta_cmd', { paths, folder, title, description, tags, visibility });
  },
  /** Makes a Workshop item folder for a mod that has none. */
  workshopUploadPrepare: async (paths: StudioPathsUI, rootDir: string): Promise<WorkshopItemMeta> => {
    return await invoke<WorkshopItemMeta>('workshop_upload_prepare_cmd', { paths, rootDir });
  },
  /** Takes an item folder out of Zomboid/Workshop (to the Recycle Bin). Nothing on Steam changes. */
  workshopUploadRemove: async (paths: StudioPathsUI, folder: string): Promise<void> => {
    return await invoke('workshop_upload_remove_cmd', { paths, folder });
  },
  /** The files an upload would send, with what changed since the last upload from here. */
  workshopGameFolder: async (paths: StudioPathsUI, folder: string, review: string, rightsConfirmed: boolean): Promise<string> =>
    invoke('workshop_game_folder_cmd', { paths, folder, review, rightsConfirmed }),
  workshopUploadPreview: async (paths: StudioPathsUI, folder: string): Promise<UploadPreview> => {
    return await invoke<UploadPreview>('workshop_upload_preview_cmd', { paths, folder });
  },
  /** Publishes the item through the running Steam client (minutes for a big mod). */
  workshopPublish: async (paths: StudioPathsUI, folder: string, changeNote: string, review: string, rightsConfirmed: boolean): Promise<PublishOutcome> => {
    return await invoke<PublishOutcome>('workshop_publish_cmd', { paths, folder, changeNote, review, rightsConfirmed });
  },
  listenWorkshopUploadProgress: async (callback: (p: PublishProgress) => void): Promise<UnlistenFn> => {
    return await listen<PublishProgress>('workshop-upload-progress', (event) => callback(event.payload));
  },
  /** The names a mod's Lua calls that the installed build does not have, by file and line. */
  apiLintMod: async (paths: StudioPathsUI, modId: string, rootDir: string): Promise<ModApiReport> => {
    return await invoke<ModApiReport>('api_lint_mod_cmd', { paths, modId, rootDir });
  },
  /** A mod's translation languages: the source language and how much of it each language has. */
  translationDraftsStatus: async (rootDir: string): Promise<DraftStatus> => {
    return await invoke<DraftStatus>('translation_drafts_status_cmd', { rootDir });
  },
  /** Writes the missing keys of those languages, translated from the mod's source language. */
  writeTranslationDrafts: async (rootDir: string, langs: string[]): Promise<DraftReport> => {
    return await invoke<DraftReport>('write_translation_drafts_cmd', { rootDir, langs });
  },
  validateMod: async (paths: StudioPathsUI, rootDir: string): Promise<ModValidation> => {
    try {
      return await invoke<ModValidation>('validate_mod_cmd', { paths, rootDir });
    } catch (err) {
      reportBackendError('Checking the mod', err);
      throw err;
    }
  },

  /** Opens a file at a line in VS Code or the file's own program; resolves to which. */
  openInEditor: async (paths: StudioPathsUI, file: string, line: number | null, col: number | null): Promise<string> => {
    try {
      return await invoke<string>('open_in_editor_cmd', { paths, file, line, col });
    } catch (err) {
      reportBackendError('Opening the file', err);
      throw err;
    }
  },

  /** The multiplayer check of one mod folder; throws with the reason. */
  mpCheckMod: async (paths: StudioPathsUI, rootDir: string): Promise<MpReport> => {
    try {
      return await invoke<MpReport>('mp_check_mod_cmd', { paths, rootDir });
    } catch (err) {
      reportBackendError('Checking the mod for multiplayer', err);
      throw err;
    }
  },

  /** The multiplayer check of several mods by id (the active list, usually). */
  mpCheckMods: async (paths: StudioPathsUI, modIds: string[]): Promise<MpModReport[]> => {
    try {
      return await invoke<MpModReport[]>('mp_check_mods_cmd', { paths, modIds });
    } catch {
      return [];
    }
  },

  /** What a description says about multiplayer, read as the multiplayer check reads mod.info; null when it says nothing. */
  mpDeclared: async (text: string): Promise<{ declared: 'sp_only' | 'mp_ok'; quote: string } | null> => {
    const r = await invoke<['sp_only' | 'mp_ok', string] | null>('mp_declared_cmd', { text });
    return r ? { declared: r[0], quote: r[1] } : null;
  },

  /** TileZed and WorldEd, looked for in the named folder and the usual places. */
  mapTools: async (configured: string[]): Promise<MapTools> => {
    try {
      return await invoke<MapTools>('map_tools_cmd', { configured });
    } catch {
      return { tilezed: null, worlded: null, searched: [] };
    }
  },

  launchMapTool: async (exe: string): Promise<void> => {
    try {
      await invoke('launch_map_tool_cmd', { exe });
    } catch (err) {
      reportBackendError('Starting the map tool', err);
      throw err;
    }
  },

  /** Makes a new mod under Zomboid/mods; throws with the reason. */
  createMod: async (userZomboidDir: string, newMod: NewMod): Promise<CreatedMod> => {
    try {
      return await invoke<CreatedMod>('create_mod_cmd', { userZomboidDir, newMod });
    } catch (err) {
      reportBackendError('Making the mod', err);
      throw err;
    }
  },

  /** Watches a mod's folder: each Lua file saved is checked and reloaded in the running game. */
  devWatchStart: async (paths: StudioPathsUI, rootDir: string): Promise<boolean> => {
    try {
      await invoke('dev_watch_start_cmd', { paths, rootDir });
      return true;
    } catch (err) {
      reportBackendError('Watching the mod', err);
      return false;
    }
  },

  devWatchStop: async (paths: StudioPathsUI): Promise<void> => {
    try {
      await invoke('dev_watch_stop_cmd', { paths });
    } catch {
      // Nothing to stop.
    }
  },

  /** Every Lua file of the mod, reloaded now; the stages come as `dev-reload` events. */
  devReloadAll: async (paths: StudioPathsUI, rootDir: string): Promise<void> => {
    try {
      await invoke('dev_reload_all_cmd', { paths, rootDir });
    } catch (err) {
      reportBackendError('Reloading Lua in the game', err);
    }
  },

  listenDevReload: async (callback: (e: DevReloadEvent) => void): Promise<UnlistenFn> => {
    return await listen<DevReloadEvent>('dev-reload', (event) => callback(event.payload));
  },

  /** The game's pid when ProjectZomboid64.exe is running, else null. */
  gameStatus: async (): Promise<number | null> => {
    try {
      return await invoke<number | null>('game_status_cmd');
    } catch {
      return null;
    }
  },

  /** The player's lists of mods, Favorites first. */
  modLists: async (userZomboidDir: string): Promise<ModList[]> => {
    try {
      return await invoke<ModList[]>('mod_lists_cmd', { userZomboidDir });
    } catch {
      return [];
    }
  },

  createModList: async (userZomboidDir: string, name: string): Promise<ModList> => {
    try {
      return await invoke<ModList>('create_mod_list_cmd', { userZomboidDir, name });
    } catch (err) {
      reportBackendError('Making a list', err);
      throw err;
    }
  },

  renameModList: async (userZomboidDir: string, listId: string, name: string): Promise<ModList> => {
    try {
      return await invoke<ModList>('rename_mod_list_cmd', { userZomboidDir, listId, name });
    } catch (err) {
      reportBackendError('Renaming a list', err);
      throw err;
    }
  },

  deleteModList: async (userZomboidDir: string, listId: string): Promise<ModList[]> => {
    try {
      return await invoke<ModList[]>('delete_mod_list_cmd', { userZomboidDir, listId });
    } catch (err) {
      reportBackendError('Deleting a list', err);
      throw err;
    }
  },

  addToModList: async (userZomboidDir: string, listId: string, item: ModListItem): Promise<ModList> => {
    try {
      return await invoke<ModList>('add_to_mod_list_cmd', { userZomboidDir, listId, item });
    } catch (err) {
      reportBackendError('Adding to a list', err);
      throw err;
    }
  },

  removeFromModList: async (userZomboidDir: string, listId: string, key: string): Promise<ModList> => {
    try {
      return await invoke<ModList>('remove_from_mod_list_cmd', { userZomboidDir, listId, key });
    } catch (err) {
      reportBackendError('Taking out of a list', err);
      throw err;
    }
  },

  /**
   * Favorites and the game's own stars made one list: a star put or taken off on either side is
   * the same on the other. Returns every list, as mod_lists_cmd.
   */
  syncGameFavourites: async (userZomboidDir: string, installed: { mod_id: string; workshop_id: string | null; name: string }[]): Promise<ModList[] | null> => {
    try {
      return await invoke<ModList[]>('sync_game_favourites_cmd', { userZomboidDir, installed });
    } catch {
      // Tried again on the next round; the app's own stars are untouched.
      return null;
    }
  },

  /** How long each mod's files took to load in the last session (the game's DebugLog); empty when there is none. */
  modLoadTimes: async (paths: StudioPathsUI): Promise<LoadTimes> => {
    try {
      return await invoke<LoadTimes>('mod_load_times_cmd', { paths });
    } catch {
      return { log_file: null, session: null, mods: [] };
    }
  },

  /** The memory the game may use, the PC's, and what the Studio suggests. */
  gameMemory: async (paths: StudioPathsUI): Promise<GameMemory | null> => {
    try {
      return await invoke<GameMemory>('game_memory_cmd', { paths });
    } catch {
      return null;
    }
  },

  /** Gives the game this much memory (MB) from its next start. Throws with the reason. */
  setGameMemory: async (paths: StudioPathsUI, mb: number): Promise<GameMemory> => {
    return await invoke<GameMemory>('set_game_memory_cmd', { paths, mb });
  },

  /** The game's last starts, stage by stage, newest first. */
  bootHistory: async (paths: StudioPathsUI): Promise<BootTimes[]> => {
    try {
      return await invoke<BootTimes[]>('boot_history_cmd', { paths });
    } catch {
      return [];
    }
  },

  /** Whether the in-game profiler is on and what it measured last. */
  /** Frame times and per-mod Lua costs of the session, from Smooth Frames' console lines; null without them. */
  smoothFrames: async (paths: StudioPathsUI): Promise<SmoothFramesReport | null> => {
    try {
      return await invoke<SmoothFramesReport | null>('smooth_frames_cmd', { paths });
    } catch {
      return null;
    }
  },

  profilerStatus: async (paths: StudioPathsUI): Promise<ProfilerStatus> => {
    try {
      return await invoke<ProfilerStatus>('profiler_status_cmd', { paths });
    } catch {
      return { on: false, saves: [], report: null };
    }
  },

  /** The game as it runs now, with the last minutes; null when it cannot be read. */
  gameLive: async (paths: StudioPathsUI): Promise<LiveSnapshot | null> => {
    try {
      return await invoke<LiveSnapshot>('game_live_cmd', { paths });
    } catch {
      return null;
    }
  },

  /** Puts the profiler first in the mod list (and the last save's), or takes it out. */
  setProfiler: async (paths: StudioPathsUI, on: boolean): Promise<ProfilerStatus> => {
    try {
      return await invoke<ProfilerStatus>('profiler_set_cmd', { paths, on });
    } catch (e) {
      reportBackendError('Switching the in-game profiler', e);
      throw e;
    }
  },

  modErrorStats: async (paths: StudioPathsUI): Promise<ModErrorStat[]> => {
    try {
      return await invoke<ModErrorStat[]>('mod_error_stats_cmd', { paths });
    } catch {
      return [];
    }
  },

  /**
   * Mod Health's warnings for the Studio Link mod, which marks those mods in the game's Mods
   * screen: [severity, mod id, text in the player's language] each.
   */
  /** Each mod's origin, library flag and tags for the game's Mods screen filters. */
  writeLinkMods: async (paths: StudioPathsUI, text: string): Promise<void> => {
    try {
      await invoke('write_link_mods_cmd', { paths, text });
    } catch {
      // The game's extra filters are a convenience; the app has them all.
    }
  },
  /** Mod Health's warnings for the Link: severity, mod id, text, issue code (read since Link 1.19.2). */
  writeLinkHealth: async (paths: StudioPathsUI, lines: [string, string, string, string][]): Promise<void> => {
    try {
      await invoke('write_link_health_cmd', { paths, lines });
    } catch {
      // The marks are a convenience; the Mod List says the same.
    }
  },

  /** The active profile was just played: the Studio notes the installed build on it. */
  markProfilePlayed: async (userZomboidDir: string, instanceId: string): Promise<string | null> => {
    try {
      return await invoke<string | null>('mark_profile_played_cmd', { userZomboidDir, instanceId });
    } catch {
      return null;
    }
  },

  listKeptVersions: async (paths: StudioPathsUI): Promise<KeptVersion[]> => {
    try {
      return await invoke<KeptVersion[]>('list_kept_versions_cmd', { paths });
    } catch {
      return [];
    }
  },

  /** Puts a kept version back as a local copy in Zomboid/mods that wins over the Workshop one. */
  restoreKeptVersion: async (paths: StudioPathsUI, path: string): Promise<KeptVersion> => {
    try {
      return await invoke<KeptVersion>('restore_kept_version_cmd', { paths, path });
    } catch (err) {
      reportBackendError('Putting the kept version back', err);
      throw err;
    }
  },

  deleteKeptVersion: async (paths: StudioPathsUI, path: string): Promise<void> => {
    try {
      await invoke('delete_kept_version_cmd', { paths, path });
    } catch (err) {
      reportBackendError('Deleting the kept version', err);
      throw err;
    }
  },

  /** The kept version in use as a local copy goes to the backups; the game reads the Workshop one again. */
  backToWorkshopVersion: async (paths: StudioPathsUI, modId: string): Promise<string> => {
    try {
      return await invoke<string>('back_to_workshop_version_cmd', { paths, modId });
    } catch (err) {
      reportBackendError('Going back to the Workshop version', err);
      throw err;
    }
  },

  keptVersionsSummary: async (paths: StudioPathsUI): Promise<KeptVersionsSummary | null> => {
    try {
      return await invoke<KeptVersionsSummary>('kept_versions_summary_cmd', { paths });
    } catch {
      return null;
    }
  },

  /** About how much the first round would keep, in bytes (0 when it cannot tell). */
  keptVersionsEstimate: async (paths: StudioPathsUI): Promise<number> => {
    try {
      return await invoke<number>('kept_versions_estimate_cmd', { paths });
    } catch {
      return 0;
    }
  },

  setKeptVersionsSettings: async (paths: StudioPathsUI, enabled: boolean, capBytes: number): Promise<KeptVersionsSummary> => {
    try {
      return await invoke<KeptVersionsSummary>('set_kept_versions_settings_cmd', { paths, enabled, capBytes });
    } catch (err) {
      reportBackendError('Saving the kept-versions settings', err);
      throw err;
    }
  },

  /** Moves the kept versions to another folder: copied, checked, then the old folder removed. */
  setKeptVersionsFolder: async (paths: StudioPathsUI, folder: string): Promise<KeptVersionsMoved> => {
    try {
      return await invoke<KeptVersionsMoved>('set_kept_versions_folder_cmd', { paths, folder });
    } catch (err) {
      reportBackendError('Moving the kept versions', err);
      throw err;
    }
  },

  /** A round of keeping now: the installed version of every used Workshop mod. */
  keptVersionsRound: async (paths: StudioPathsUI): Promise<KeptVersionsSummary> => {
    try {
      return await invoke<KeptVersionsSummary>('kept_versions_round_cmd', { paths });
    } catch (err) {
      reportBackendError('Keeping versions', err);
      throw err;
    }
  },

  /** Asks Steam for its server list; servers arrive through listenPublicServers while they
   * answer. Resolves with how many were found. */
  publicServers: async (): Promise<number> => {
    return await invoke<number>('public_servers_cmd');
  },

  listenScanProgress: async (callback: (tick: ScanTick) => void): Promise<UnlistenFn> => {
    return await listen<ScanTick>('scan-progress', (e) => callback(e.payload));
  },

  listenPublicServers: async (callback: (batch: PublicServer[]) => void): Promise<UnlistenFn> => {
    return await listen<PublicServer[]>('public-servers', (e) => callback(e.payload));
  },

  stopServerSearch: async (): Promise<void> => {
    await invoke('stop_server_search_cmd');
  },

  /** Asks one server about itself. Throws with the reason when it does not answer. */
  serverRules: async (address: string): Promise<ServerRules> => {
    return await invoke<ServerRules>('server_rules_cmd', { address });
  },

  savedServers: async (paths: StudioPathsUI): Promise<SavedServer[]> => {
    try {
      return await invoke<SavedServer[]>('saved_servers_cmd', { paths });
    } catch (err) {
      reportBackendError('Reading your servers', err);
      return [];
    }
  },

  /** `password`: null leaves the kept one, '' forgets it. */
  saveServer: async (paths: StudioPathsUI, server: SavedServer, password: string | null): Promise<SavedServer[]> => {
    return await invoke<SavedServer[]>('save_server_cmd', { paths, server, password });
  },

  forgetServer: async (paths: StudioPathsUI, address: string): Promise<SavedServer[]> => {
    return await invoke<SavedServer[]>('forget_server_cmd', { paths, address });
  },

  /** Starts the game joining this server. Throws when the game is already running. */
  /** Keeps the profile just made from a server with it, for its pane to say so. */
  setServerMadeProfile: async (paths: StudioPathsUI, address: string, name: string, profileId: string): Promise<SavedServer[]> => {
    try {
      return await invoke<SavedServer[]>('set_server_made_profile_cmd', { paths, address, name, profileId });
    } catch {
      return [];
    }
  },

  /** testMode: the launcher's mode (Custom launch); none is the plain game. */
  joinServer: async (paths: StudioPathsUI, address: string, name: string, password: string | null, username: string | null, testMode?: GameLaunchMode): Promise<number> => {
    return await invoke<number>('join_server_cmd', { paths, address, name, password, username, testMode: testMode ?? null });
  },
  /** The save the next launch loads (the Studio Link loads it at the main menu); null clears it. */
  setLaunchSave: async (paths: StudioPathsUI, save: string | null): Promise<void> => {
    await invoke('set_launch_save_cmd', { paths, save });
  },

  /** Which Mods screen the game uses when another mod manager is on: [choice, that manager]. */
  linkScreenChoice: async (paths: StudioPathsUI): Promise<[string, string]> => {
    try {
      return await invoke<[string, string]>('link_screen_choice_cmd', { paths });
    } catch {
      return ['ask', ''];
    }
  },

  setLinkScreenChoice: async (paths: StudioPathsUI, screen: 'ask' | 'studio' | 'other'): Promise<void> => {
    try {
      await invoke('set_link_screen_choice_cmd', { paths, screen });
    } catch (err) {
      reportBackendError('Saving the Mods screen choice', err);
    }
  },

  /** The player's notes on mods and groups of mods (the game's Link shows them too). */
  /** Throws while the file cannot be read (a write in progress, the folder not there yet): an
   *  empty answer would wipe the notes and groups on screen. */
  modMeta: async (paths: StudioPathsUI): Promise<ModMeta> => invoke<ModMeta>('mod_meta_cmd', { paths }),
  setModNote: async (paths: StudioPathsUI, modId: string, note: string): Promise<ModMeta> => {
    return await invoke<ModMeta>('set_mod_note_cmd', { paths, modId, note });
  },
  setInModGroup: async (paths: StudioPathsUI, group: string, modIds: string[], inside: boolean): Promise<ModMeta> => {
    return await invoke<ModMeta>('set_in_mod_group_cmd', { paths, group, modIds, inside });
  },
  renameModGroup: async (paths: StudioPathsUI, from: string, to: string): Promise<ModMeta> => {
    return await invoke<ModMeta>('rename_mod_group_cmd', { paths, from, to });
  },
  setModGroupNote: async (paths: StudioPathsUI, name: string, note: string): Promise<ModMeta> => {
    return await invoke<ModMeta>('set_mod_group_note_cmd', { paths, name, note });
  },
  deleteModGroup: async (paths: StudioPathsUI, name: string): Promise<ModMeta> => {
    return await invoke<ModMeta>('delete_mod_group_cmd', { paths, name });
  },
  /** Hides mods from the active profile's Mod List, or shows them again (they stay on). */
  setModsHidden: async (paths: StudioPathsUI, modIds: string[], hidden: boolean): Promise<ModMeta> => {
    return await invoke<ModMeta>('set_mods_hidden_cmd', { paths, modIds, hidden });
  },
  /** Hides a group (its mods with it) from the Mod List, or shows it again. */
  setModGroupHidden: async (paths: StudioPathsUI, name: string, hidden: boolean): Promise<ModMeta> => {
    return await invoke<ModMeta>('set_mod_group_hidden_cmd', { paths, name, hidden });
  },
  /** Gives a group the picture at `source` (copied into the media folder's pictures/groups, up to 5 MB; the file picked is only read). Throws with the reason. */
  setModGroupImage: async (paths: StudioPathsUI, name: string, source: string): Promise<ModMeta> => {
    return await invoke<ModMeta>('set_mod_group_image_cmd', { paths, name, source });
  },
  clearModGroupImage: async (paths: StudioPathsUI, name: string): Promise<ModMeta> => {
    return await invoke<ModMeta>('clear_mod_group_image_cmd', { paths, name });
  },
  /** A group's picture (its `image` file name) as a data URL. Throws with the reason. */
  modGroupImage: async (paths: StudioPathsUI, file: string): Promise<string> => {
    return await invoke<string>('mod_group_image_cmd', { paths, file });
  },
  /** A group's accent colour (a GROUP_COLORS key), or none. */
  setModGroupColor: async (paths: StudioPathsUI, name: string, color: string | null): Promise<ModMeta> => {
    return await invoke<ModMeta>('set_mod_group_color_cmd', { paths, name, color });
  },

  /** How the Studio's window opens and what its close button does. */
  windowPrefs: async (): Promise<WindowPrefs | null> => {
    try {
      return await invoke<WindowPrefs>('window_prefs_cmd');
    } catch {
      return null;
    }
  },

  /** Saves them, with the tray menu's words in the Studio's language. */
  setWindowPrefs: async (prefs: Pick<WindowPrefs, 'remember_window' | 'close_to_tray'>): Promise<void> => {
    await invoke('set_window_prefs_cmd', {
      prefs: { ...prefs, tray_open: i18next.t('settings.trayOpen'), tray_quit: i18next.t('settings.trayQuit'), tray_tip: 'PZ Mod Studio' },
    });
  },

  /** Whether a Steam Web API key is saved (the key is never returned). */
  /** Mod texts (Steam BBCode) in `target` ("es"); each text goes out once, then comes from disk. */
  translateTexts: async (texts: string[], target: string): Promise<Translation> => {
    return await invoke<Translation>('translate_texts_cmd', { texts, target });
  },
  deeplKeyStatus: async (): Promise<boolean> => {
    try {
      return await invoke<boolean>('deepl_key_status_cmd');
    } catch {
      return false;
    }
  },
  /** Checks the key with DeepL and keeps it in Windows Credential Manager. */
  setDeeplKey: async (key: string): Promise<void> => {
    await invoke('set_deepl_key_cmd', { key });
  },
  deleteDeeplKey: async (): Promise<void> => {
    await invoke('delete_deepl_key_cmd');
  },
  /** How many translations are kept on disk, and how big they are. */
  translationCacheInfo: async (): Promise<{ count: number; bytes: number }> => {
    try {
      return await invoke<{ count: number; bytes: number }>('translation_cache_info_cmd');
    } catch {
      return { count: 0, bytes: 0 };
    }
  },
  /** Deletes every kept translation; returns how many went. */
  clearTranslationCache: async (): Promise<number> => {
    return await invoke<number>('clear_translation_cache_cmd');
  },

  steamKeyStatus: async (): Promise<boolean> => {
    return await invoke<boolean>('steam_key_status_cmd');
  },

  /** Verifies and saves the key in Windows Credential Manager. Throws with the reason on failure. */
  setSteamKey: async (key: string): Promise<void> => {
    await invoke('set_steam_key_cmd', { key });
  },

  deleteSteamKey: async (): Promise<void> => {
    await invoke('delete_steam_key_cmd');
  },


  /** Workshop search with the saved key. Throws on failure (no key, rejected key, offline). */
  workshopSearch: async (query: WorkshopBrowseQuery, viaSteam = false): Promise<WorkshopSearchResult> => {
    return await cached(TauriService.workshopSearchKey(query) + (viaSteam ? ':steam' : ''), () =>
      invoke<WorkshopSearchResult>('workshop_search_cmd', {
        query: { perPage: 30, ...query, text: query.text || null, category: query.category || null, build: query.build || null },
        viaSteam,
      })
    );
  },

  /** The cache key for a search, so a page can be warmed before the user asks for it. */
  workshopSearchKey: (q: WorkshopBrowseQuery): string =>
    `workshop:search:${q.collections ? 'c' : 'm'}:${q.sort ?? ''}:${q.days ?? ''}:${q.build ?? ''}:${q.category ?? ''}:${q.page}:${q.text ?? ''}${q.perPage && q.perPage !== 30 ? `:n${q.perPage}` : ''}`,

  /**
   * Subscribes or unsubscribes through the Steam client that is already signed in (no API key).
   * Steam downloads or removes the files itself. Throws with the reason.
   */
  /** What subscribing to these items needs too: their "Required items", all the way down. */
  workshopRequirements: async (ids: string[]): Promise<RequiredChain | null> => {
    try {
      return await invoke<RequiredChain>('workshop_requirements_cmd', { ids });
    } catch (err) {
      reportBackendError('Reading what the mod needs', err);
      return { items: [], cut_short: false, asked: [], unread: ids, read_errors: { [ids[0]]: String(err) } };
    }
  },

  /** `origin`: why the app queues these (the Downloads page says it on each row); give it when subscribing. */
  workshopSubscribe: async (paths: StudioPathsUI, ids: string[], subscribe: boolean, origin?: DownloadOrigin, requiredBy?: Record<string, string[]>): Promise<SubscribeOutcome> => {
    // The Workshop's own data (titles, descriptions, collections) does not change when you
    // subscribe, and whether you have a mod comes from the disk, not from here. Keeping what was
    // cached makes Back instant; clearing it made every Back ask Steam again, and a refused or
    // slow answer then read as "no connection".
    return await invoke<SubscribeOutcome>('workshop_subscribe_cmd', { paths, ids, subscribe, origin: origin ?? null, requiredBy: requiredBy ?? null });
  },

  /** Whether subscribing from here works right now (Steam running and signed in). */
  steamClientReady: async (paths: StudioPathsUI): Promise<boolean> => {
    try {
      return await invoke<boolean>('steam_client_ready_cmd', { paths });
    } catch {
      return false;
    }
  },

  /** What Steam is downloading for the game right now; null when it cannot be read. */
  steamDownloads: async (paths: StudioPathsUI): Promise<SteamDownloads | null> => {
    try {
      return await invoke<SteamDownloads>('steam_downloads_cmd', { paths });
    } catch {
      return null;
    }
  },

  /** The Downloads page: every Workshop item waiting, downloading or finished lately; null when it cannot be read. */
  downloadsView: async (paths: StudioPathsUI): Promise<DownloadsView | null> => {
    try {
      return await invoke<DownloadsView>('downloads_view_cmd', { paths });
    } catch {
      return null;
    }
  },

  /** Asks Steam to download these before the rest; the ids Steam took. Throws with the reason. */
  downloadsNext: async (paths: StudioPathsUI, ids: string[]): Promise<string[]> => {
    return await invoke<string[]>('downloads_next_cmd', { paths, ids });
  },

  /** Takes rows off the Downloads page (Steam untouched): these, or every finished one. */
  downloadsHide: async (paths: StudioPathsUI, ids: string[] | null): Promise<void> => {
    await invoke('downloads_hide_cmd', { paths, ids });
  },

  /** A mod's own poster/icon on disk, as a data URL the webview can show. Throws with the reason. */
  readModImage: async (paths: StudioPathsUI, path: string): Promise<string> => {
    return await invoke<string>('read_mod_image_cmd', { paths, path });
  },

  /** Looks up pasted Workshop links / ids / a collection link. Throws on failure. */
  workshopLookup: async (input: string): Promise<WorkshopLookup> => {
    // Pasted text is looked up fresh; only the two helpers below are cached.
    return await invoke<WorkshopLookup>('workshop_lookup_cmd', { input });
  },

  /**
   * Game-exact load-order sort: moves only what require/loadModAfter/loadModBefore force,
   * keeps everything else in place, Studio packages last.
   */
  sortLoadOrder: async (paths: StudioPathsUI, order: string[]): Promise<SortResult> => {
    try {
      return await invoke<SortResult>('sort_load_order_cmd', { paths, order });
    } catch (err) {
      reportBackendError('Sorting the load order', err);
      throw err;
    }
  },

  /**
   * Writes active mod load order back to ModListData.ini
   */
  writeModListIni: async (iniPath: string, activeMods: string[]): Promise<void> => {
    try {
      await invoke('write_mod_list_ini_cmd', { iniPath, activeMods });
    } catch (err) {
      reportBackendError('Saving the mod list', err);
      throw err;
    }
  },

  /**
   * Generates the synthetic master patch mod under Zomboid/mods/Z_PZModStudio_MergedPatch
   */
  /**
   * One more file into a package, published in place: everything the package holds is published
   * again with it, and a packaged package stays packaged -- no unpacking, nothing leaves the game.
   */
  publishFileIntoPackage: async (
    paths: StudioPathsUI,
    packageFolderName: string,
    relativePath: string,
    content: string
  ): Promise<MasterPatchResultUI> => {
    try {
      return tellPublishedInstead(
        await invoke<MasterPatchResultUI>('publish_file_into_package_cmd', {
          userZomboidDir: paths.user_zomboid_dir,
          modListIniPath: paths.mod_list_ini_path,
          packageFolderName,
          relativePath,
          content,
        })
      );
    } catch (err) {
      reportBackendError('Publishing the patched file', err);
      throw err;
    }
  },

  generateMasterPatch: async (req: {
    workshop_dir?: string;
    pz_install_dir?: string;
    user_zomboid_dir: string;
    mod_list_ini_path: string;
    merged_files: { relative_path: string; content: string }[];
    package_folder_name?: string;
  }): Promise<MasterPatchResultUI> => {
    try {
      return tellPublishedInstead(await invoke<MasterPatchResultUI>('generate_master_patch_cmd', { req }));
    } catch (err) {
      reportBackendError('Generating the merge package', err);
      throw err;
    }
  },

  /**
   * Safely removes Z_PZModStudio_MergedPatch synthetic patch files from disk
   */
  cleanMasterPatch: async (req: {
    workshop_dir?: string;
    pz_install_dir?: string;
    user_zomboid_dir: string;
    mod_list_ini_path: string;
    merged_files?: { relative_path: string; content: string }[];
    package_folder_name?: string;
  }): Promise<boolean> => {
    try {
      return await invoke<boolean>('clean_master_patch_cmd', {
        req: {
          ...req,
          merged_files: req.merged_files || [],
        },
      });
    } catch (err) {
      reportBackendError('Unpacking the merge package', err);
      return false;
    }
  },

  /**
   * Reads current packaging status and metadata for Z_PZModStudio_MergedPatch
   */
  getMasterPatchStatus: async (userZomboidDir: string, modListIniPath: string, packageFolderName?: string): Promise<MasterPatchStatusInfoUI> => {
    try {
      return await invoke<MasterPatchStatusInfoUI>('get_master_patch_status_cmd', {
        userZomboidDir,
        modListIniPath,
        packageFolderName: packageFolderName || null,
      });
    } catch (err) {
      console.error('Failed to get master patch status:', err);
      return {
        is_packaged: false,
        packaged_mods: [],
        merged_files: [],
        missing_active_mods: [],
      };
    }
  },

  /**
   * Lists all existing merged packages under Zomboid/mods/Z_PZModStudio_*
   */
  listMergedPackages: async (userZomboidDir: string, modListIniPath: string): Promise<MergedPackageInfoUI[]> => {
    try {
      return await invoke<MergedPackageInfoUI[]>('list_merged_packages_cmd', { userZomboidDir, modListIniPath });
    } catch (err) {
      console.error('Failed to list merged packages:', err);
      return [];
    }
  },

  /**
   * Creates a new named merged package (e.g. "Mix Mods" -> Z_PZModStudio_MixMods)
   */
  createMergedPackage: async (userZomboidDir: string, modListIniPath: string, name: string, description?: string): Promise<MergedPackageInfoUI | null> => {
    try {
      return tellListNotWritten(await invoke<MergedPackageInfoUI>('create_merged_package_cmd', { userZomboidDir, modListIniPath, name, description }));
    } catch (err) {
      reportBackendError('Creating the package', err);
      return null;
    }
  },

  /**
   * Renames an existing merged package
   */
  renameMergedPackage: async (userZomboidDir: string, modListIniPath: string, oldFolder: string, newName: string, description?: string): Promise<MergedPackageInfoUI | null> => {
    try {
      return tellListNotWritten(await invoke<MergedPackageInfoUI>('rename_merged_package_cmd', { userZomboidDir, modListIniPath, oldFolder, newName, description }));
    } catch (err) {
      reportBackendError('Renaming the package', err);
      return null;
    }
  },

  /**
   * Toggles a merged package presence (active/hidden) in ModListData.ini / default.txt
   */
  togglePackageInModlist: async (
    userZomboidDir: string,
    modListIniPath: string,
    folderName: string,
    enabled: boolean
  ): Promise<boolean> => {
    try {
      return await invoke<boolean>('toggle_package_in_modlist_cmd', {
        userZomboidDir,
        modListIniPath,
        folderName,
        enabled,
      });
    } catch (err) {
      reportBackendError('Updating the package in the mod list', err);
      return false;
    }
  },


  /**
   * Deletes a merged package: takes it out of the mod list and puts every copy of its folder in the
   * Studio's bin (or the Recycle Bin), never deleted for good. Null when it failed (already shown).
   */
  deleteMergedPackage: async (userZomboidDir: string, modListIniPath: string, folderName: string): Promise<PackageDeleted | null> => {
    try {
      return tellListNotWritten(
        await invoke<PackageDeleted>('delete_merged_package_cmd', {
          userZomboidDir,
          modListIniPath,
          folderName,
        })
      );
    } catch (err) {
      reportBackendError('Deleting the package', err);
      return null;
    }
  },

  saveDraftResolution: async (
    userZomboidDir: string,
    packageFolderName: string,
    relativePath: string,
    resolvedContent: string,
    status: string
  ): Promise<boolean> => {
    try {
      return await invoke<boolean>('save_draft_resolution_cmd', {
        userZomboidDir,
        packageFolderName,
        relativePath,
        resolvedContent,
        status,
      });
    } catch (err) {
      reportBackendError('Saving the draft', err);
      return false;
    }
  },

  clearDraftResolutions: async (
    userZomboidDir: string,
    packageFolderName: string
  ): Promise<boolean> => {
    try {
      return await invoke<boolean>('clear_draft_resolutions_cmd', {
        userZomboidDir,
        packageFolderName,
      });
    } catch (err) {
      reportBackendError('Clearing drafts', err);
      return false;
    }
  },
  exportMergedPackage: async (
    userZomboidDir: string,
    packageFolderName: string,
    targetFilePath: string
  ): Promise<boolean> => {
    try {
      return await invoke<boolean>('export_merged_package_cmd', {
        userZomboidDir,
        packageFolderName,
        targetFilePath,
      });
    } catch (err) {
      reportBackendError('Exporting the package', err);
      throw err;
    }
  },

  importMergedPackage: async (
    userZomboidDir: string,
    modListIniPath: string,
    sourceFilePath: string
  ): Promise<MergedPackageInfoUI> => {
    try {
      return await invoke<MergedPackageInfoUI>('import_merged_package_cmd', {
        userZomboidDir,
        modListIniPath,
        sourceFilePath,
      });
    } catch (err) {
      reportBackendError('Importing the package', err);
      throw err;
    }
  },

  /**
   * Things two or more active mods declare: the same item or recipe in differently named files,
   * which collide nowhere on disk. Asked for separately because it reads every script.
   */
  scriptConflicts: async (paths: StudioPathsUI, active: string[]): Promise<HealthIssue[]> => {
    try {
      return await invoke<HealthIssue[]>('script_conflicts_cmd', { paths, active });
    } catch {
      // Nothing is broken if this cannot be read; the rest of the health check stands on its own.
      return [];
    }
  },

  /** What a link offers, without downloading it. Throws with the reason it cannot be used. */
  resolveUrlInstall: async (url: string): Promise<UrlInstallPlan> => {
    return await invoke<UrlInstallPlan>('resolve_url_install_cmd', { url });
  },

  /** Downloads a link and installs the mod(s) in it. Throws (CONFLICT_PREFIX when folders exist). */
  installFromUrl: async (paths: StudioPathsUI, url: string, replaceExisting: boolean): Promise<InstallResult> => {
    return await invoke<InstallResult>('install_from_url_cmd', { paths, url, replaceExisting });
  },

  /** What the Build 42 shim covers, read from the shim that ships. */
  polyfillSections: async (): Promise<PolyfillSection[]> => {
    try {
      return await invoke<PolyfillSection[]>('polyfill_sections_cmd');
    } catch {
      return [];
    }
  },

  /** The shim's per-mod patches with their switches. */
  shimPatches: async (userZomboidDir: string): Promise<ShimPatch[]> => {
    try {
      return await invoke<ShimPatch[]>('shim_patches_cmd', { userZomboidDir });
    } catch {
      return [];
    }
  },

  /** Switches one per-mod patch; returns how many Studio packages on disk got the switches. */
  setShimPatch: async (userZomboidDir: string, name: string, enabled: boolean): Promise<number> => {
    try {
      return await invoke<number>('set_shim_patch_cmd', { userZomboidDir, name, enabled });
    } catch (err) {
      reportBackendError('Switching a shim patch', err);
      throw err;
    }
  },

  /** Every earlier version of the mod list the Studio kept, newest first. */
  modListHistory: async (paths: StudioPathsUI): Promise<ModListVersion[]> => {
    try {
      return await invoke<ModListVersion[]>('mod_list_history_cmd', { paths });
    } catch {
      // No history is not an error: there may simply be no saved versions yet.
      return [];
    }
  },

  /** Puts one back and returns the mods it switches on. Throws with the reason. */
  restoreModListVersion: async (paths: StudioPathsUI, backupFile: string): Promise<string[]> => {
    return await invoke<string[]>('restore_mod_list_version_cmd', { paths, backupFile });
  },

  /** Every server and sandbox option as the game last listed them, or null before it ever did. */
  serverSettingsSchema: async (paths: StudioPathsUI): Promise<ServerSettingsSchema | null> => {
    return await invoke<ServerSettingsSchema | null>('server_settings_schema_cmd', { paths });
  },

  /** One server's option values (its .ini and _SandboxVars.lua). */
  serverSettingsValues: async (paths: StudioPathsUI, name: string): Promise<ServerSettingsValues> => {
    return await invoke<ServerSettingsValues>('server_settings_values_cmd', { paths, name });
  },

  /** Sets options of one server, both files backed up first. Throws with the reason. */
  serverSettingsWrite: async (paths: StudioPathsUI, name: string, server: Record<string, string>, sandbox: Record<string, string>): Promise<string[]> => {
    return await invoke<string[]>('server_settings_write_cmd', { paths, name, server, sandbox });
  },

  /** The hunt for a culprit mod that the player left running, if there is one. */
  bisectState: async (paths: StudioPathsUI): Promise<BisectSession | null> => {
    try {
      return await invoke<BisectSession | null>('bisect_state_cmd', { paths });
    } catch {
      // A hunt that cannot be read is simply no hunt; the Monitor offers to start one.
      return null;
    }
  },

  bisectEnded: async (paths: StudioPathsUI): Promise<number | null> => {
    try {
      const startedAt = await invoke<string | null>('bisect_ended_cmd', { paths });
      return Number(startedAt) || null;
    } catch {
      return null;
    }
  },

  bisectEstimate: async (mods: ModInfo[]): Promise<HuntEstimate | null> => {
    try {
      return await invoke<HuntEstimate | null>('bisect_estimate_cmd', {
        mods: mods.map((m) => ({ mod_id: m.mod_id, dependencies: m.dependencies ?? [], enabled: m.enabled })),
      });
    } catch {
      return null;
    }
  },

  /** Starts halving the list. The mods switched on now are the suspects. Throws with the reason. */
  bisectStart: async (paths: StudioPathsUI, mods: ModInfo[], options?: { flaky?: boolean; target?: string }): Promise<BisectSession> => {
    return await invoke<BisectSession>('bisect_start_cmd', {
      paths,
      mods: mods.map((m) => ({
        mod_id: m.mod_id,
        dependencies: m.dependencies ?? [],
        enabled: m.enabled,
      })),
      flaky: options?.flaky ?? false,
      target: options?.target?.trim() || null,
    });
  },

  /** Answers the trial and switches the next one on. Throws with the reason. */
  bisectAnswer: async (paths: StudioPathsUI, stillHappens: boolean): Promise<BisectSession> => {
    return await invoke<BisectSession>('bisect_answer_cmd', { paths, stillHappens });
  },

  /** Ends the hunt and puts the player's list back, optionally without one mod. */
  bisectStop: async (paths: StudioPathsUI, switchOff: string | null): Promise<string[]> => {
    return await invoke<string[]>('bisect_stop_cmd', { paths, switchOff });
  },

  /**
   * Spawns isolated sandbox test run
   */
  launchSandbox: async (config: { pz_install_dir: string; user_zomboid_dir: string; test_mode: string }, approvedJavaOnly = false, reviewJava = false): Promise<number> => {
    try {
      return await invoke<number>('launch_sandbox_cmd', { config, approvedJavaOnly, reviewJava });
    } catch (err) {
      reportBackendError('Launching the game', err);
      throw err;
    }
  },

  /**
   * Listens to realtime log streaming events from Rust sandbox
   */
  listenSandboxLogs: async (callback: (payload: SandboxLogPayload) => void): Promise<UnlistenFn> => {
    return await listen<SandboxLogPayload>('sandbox-log', (event) => {
      callback(event.payload);
    });
  },

  /**
   * Listens to translated crash error cards from Rust log watcher
   */
  /**
   * Listens to translated crash error cards from Rust log watcher
   */
  /** The game wrote a fresh console.txt: a new session started, and the last one's cards are stale. */
  listenSandboxSessionStarted: async (callback: () => void): Promise<UnlistenFn> => {
    return await listen('sandbox-session-started', () => callback());
  },

  /** A log besides the game's (the Studio server's, player 2's) was rewritten from the top: its cards are stale. */
  listenLogSessionStarted: async (callback: (log: 'server' | 'player2' | 'prerelease') => void): Promise<UnlistenFn> => {
    return await listen<'server' | 'player2' | 'prerelease'>('sandbox-log-session-started', (event) => callback(event.payload));
  },

  sandboxCardsSoFar: (): Promise<TranslatedErrorCard[]> => invoke<TranslatedErrorCard[]>('sandbox_cards_so_far'),

  sandboxReadLineSoFar: (): Promise<string | null> => invoke<string | null>('sandbox_read_line_so_far'),

  listenSandboxErrorCards: async (callback: (card: TranslatedErrorCard) => void): Promise<UnlistenFn> => {
    return await listen<TranslatedErrorCard>('sandbox-error-card', (event) => {
      callback(event.payload);
    });
  },



  // ==========================================
  // Presets & File Dialogs (.pzpack, .pzmerge)
  // ==========================================
  pickSaveFile: async (defaultName?: string, filterName?: string, filterExt?: string): Promise<string | null> => {
    try {
      return await invoke<string | null>('pick_save_file_cmd', {
        defaultName,
        filterName,
        filterExt,
      });
    } catch (err) {
      return null;
    }
  },

  /** The player's own background picture: copied into the media folder's `backgrounds`; a data URL back. Throws with the reason. */
  appearanceBackgroundSet: (source: string): Promise<string> => invoke<string>('appearance_background_set_cmd', { source }),
  appearanceBackgroundGet: async (): Promise<string | null> => {
    try {
      return await invoke<string | null>('appearance_background_get_cmd');
    } catch {
      return null;
    }
  },
  appearanceBackgroundClear: async (): Promise<void> => {
    try {
      await invoke('appearance_background_clear_cmd');
    } catch {
      // nothing kept
    }
  },

  /** A module tile's own picture, copied into the media folder's `pictures/modules`; the kept file name back. Throws with the reason. */
  moduleTileSet: (id: string, source: string): Promise<string> => invoke<string>('module_tile_set_cmd', { id, source }),
  moduleTileGet: async (id: string): Promise<string | null> => {
    try {
      return await invoke<string | null>('module_tile_get_cmd', { id });
    } catch {
      return null;
    }
  },
  moduleTileClear: async (id: string): Promise<void> => {
    try {
      await invoke('module_tile_clear_cmd', { id });
    } catch {
      // nothing kept
    }
  },
  moduleTilesFolder: async (): Promise<string | null> => {
    try {
      return await invoke<string>('module_tiles_folder_cmd');
    } catch {
      return null;
    }
  },

  /** A window's or a module screen's own picture, copied into the media folder's `pictures/<place>`; the kept file name back. Throws with the reason. */
  lookImageSet: (place: 'windows' | 'screens', key: string, source: string): Promise<string> => invoke<string>('look_image_set_cmd', { place, key, source }),
  lookImageGet: async (place: 'windows' | 'screens', key: string): Promise<string | null> => {
    try {
      return await invoke<string | null>('look_image_get_cmd', { place, key });
    } catch {
      return null;
    }
  },
  lookImageClear: async (place: 'windows' | 'screens', key: string): Promise<void> => {
    try {
      await invoke('look_image_clear_cmd', { place, key });
    } catch {
      // nothing kept
    }
  },
  lookImagesFolder: async (place: 'windows' | 'screens'): Promise<string | null> => {
    try {
      return await invoke<string>('look_images_folder_cmd', { place });
    } catch {
      return null;
    }
  },

  pickOpenFile: async (filterName?: string, filterExt?: string): Promise<string | null> => {
    try {
      return await invoke<string | null>('pick_open_file_cmd', {
        filterName,
        filterExt,
      });
    } catch (err) {
      return null;
    }
  },

  /**
   * One Markdown file describing an error — the log line, the build, the mod, the code — so it
   * can be handed to someone, or to an AI agent, away from this machine. Throws with the reason.
   */
  buildErrorReport: async (
    paths: StudioPathsUI,
    request: {
      rawError: string;
      title: string;
      explanation: string;
      modName?: string | null;
      sourceFile?: string | null;
      logContext: string[];
      /** The card's kind and values: a card with a report of its own (option_text) is written from them. */
      code?: string | null;
      params?: Record<string, string>;
    }
  ): Promise<string> => {
    return await invoke<string>('error_report_cmd', { paths, request });
  },

  /** Writes text where the user chose. Throws with the reason. */
  saveTextFile: async (path: string, contents: string): Promise<void> => {
    await invoke('save_text_file_cmd', { path, contents });
  },

  /** Where this Studio's MCP server is, for the config snippet. */
  mcpServerPath: async (): Promise<string> => {
    try {
      return await invoke<string>('mcp_server_path_cmd');
    } catch {
      return 'pz-mcp-server.exe';
    }
  },

  /** What the game and the Studio server take from the PC now; null when it cannot be read. */
  gameResources: async (paths: StudioPathsUI): Promise<GameResources | null> => {
    try {
      return await invoke<GameResources>('resources_cmd', { paths });
    } catch {
      return null;
    }
  },

  /** Photos of a profile (utils/profileSnapshot): kept, listed, read, deleted; all of them counted or cleared. */
  profileSnapshotSave: async (paths: StudioPathsUI, profileId: string, json: string): Promise<string> => {
    return await invoke<string>('profile_snapshot_save_cmd', { paths, profileId, json });
  },
  profileSnapshotList: async (paths: StudioPathsUI, profileId: string): Promise<{ file: string; taken_at: number; label: string; mods_on: number; findings: number; game_version: string | null }[]> => {
    try {
      return await invoke('profile_snapshot_list_cmd', { paths, profileId });
    } catch {
      return [];
    }
  },
  profileSnapshotRead: async (paths: StudioPathsUI, profileId: string, file: string): Promise<string> => {
    return await invoke<string>('profile_snapshot_read_cmd', { paths, profileId, file });
  },
  profileSnapshotDelete: async (paths: StudioPathsUI, profileId: string, file: string): Promise<void> => {
    await invoke('profile_snapshot_delete_cmd', { paths, profileId, file });
  },
  profileSnapshotInfo: async (paths: StudioPathsUI): Promise<[number, number]> => {
    try {
      return await invoke<[number, number]>('profile_snapshot_info_cmd', { paths });
    } catch {
      return [0, 0];
    }
  },
  profileSnapshotClear: async (paths: StudioPathsUI): Promise<number> => {
    return await invoke<number>('profile_snapshot_clear_cmd', { paths });
  },

  /** Opens player 2's Zomboid folder in Explorer. */
  mpTestOpenSecondDir: async (paths: StudioPathsUI): Promise<void> => {
    try {
      await invoke('mp_test_open_second_dir_cmd', { paths });
    } catch (err) {
      reportBackendError('Opening the folder', err);
    }
  },

  /** Shows a mod's folder in Explorer. Throws with the reason. */
  openModFolder: async (paths: StudioPathsUI, folder: string): Promise<void> => {
    try {
      await invoke('open_mod_folder_cmd', { paths, folder });
    } catch (err) {
      reportBackendError('Opening the folder', err);
    }
  },

  openPackageFolder: async (userZomboidDir: string, packageFolderName: string): Promise<boolean> => {
    try {
      return await invoke<boolean>('open_package_folder_cmd', {
        userZomboidDir,
        packageFolderName,
      });
    } catch (err) {
      console.error('Failed to open package folder in explorer:', err);
      return false;
    }
  },

  openLogsFolder: async (userZomboidDir: string): Promise<boolean> => {
    try {
      return await invoke<boolean>('open_logs_folder_cmd', { userZomboidDir });
    } catch (err) {
      console.error('Failed to open logs folder in explorer:', err);
      return false;
    }
  },

  listAvailableLogFiles: async (userZomboidDir: string): Promise<any[]> => {
    try {
      return await invoke<any[]>('list_available_log_files_cmd', { userZomboidDir });
    } catch (err) {
      console.error('Failed to list available log files:', err);
      return [];
    }
  },

  readLogFile: async (filePath: string, maxLines?: number): Promise<string[]> => {
    try {
      return await invoke<string[]>('read_log_file_cmd', { filePath, maxLines });
    } catch (err) {
      console.error('Failed to read log file:', err);
      return [];
    }
  },

  /**
   * Writes a .pzpack. Each mod's version and the publish time of the copy on disk are filled in
   * by the backend from this install, so the pack records what the list was really tested with.
   */
  shareProfile: async (paths: StudioPathsUI, profileId: string, packagesSelected: string[], sandboxPreset: string | null, includeFixes: boolean, filePath: string) =>
    invoke<void>('share_profile', {paths, profileId, packages: packagesSelected, sandboxPreset, includeFixes, filePath}),
  receiveProfile: async (userZomboidDir: string, bundle: import('../types').ModPreset, trusted: boolean) =>
    invoke<AppInstance>('receive_profile', {userZomboidDir, bundle, trusted}),
  exportPresetFile: async (
    paths: StudioPathsUI,
    preset: any,
    filePath: string,
    sandboxPreset?: string | null,
    includeFixes = false
  ): Promise<any> => {
    return await invoke('export_preset_file', { paths, preset, filePath, includeFixes, sandboxPreset: sandboxPreset ?? null });
  },

  /**
   * For each `require("...") failed`, where that module really is. Answered in one call: the
   * index covers every Lua file of the game and the active mods.
   */
  resolveFailedRequires: async (paths: StudioPathsUI, wanted: string[]): Promise<RequireAnswer[]> => {
    try {
      return await invoke<RequireAnswer[]>('resolve_failed_requires_cmd', { paths, wanted });
    } catch {
      return [];
    }
  },

  /** The text files of one installed mod, to pick one to patch. */
  modFiles: async (paths: StudioPathsUI, modId: string): Promise<ModFile[]> => {
    return await invoke<ModFile[]>('mod_files_cmd', { paths, modId });
  },

  /** Every file of every active mod that `require`s this module; the log does not always say which. */
  activeModsFilesRequiring: async (
    paths: StudioPathsUI,
    module: string
  ): Promise<Array<{ mod_id: string; mod_name: string; file: ModFile }>> => {
    return await invoke('active_mods_files_requiring_cmd', { paths, module });
  },

  /** One file out of a package, published in place: the game reads the mod's own copy again. */
  /** The active package's copies of mod files beside the mod's own: which are out of date. */
  packageFileStates: async (paths: StudioPathsUI, active: string[]): Promise<PackageFileState[]> => {
    try {
      return await invoke<PackageFileState[]>('package_file_states_cmd', { paths, active });
    } catch (err) {
      reportBackendError('Checking the package copies', err);
      return [];
    }
  },

  removeFileFromPackage: async (
    paths: StudioPathsUI,
    packageFolderName: string,
    file: string
  ): Promise<MasterPatchResultUI> => {
    try {
      return await invoke<MasterPatchResultUI>('remove_file_from_package_cmd', {
        userZomboidDir: paths.user_zomboid_dir,
        modListIniPath: paths.mod_list_ini_path,
        packageFolderName,
        file,
      });
    } catch (err) {
      reportBackendError('Removing the file from the package', err);
      throw err;
    }
  },

  /** Opens one mod's file as something the Merger can edit and save into the package. */
  modFileToPatch: async (paths: StudioPathsUI, modId: string, relativePath: string): Promise<VfsConflict> => {
    const raw = await invoke<any>('mod_file_to_patch_cmd', { paths, modId, relativePath });
    return {
      ...raw,
      competing_mods: raw.competing_files.map((f: any) => ({
        mod_id: f.mod_id,
        mod_name: f.mod_name,
        absolute_path: f.absolute_path,
        content: f.content,
      })),
      status: raw.status || 'MANUAL_CONFLICT',
    } as VfsConflict;
  },

  /** The player's own sandbox presets, so one can be put into a pack. */
  sandboxPresets: async (userZomboidDir: string): Promise<SandboxPresetInfo[]> => {
    try {
      return await invoke<SandboxPresetInfo[]>('sandbox_presets_cmd', { userZomboidDir });
    } catch {
      return [];
    }
  },

  /** Saves a pack's sandbox settings, never over one of the player's own. Returns the name. */
  writeSandboxPreset: async (userZomboidDir: string, sandbox: PresetSandbox): Promise<string> => {
    return await invoke<string>('write_sandbox_preset_cmd', { userZomboidDir, sandbox });
  },

  /** Repeats here the fixes a shared list carries (compatible copies, patched jars). */
  applySharedFixes: async (paths: StudioPathsUI, fixes: SharedFix[], confirmed: boolean): Promise<FixOutcome[]> => {
    return await invoke<FixOutcome[]>('apply_shared_fixes_cmd', { paths, fixes, confirmed });
  },

  importPresetFile: async (filePath: string): Promise<any> => {
    return await invoke('import_preset_file', { filePath });
  },

  checkMissingPresetMods: async (preset: any, userZomboidDir: string, workshopDir: string): Promise<any> => {
    return await invoke('check_missing_preset_mods', { preset, userZomboidDir, workshopDir });
  },

  // ==========================================
  // Server Manager & Dedicated Sync
  // ==========================================
  listServerConfigs: async (userZomboidDir: string): Promise<any[]> => {
    return await invoke('list_server_configs', { userZomboidDir });
  },

  /**
   * Writes this mod list into a server's .ini: Mods=, WorkshopItems= and Map=. The Workshop ids
   * and map names come from the installed mods, so the caller does not have to work them out.
   * Returns what was written; throws with the reason.
   */
  syncClientToServer: async (
    paths: StudioPathsUI,
    filePath: string,
    activeModIds: string[]
  ): Promise<ServerLines> => {
    return await invoke<ServerLines>('sync_client_to_server', { paths, filePath, activeModIds });
  },

  /** Everything in a server's .ini that will not do what the admin meant. */
  /** Copies into Zomboid/mods the server's Workshop mods the check asks for (missing without Steam, linked, outdated copies); returns the copies made. */
  copyWorkshopModsForServer: (paths: StudioPathsUI, filePath: string, nosteam = false): Promise<string[]> =>
    invoke<string[]>('copy_workshop_mods_for_server', { paths, filePath, nosteam }),

  /** ZombieBuddy's zbNative.dll and ZombieBuddy.jar from the game's folder into the dedicated server's. */
  copyZombieBuddyToDedicated: (paths: StudioPathsUI): Promise<string[]> =>
    invoke<string[]>('copy_zombiebuddy_to_dedicated_cmd', { paths }),

  /** `nosteam`: the server will be started without Steam, so mods only in the Workshop folder are flagged. */
  checkServerMods: async (paths: StudioPathsUI, filePath: string, nosteam = false): Promise<ServerModReport | null> => {
    try {
      return await invoke<ServerModReport>('check_server_mods', { paths, filePath, nosteam });
    } catch {
      // An .ini that cannot be read is reported by the list itself; no need to shout twice.
      return null;
    }
  },

  createNewServerConfig: async (
    userZomboidDir: string,
    serverName: string
  ): Promise<PZServerConfig> => {
    return await invoke('create_new_server_config', { userZomboidDir, serverName });
  },

  deleteServerConfig: async (
    userZomboidDir: string,
    filePath: string,
    serverName?: string
  ): Promise<boolean> => {
    return await invoke('delete_server_config', { userZomboidDir, filePath, serverName });
  },

  launchDedicatedServer: async (
    pzInstallDir: string,
    userZomboidDir: string,
    serverName: string,
    memoryGb?: number,
    nosteam?: boolean,
    adminPassword?: string
  ): Promise<number> => {
    return await invoke('launch_dedicated_server', {
      pzInstallDir,
      userZomboidDir,
      serverName,
      memoryGb,
      nosteam,
      adminPassword,
    });
  },

  /** The dedicated server program: what is installed, chosen and being installed. */
  dedicatedServerView: async (): Promise<DedicatedView> => {
    return await invoke('dedicated_server_view');
  },

  dedicatedServerSet: async (change: { source?: string; dir?: string; branch?: string; steamcmd?: string }): Promise<DedicatedConfig> => {
    return await invoke('dedicated_server_set', change);
  },

  /** Installs or updates it with SteamCMD in the background (SteamCMD downloaded only with allowDownload). */
  dedicatedServerInstall: async (
    paths: StudioPathsUI,
    request: { dir: string; branch: string; validate: boolean; allow_download: boolean }
  ): Promise<DedicatedInstallProgress> => {
    return await invoke('dedicated_server_install', { paths, request });
  },

  dedicatedServerCancel: async (): Promise<boolean> => {
    return await invoke('dedicated_server_cancel');
  },

  serverRestartsView: async (paths: StudioPathsUI, server: string): Promise<RestartView> => {
    return await invoke('server_restarts_view', { paths, server });
  },

  serverScheduleSave: async (paths: StudioPathsUI, server: string, schedule: RestartSchedule): Promise<RestartSchedule> => {
    return await invoke('server_schedule_save', { paths, server, schedule });
  },

  /** "Restart now (warn players)", or `cancel` the one counting down. */
  serverRestartRequest: async (paths: StudioPathsUI, warnMinutes: number, cancel = false): Promise<void> => {
    return await invoke('server_restart_request', { paths, warnMinutes, cancel });
  },

  stopDedicatedServer: async (userZomboidDir: string, pid?: number): Promise<boolean> => {
    return await invoke('stop_dedicated_server', { userZomboidDir, pid });
  },

  getDedicatedServerStatus: async (userZomboidDir: string): Promise<DedicatedServerStatus> => {
    return await invoke('get_dedicated_server_status', { userZomboidDir });
  },

  getDedicatedServerLogs: async (userZomboidDir: string, maxLines?: number): Promise<string[]> => {
    return await invoke('get_dedicated_server_logs', { userZomboidDir, maxLines });
  },

  saveServerLogSnapshot: async (
    userZomboidDir: string,
    serverName: string,
    customLines?: string[]
  ): Promise<string> => {
    return await invoke('save_server_log_snapshot', {
      userZomboidDir,
      serverName,
      customLines,
    });
  },

  getConnectedPlayers: async (userZomboidDir: string): Promise<ConnectedPlayer[]> => {
    return await invoke('get_connected_players', { userZomboidDir });
  },

  discordView: async (paths: StudioPathsUI, server: string): Promise<DiscordView | null> => {
    try {
      return await invoke<DiscordView>('discord_view_cmd', { paths, server });
    } catch {
      return null;
    }
  },

  /** `webhook`: a new address to store, "" to forget the stored one, undefined to keep it. */
  discordSave: async (paths: StudioPathsUI, server: string, settings: DiscordSettings, webhook?: string): Promise<DiscordView> => {
    return await invoke<DiscordView>('discord_save_cmd', { paths, server, settings, webhook: webhook ?? null });
  },

  gameBot: async (paths: StudioPathsUI, filePath: string): Promise<GameBot | null> => {
    try {
      return await invoke<GameBot>('game_bot_cmd', { paths, filePath });
    } catch {
      return null;
    }
  },

  saveGameBot: async (
    paths: StudioPathsUI,
    filePath: string,
    v: { enabled: boolean; token: string | null; chatChannel: string; logChannel: string; clearCommandChannel: boolean }
  ): Promise<GameBot> => {
    return await invoke<GameBot>('save_game_bot_cmd', { paths, filePath, ...v });
  },

  discordCommandsStatus: async (): Promise<DiscordCommandsStatus | null> => {
    try {
      return await invoke<DiscordCommandsStatus | null>('discord_commands_status_cmd');
    } catch {
      return null;
    }
  },

  discordTest: async (paths: StudioPathsUI, server: string): Promise<void> => {
    await invoke('discord_test_cmd', { paths, server });
  },

  getServerQuickSettings: async (filePath: string): Promise<ServerQuickSettings> => {
    return await invoke('get_server_quick_settings', { filePath });
  },

  saveServerQuickSettings: async (filePath: string, settings: ServerQuickSettings): Promise<boolean> => {
    return await invoke('save_server_quick_settings', { filePath, settings });
  },

  // ==========================================
  // Modrinth-Style Instance & Profile Manager
  // ==========================================
  listInstances: async (userZomboidDir: string): Promise<any[]> => {
    return await invoke('list_instances', { userZomboidDir });
  },

  createInstance: async (
    userZomboidDir: string,
    name: string,
    description: string | undefined,
    activeModIds: string[],
    loadOrder: string[]
  ): Promise<any> => {
    return await invoke('create_instance', { userZomboidDir, name, description, activeModIds, loadOrder });
  },

  /**
   * What switching this list on would change in the game's launch file (Java agents such as
   * ZombieBuddy's), without changing it; and whether the game is running (then it waits).
   */
  javaAgentsPlan: async (paths: StudioPathsUI, activeModIds: string[]): Promise<{ removed: string[]; restored: string[]; removed_args: string[]; restored_args: string[]; file: string; gameRunning: boolean } | null> => {
    try {
      const [plan, gameRunning] = await invoke<[{ removed: string[]; restored: string[]; removed_args: string[]; restored_args: string[]; file: string }, boolean]>('java_agents_plan_cmd', { paths, activeModIds });
      return { ...plan, gameRunning };
    } catch {
      return null;
    }
  },

  activateInstance: async (userZomboidDir: string, instanceId: string): Promise<void> => {
    return await invoke('activate_instance', { userZomboidDir, instanceId });
  },

  /** Isolates a profile (its own saves, bringing these shared worlds, game options and mod settings) or stops isolating it. Throws with the reason. */
  setOwnSaves: async (userZomboidDir: string, instanceId: string, own: boolean, bring: string[]): Promise<AppInstance> => {
    return await invoke<AppInstance>('set_own_saves', { userZomboidDir, instanceId, own, bring });
  },

  /** The single-player worlds (mode/world) of a set of saves: "shared" or a profile's id. */
  profileSaves: async (paths: StudioPathsUI, set: string): Promise<string[]> => {
    return await invoke<string[]>('profile_saves_cmd', { paths, set });
  },

  /** What isolating profiles left shared because it was too big to copy: the same for every profile. */
  profileLeftShared: async (paths: StudioPathsUI): Promise<{ rel: string; bytes: number; when: string; profile: string }[]> => {
    return await invoke<{ rel: string; bytes: number; when: string; profile: string }[]>('profile_left_shared_cmd', { paths });
  },

  deleteInstance: async (userZomboidDir: string, instanceId: string): Promise<void> => {
    return await invoke('delete_instance', { userZomboidDir, instanceId });
  },

  updateInstance: async (userZomboidDir: string, instance: any): Promise<any> => {
    return await invoke('update_instance', { userZomboidDir, instance });
  },

  /** Which mods belong to a profile, on or off; one taken out is switched off too. */
  setProfileMembers: async (userZomboidDir: string, instanceId: string, members: string[]): Promise<AppInstance> => {
    try {
      return await invoke<AppInstance>('set_profile_members', { userZomboidDir, instanceId, members });
    } catch (err) {
      reportBackendError('Changing the mods of the profile', err);
      throw err;
    }
  },

  /** The game's world and every installed map mod's cells, and where two of them clash. */
  checkMaps: async (paths: StudioPathsUI, picked: boolean) => {
    if (picked && !await invoke<boolean>('pick_map_export_cmd')) return null;
    return invoke<Array<{id: string; folder: string; cells: number; errors: number; warnings: number; issues: [boolean, string, string][]}>>('check_maps_cmd', { paths, picked });
  },

  mapCells: async (paths: StudioPathsUI): Promise<MapCells | null> => {
    try {
      return await invoke<MapCells>('map_cells_cmd', { paths });
    } catch (err) {
      reportBackendError('Reading the map mods', err);
      return null;
    }
  },

  /** The real map images (the game's world and map mods with one) at about `pxPerCell` per cell. */
  mapImages: async (paths: StudioPathsUI, pxPerCell: number): Promise<MapImage[]> => {
    try {
      return await invoke<MapImage[]>('map_images_cmd', { paths, pxPerCell });
    } catch (err) {
      reportBackendError('Drawing the real maps', err);
      return [];
    }
  },

  /** The PNG of one map image, as a URL the page can draw (revoke it when done). */
  mapImageUrl: async (paths: StudioPathsUI, id: string): Promise<string | null> => {
    try {
      const bytes = await invoke<ArrayBuffer>('map_image_bytes_cmd', { paths, id });
      return URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
    } catch (err) {
      reportBackendError('Drawing the real maps', err);
      return null;
    }
  },

  /** Everything a bug report needs, with the user name and the PC's name masked. */
  diagnosticsReport: async (paths: StudioPathsUI): Promise<string | null> => {
    try {
      return await invoke<string>('diagnostics_report_cmd', { paths });
    } catch (err) {
      reportBackendError('Gathering the diagnostics', err);
      return null;
    }
  },

  openStudioLogFolder: async (): Promise<void> => {
    try {
      await invoke('open_studio_log_folder_cmd');
    } catch (err) {
      reportBackendError('Opening the logs folder', err);
    }
  },

  /** A background job of the Studio panicked: the text says where. */
  listenStudioPanic: async (callback: (text: string) => void): Promise<UnlistenFn> => {
    return await listen<string>('studio-panic', (event) => callback(event.payload));
  },

  /** Every save, its backups, and the room on the disk. */
  savesOverview: async (paths: StudioPathsUI): Promise<SavesOverview | null> => {
    try {
      return await invoke<SavesOverview>('saves_overview_cmd', { paths });
    } catch (err) {
      reportBackendError('Reading the saves', err);
      return null;
    }
  },

  /**
   * Workshop mods updated since the last session (or `since`), or waiting in Steam. With
   * `withNotes` their change notes are read too (cached); without, nothing leaves the PC.
   */
  /** What a mod's Java declares it changes (its ZombieBuddy patches); null when it has no Java. */
  javaPatchesOfMod: async (paths: StudioPathsUI, modId: string): Promise<ModJavaPatches | null> => {
    try {
      return await invoke<ModJavaPatches | null>('java_patches_mod_cmd', { paths, modId });
    } catch {
      return null;
    }
  },

  /** A mod's own changelog and its author's support links, if it ships one. */
  modChangelog: async (paths: StudioPathsUI, modId: string): Promise<ModChangelog | null> => {
    try {
      return await invoke<ModChangelog | null>('mod_changelog_cmd', { paths, modId });
    } catch {
      return null;
    }
  },

  changelogMarkRead: async (paths: StudioPathsUI, modId: string): Promise<void> => {
    await invoke('changelog_mark_read_cmd', { paths, modId });
  },

  whatsNew: async (paths: StudioPathsUI, withNotes: boolean, since: number | null): Promise<WhatsNew | null> => {
    try {
      return await invoke<WhatsNew>('whats_new_cmd', { paths, withNotes, since });
    } catch (err) {
      reportBackendError("Reading what's new", err);
      return null;
    }
  },

  /** For each save with a recorded session: mods added, removed and updated since. */
  diskReport: async (paths: StudioPathsUI): Promise<DiskReport> => {
    return await invoke<DiskReport>('disk_report_cmd', { paths });
  },
  /** An unused local mod folder or leftover Workshop folder, to the Recycle Bin. */
  diskRecycle: async (paths: StudioPathsUI, folder: string): Promise<void> => {
    await invoke('disk_recycle_cmd', { paths, folder });
  },
  /** What the cleanup can give back: the Studio's rebuildable cache and the second player's folder. */
  cleanupInfo: async (paths: StudioPathsUI): Promise<Cleanup> => invoke<Cleanup>('cleanup_info_cmd', { paths }),
  /** Clears the cache the Studio builds again by itself; the bytes freed. */
  cleanupClearCache: async (paths: StudioPathsUI): Promise<number> => invoke<number>('cleanup_clear_cache_cmd', { paths }),
  /** The second player's Zomboid folder to the Recycle Bin; throws while a game or server uses it. */
  cleanupRemoveSecond: async (paths: StudioPathsUI): Promise<void> => {
    await invoke('cleanup_remove_second_cmd', { paths });
  },
  saveMissingMods: async (paths: StudioPathsUI): Promise<Record<string, SaveMissingMod[]>> => {
    try {
      return await invoke<Record<string, SaveMissingMod[]>>('save_missing_mods_cmd', { paths });
    } catch {
      return {};
    }
  },
  /** For each save that misses a map its own mods bring: what it loads and what it misses. */
  saveMissingMaps: async (paths: StudioPathsUI): Promise<Record<string, SaveMaps>> => {
    try {
      return await invoke<Record<string, SaveMaps>>('save_missing_maps_cmd', { paths });
    } catch {
      return {};
    }
  },
  /** For each console line: seen in an earlier session or not, in how many, since when. */
  errorHistory: async (paths: StudioPathsUI, lines: string[]): Promise<ErrorHistoryView | null> => {
    try {
      return await invoke<ErrorHistoryView>('error_history_cmd', { paths, lines });
    } catch {
      return null;
    }
  },
  /** The characters and vehicles of a save, with positions and the item types they carry. Throws with the reason. */
  saveInside: async (paths: StudioPathsUI, saveId: string): Promise<SaveInside> => {
    return await invoke<SaveInside>('save_inside_cmd', { paths, saveId });
  },
  /** Gives a save the maps its mods bring, after a backup. Throws with the reason (the game running, no room). */
  saveAddMaps: async (paths: StudioPathsUI, saveId: string): Promise<SaveMapsFix> => {
    return await invoke<SaveMapsFix>('save_add_maps_cmd', { paths, saveId });
  },
  /** For each save of the active profile (or of none): the profile's mods its own list lacks. */
  saveProfileMods: async (paths: StudioPathsUI): Promise<Record<string, SaveProfileMods>> => {
    try {
      return await invoke<Record<string, SaveProfileMods>>('save_profile_mods_cmd', { paths });
    } catch {
      return {};
    }
  },
  /** Adds the active profile's mods a save lacks to its list, after a backup. Throws with the reason (the game running). */
  saveAddProfileMods: async (paths: StudioPathsUI, saveId: string): Promise<SaveAddedProfileMods> => {
    return await invoke<SaveAddedProfileMods>('save_add_profile_mods_cmd', { paths, saveId });
  },
  saveSessionDiffs: async (paths: StudioPathsUI): Promise<Record<string, SessionDiff>> => {
    try {
      return await invoke<Record<string, SessionDiff>>('save_session_diffs_cmd', { paths });
    } catch {
      return {};
    }
  },

  /** A backup the player asked for (kept until removed). Throws with the reason when it fails. */
  /** Takes a save out of the saves folder (moved to the backups folder); returns where it went. */
  removeSave: async (paths: StudioPathsUI, saveId: string): Promise<string> => invoke<string>('remove_save_cmd', { paths, saveId }),
  /** The saves on disk by name (and the bin's count): cheap, to notice a change made outside the Studio. */
  saveNames: async (paths: StudioPathsUI): Promise<string[]> => invoke<string[]>('save_names_cmd', { paths }),
  /** Deletes for good the backups of a save that is no longer on disk; returns the bytes freed. */
  deleteLostBackups: async (paths: StudioPathsUI, saveId: string): Promise<number> => invoke<number>('delete_lost_backups_cmd', { paths, saveId }),
  /** Puts a removed save back among the saves; returns its id. */
  restoreRemovedSave: async (paths: StudioPathsUI, mode: string, folder: string): Promise<string> => invoke<string>('restore_removed_save_cmd', { paths, mode, folder }),
  /** Deletes one removed save for good, or, with no folder, every one in the bin; returns the bytes freed. */
  deleteRemovedSaves: async (paths: StudioPathsUI, mode?: string, folder?: string): Promise<number> =>
    invoke<number>('delete_removed_saves_cmd', { paths, mode: mode ?? null, folder: folder ?? null }),
  /** Gives a save another name; returns its new id. */
  renameSave: async (paths: StudioPathsUI, saveId: string, newName: string): Promise<string> => invoke<string>('rename_save_cmd', { paths, saveId, newName }),
  backupSave: async (paths: StudioPathsUI, saveId: string): Promise<SaveBackupOutcome> => {
    return await invoke<SaveBackupOutcome>('backup_save_cmd', { paths, saveId });
  },

  /** Puts a backup back as the save; the save as it is is backed up first. */
  restoreSaveBackup: async (paths: StudioPathsUI, saveId: string, file: string): Promise<SaveBackupOutcome | null> => {
    return await invoke<SaveBackupOutcome | null>('restore_save_backup_cmd', { paths, saveId, file });
  },

  deleteSaveBackup: async (paths: StudioPathsUI, saveId: string, file: string): Promise<void> => {
    return await invoke('delete_save_backup_cmd', { paths, saveId, file });
  },

  setSaveBackupKept: async (paths: StudioPathsUI, saveId: string, file: string, kept: boolean): Promise<SaveBackupEntry> => {
    return await invoke<SaveBackupEntry>('set_save_backup_kept_cmd', { paths, saveId, file, kept });
  },

  openBackupsFolder: async (paths: StudioPathsUI): Promise<void> => {
    try {
      await invoke('open_backups_folder_cmd', { paths });
    } catch (err) {
      reportBackendError('Opening the backups folder', err);
    }
  },

  /** A save was backed up (or a backup made, restored or removed) by the Studio. */
  listenSaveBackupsChanged: async (callback: (saveId: string) => void): Promise<UnlistenFn> => {
    return await listen<string>('save-backups-changed', (event) => callback(event.payload));
  },

  /** A launch-file change left for later (the game was running) was made now. */
  listenJavaAgentsSynced: async (callback: (changes: { removed: string[]; restored: string[] }) => void): Promise<UnlistenFn> => {
    return await listen<{ removed: string[]; restored: string[] }>('java-agents-synced', (event) => callback(event.payload));
  },

  /** The game entered the menu or a save (the Link mod's game file). */
  listenLinkGameState: async (callback: () => void): Promise<UnlistenFn> => {
    return await listen('link-game-state', () => callback());
  },

  /** The game's Mods screen changed the active profile (mods switched on or off, or reordered). */
  listenProfileChangedInGame: async (callback: (profile: AppInstance) => void): Promise<UnlistenFn> => {
    return await listen<AppInstance>('profile-changed-in-game', (event) => callback(event.payload));
  },

  /** The game asked to see one of the Studio's screens ("monitor", from its error notice). */
  listenStudioNavigate: async (callback: (screen: string) => void): Promise<UnlistenFn> => {
    return await listen<string>('studio-navigate', (event) => callback(event.payload));
  },

  saveMasterLoadOrder: async (
    userZomboidDir: string,
    loadOrder: string[],
    activeModIds: string[],
    /** Not-installed mods taken out of the list on purpose: the profile stops keeping them. */
    forget: string[] = []
  ): Promise<void> => {
    return await invoke('save_master_load_order', { userZomboidDir, loadOrder, activeModIds, forget });
  },
};

/**
 * The calls that change something, and what they touch. After each one resolves the screens
 * read their lists again (services/changes.ts), so no screen has to be left and opened again to
 * show what a button just did. Not here: what App writes on its own as a consequence of what
 * it already shows (the game's list on launch, the Link files, the launch target, the window),
 * which would only make the screens reload for nothing. Nor the favourites sync with the game
 * (every 10 s): services/modLists.ts tells its own screens when the lists really changed.
 */
const WRITES: Record<string, ChangeScope> = {
  // The installed mods, the packages, the game's active list.
  installMods: 'mods', installFromUrl: 'mods', makeCompatibleCopy: 'mods', removeCompatibleCopy: 'mods', removeLocalMod: 'mods', autoMergeConflicts: 'mods',
  workshopSubscribe: 'mods', diskRecycle: 'mods', restoreKeptVersion: 'mods', backToWorkshopVersion: 'mods', createMod: 'mods',
  createMergedPackage: 'mods', renameMergedPackage: 'mods', deleteMergedPackage: 'mods', togglePackageInModlist: 'mods',
  importMergedPackage: 'mods', publishFileIntoPackage: 'mods', removeFileFromPackage: 'mods', generateMasterPatch: 'mods', cleanMasterPatch: 'mods',
  applySharedFixes: 'mods', restoreModListVersion: 'mods', bisectStart: 'mods', bisectAnswer: 'mods', bisectStop: 'mods', setProfiler: 'mods',
  // The profiles.
  receiveProfile: 'profiles', createInstance: 'profiles', activateInstance: 'profiles', deleteInstance: 'profiles', updateInstance: 'profiles', setProfileMembers: 'profiles',
  setGameMemory: 'profiles',
  // Lists a screen keeps.
  workshopGameFolder: 'other', workshopUploadSaveMeta: 'other', workshopUploadPrepare: 'mods', workshopUploadRemove: 'mods', workshopPublish: 'other',
  keepModVersion: 'other', deleteKeptVersion: 'other', setKeptVersionsSettings: 'other', setKeptVersionsFolder: 'other', keptVersionsRound: 'other', addLoadRule: 'other', removeLoadRule: 'other',
  createModList: 'other', renameModList: 'other', deleteModList: 'other', addToModList: 'other', removeFromModList: 'other',
  dismissIndexIssue: 'other', restoreIndexIssues: 'other', setAppUpdateCheck: 'other', dismissAppUpdate: 'other',
  setModNote: 'other', setInModGroup: 'other', renameModGroup: 'other', setModGroupNote: 'other', deleteModGroup: 'other', setStudioNote: 'other', setModsHidden: 'other', setModGroupHidden: 'other', setModGroupImage: 'other', clearModGroupImage: 'other', setModGroupColor: 'other',
  saveServer: 'other', forgetServer: 'other', setServerMadeProfile: 'other', setLinkScreenChoice: 'other', setShimPatch: 'other',
  setSteamKey: 'other', deleteSteamKey: 'other', setDeeplKey: 'other', deleteDeeplKey: 'other', clearTranslationCache: 'other',
  saveDraftResolution: 'other', clearDraftResolutions: 'other', writeSandboxPreset: 'other', importPresetFile: 'other', shareProfile: 'other',
  syncClientToServer: 'other', createNewServerConfig: 'other', deleteServerConfig: 'other', launchDedicatedServer: 'other', stopDedicatedServer: 'other',
  discordSave: 'other', saveGameBot: 'other', saveServerQuickSettings: 'other', changelogMarkRead: 'other',
  backupSave: 'other', removeSave: 'other', renameSave: 'other', restoreRemovedSave: 'other', deleteRemovedSaves: 'other', deleteLostBackups: 'other', restoreSaveBackup: 'other', deleteSaveBackup: 'other', setSaveBackupKept: 'other', saveAddMaps: 'other',
};
for (const [name, scope] of Object.entries(WRITES)) {
  const service = TauriService as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
  const call = service[name];
  if (typeof call !== 'function') {
    console.warn(`services/tauri: no call named ${name} to note changes for`);
    continue;
  }
  service[name] = async (...args: unknown[]) => {
    const result = await call(...args);
    noteChange(scope);
    return result;
  };
}
