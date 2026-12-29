/**
 * Project Zomboid Mod Studio (PZ Mod Studio)
 * Core TypeScript Foundations & Type Definitions
 */

// ==========================================
// Module 1: Virtual Path Detector & Multi-Way (N-Way) Merger
// ==========================================

/**
 * 'SCRIPT_DEFINITION' is not a file two mods ship: it is one thing two mods declare in files of
 * their own, which the Studio settles with a small script of its own in the package.
 */
export type FileType = 'LUA' | 'SCRIPT_TXT' | 'SCRIPT_DEFINITION' | 'TRANSLATION';

export type ConflictStatus = 'AUTO_MERGED' | 'MANUAL_CONFLICT' | 'RESOLVED' | 'PENDING';

export interface CompetingModFile {
  mod_id: string;
  mod_name: string;
  absolute_path: string;
  content: string;
  is_selected?: boolean;
}

export interface VfsConflict {
  id: string;
  relative_path: string; // e.g. "media/lua/client/ISUI/ISInventoryPane.lua"
  file_type: FileType;
  start_line?: number; // e.g. 1
  end_line?: number;   // e.g. 20
  conflict_line?: number; // e.g. 5
  total_file_lines?: number; // e.g. 20
  base_content: string; // Vanilla file content
  competing_mods: CompetingModFile[];
  merged_output?: string;
  auto_ast_output?: string;
  is_identical_noise?: boolean;
  status: ConflictStatus;
  has_syntax_errors?: boolean;
  syntax_error_message?: string;
  /** What each mod changes compared to vanilla (empty when vanilla has no such file). */
  mod_changes?: ModChangeSummary[];
  /** Vanilla line ranges that several mods change differently. */
  collisions?: CollisionRegion[];
  /** How the merged output was built, in plain words. */
  strategy?: string;
  /** The merge needs no decision (different lines, a list that adds up); false: someone must choose. */
  auto_mergeable?: boolean;
  /** The mod whose copy the game uses requires every other mod shipping the file: it replaces
   *  their copy on purpose, so there is nothing to merge or choose (and nothing to publish). */
  on_purpose?: boolean;
}

export interface ChangeRegion {
  kind: 'added' | 'removed' | 'changed';
  base_start: number;
  base_end: number;
  mod_start: number;
  mod_end: number;
}

export interface ModChangeSummary {
  mod_id: string;
  mod_name: string;
  lines_added: number;
  lines_removed: number;
  regions: ChangeRegion[];
}

export interface CollisionRegion {
  base_start: number;
  base_end: number;
  mods: string[];
}

// ==========================================
// Module 2: The Build 42 shim
// ==========================================

/** One numbered part of the Build 42 shim, as the shim itself heads it. */
/** What one mod did to the last session's log. */
export interface ModErrorStat {
  mod_name: string;
  exceptions: number;
  warnings: number;
  last_exception: string | null;
  last_warning: string | null;
}

/** One entry of a player's list: a Workshop item by id, or any mod by its mod id. */
export interface ModListItem {
  workshop_id?: string | null;
  mod_id?: string | null;
  /** A Nexus mod not installed yet, by its id on Nexus. */
  nexus_id?: number | null;
  name: string;
  added_at?: string;
}

/** A list of the player's own (Favorites is always first), kept in Zomboid/PZModStudio_Lists.json. */
export interface ModList {
  id: string;
  name: string;
  created_at: string;
  items: ModListItem[];
}

/** How long each mod's files took to load in the last session, from the game's DebugLog. */
/** The memory the game's Java may use (-Xmx), the PC's, and what the Studio suggests (MB). */
/** One Windows low-memory event (Resource-Exhaustion-Detector 2004) with the game open. */
export interface LowMemoryEvent {
  at: number;
  commit_limit_gb: number;
  commit_charge_gb: number;
  physical_gb: number;
  game_gb: number | null;
  others: { name: string; gb: number }[];
  game_crashed: boolean;
}

export interface GameMemory {
  file: string | null;
  current_mb: number | null;
  chosen_mb: number | null;
  /** The active profile, and whether it has a value of its own. */
  profile: string | null;
  profile_has_own: boolean;
  total_mb: number | null;
  max_mb: number;
  recommended_mb: number;
  active_mods: number;
  /** Sessions whose log has java.lang.OutOfMemoryError, newest first. */
  out_of_memory: string[];
  /** Windows ran out of memory with the game open (last 14 days). */
  windows_low_memory: LowMemoryEvent[];
  game_running: boolean;
}

/** One stage of the game's start (`start`, `mods`, `translations`, `scripts`, `clothing`, `lua`, `textures`, `models`, `menu`). */
export interface BootPhase {
  id: string;
  millis: number;
}

/** One start of the game, from launch to the main menu. */
export interface BootTimes {
  session: string;
  total_ms: number;
  phases: BootPhase[];
  mods: number;
}

/** One event handler the in-game profiler timed. */
export interface HandlerCost {
  event: string;
  file: string;
  line: number;
  ms: number;
  calls: number;
  worst: number;
}

/** What one mod's event handlers cost the game while it ran (mod_id null: the game's own files). */
export interface ModCost {
  mod_id: string | null;
  name: string;
  ms: number;
  calls: number;
  worst: number;
  via_package: boolean;
  handlers: HandlerCost[];
}

/** The frames of the save as the Studio's profiler counted them. */
export interface FrameStats {
  frames: number;
  fps_avg: number;
  low1_fps: number;
  p50: number;
  p95: number;
  p99: number;
  max_ms: number;
  over25: number;
  over50: number;
  over100: number;
  chunks: number;
  squares: number;
}

export interface ProfileReport {
  window_ms: number;
  in_game: boolean;
  ticks: number;
  age_secs: number;
  total_ms: number;
  mods: ModCost[];
  frames: FrameStats | null;
}

export interface ProfilerStatus {
  on: boolean;
  saves: string[];
  report: ProfileReport | null;
}

/** What the Studio Link says while the game runs (Lua/PZModStudio_LinkLive.txt, every 2 s). */
export interface LinkLive {
  mode?: 'mp'|'paused'|'fast'|'normal'|'sleep'|'unknown'|'';
  sim_pct?: number|null;
  ticks_s?: number|null;
  ui_delay_ms?: number|null;
  gap_ms?: number;
  age_ms: number;
  link_version: string;
  fps: number;
  frame_ms: number;
  worst_ms: number;
  heap_mb: number | null;
  heap_total_mb: number | null;
  errors: number;
  error_mods: { name: string; count: number }[];
  overlay: boolean;
  cost_ms_per_s: number;
  profiler: boolean;
}

export interface LiveMod {
  mod_id: string | null;
  name: string;
  ms: number;
  ms_per_s: number;
  share_percent: number;
  calls: number;
  worst: number;
}

/** The profiler's last 10 s (Lua/pz_profile_live.json, every 2 s while it runs). */
export interface ProfilerLive {
  age_ms: number;
  in_game: boolean;
  window_ms: number;
  fps: number;
  frame_ms: number;
  worst_ms: number;
  total_ms: number;
  total_ms_per_s: number;
  share_percent: number;
  cost_ms_per_s: number;
  handlers: number;
  mods: LiveMod[];
}

export interface LivePoint {
  t: number;
  fps: number | null;
  worst_ms: number | null;
  ram_mb: number | null;
  heap_mb: number | null;
  cpu: number | null;
  lua_ms_per_s: number | null;
  errors: number | null;
}

/** The game as it runs now (game_live_cmd, the MCP tool game_live). */
export interface LiveSnapshot {
  jvm_metrics?: {
    available: boolean;
    uptime_s: number | null;
    threads: number | null;
    peak_threads: number | null;
    gc_count: number | null;
    gc_ms: number | null;
    gc_delta_ms: number | null;
    gc_delta_count: number | null;
    collector: string | null;
  } | null;
  display_metrics?: {
    dedicated_mb: number | null;
    shared_mb: number | null;
    gpu_3d_pct: number | null;
  } | null;
  running: boolean;
  pid: number | null;
  ram_mb: number | null;
  ram_max_mb: number | null;
  cpu_percent: number | null;
  pc_free_mb: number;
  pc_total_mb: number;
  link: LinkLive | null;
  profiler_on: boolean;
  /** The running game loaded the profiler: it measures once in a game. */
  profiler_loaded?: boolean;
  profiler: ProfilerLive | null;
  history: LivePoint[];
}

/** One Lua handler as Smooth Frames measured it (ms per second of play, worst single frame). */
export interface FrameHandler {
  ms_per_s: number;
  event: string;
  calls: number;
  worst_ms: number;
  mod_id: string;
  file: string;
  line: number;
  func: string;
}

export interface FrameSlowCall {
  ms: number;
  event: string;
  calls: number;
  longest_ms: number;
  mod_id: string;
  file: string;
  line: number;
  func: string;
}

/** One minute of play as Smooth Frames summed it. */
export interface FrameWindow {
  index: number;
  frames: number;
  fps_avg: number;
  low1_fps: number;
  p50: number;
  p95: number;
  p99: number;
  max_ms: number;
  over25: number;
  over50: number;
  over100: number;
  gc_count: number;
  gc_ms: number;
  chunks_done: number;
  chunk_avg_ms: number;
  chunks_deferred: number;
  lua_ms_per_s: number;
  lua_handlers: number;
  handlers: FrameHandler[];
  slow: FrameSlowCall[];
}

/** One mod across the minutes it was among the ten costliest. */
export interface ModFrames {
  mod_id: string;
  windows: number;
  ms_per_s_avg: number;
  ms_per_s_max: number;
  worst_frame_ms: number;
  hitches: number;
  top: FrameHandler[];
}

/** The session's frame times and per-mod costs, from what Smooth Frames wrote to the console. */
export interface SmoothFramesReport {
  log_file: string;
  minutes: number;
  fps_avg: number;
  low1_min: number;
  over25: number;
  over50: number;
  over100: number;
  gc_ms: number;
  chunks_done: number;
  chunks_deferred: number;
  lua_ms_per_s_avg: number;
  mods: ModFrames[];
  windows: FrameWindow[];
}

export interface LoadTimes {
  log_file: string | null;
  session: string | null;
  mods: { mod_id: string; millis: number }[];
}

/** A copy of a mod as it was installed on a day, kept so an update can be undone. */
export interface KeptVersion {
  mod_id: string;
  mod_name: string;
  folder: string;
  kept_at: string;
  version: string | null;
  workshop_id: string | null;
  source_dir: string;
  path: string;
  bytes: number;
  /** auto: kept by the Studio by itself; kept: by the player; copy: a plain copy from before the store. */
  kind: 'auto' | 'kept' | 'copy' | '';
  /** The same version Steam has installed now. */
  current: boolean;
  /** Put back: the game uses it from Zomboid/mods. */
  in_use: boolean;
  /** When its author published it ("2026-11-02"). */
  published: string | null;
}

/** The kept-versions store: its settings and what its last round found. */
export interface KeptVersionsSummary {
  settings: { enabled: boolean; cap_bytes: number; cap_by_player: boolean };
  status: {
    last_run: number;
    items_used: number;
    items_kept: number;
    no_room: string[];
    bytes: number;
    versions: number;
    earlier_versions: number;
    errors: string[];
    /** The cap that applied: the chosen one, or less when the drive had no more room. */
    cap_effective: number;
    /** The drive ("D:") whose free space limited the cap, when it did. */
    limited_by_disk: string | null;
    protected_bytes: number;
  } | null;
  /** Where the store is. */
  folder: string;
  /** Where it is when none was chosen (Zomboid/PZModStudio_Versions). */
  default_folder: string;
  folder_chosen: boolean;
  /** The drive it is on: what is free, the 15% always left free, the cap that applies. */
  guard: {
    disk: string;
    free_bytes: number;
    total_bytes: number;
    reserve_bytes: number;
    cap_effective: number;
    limited: boolean;
  } | null;
  /** Being moved now. */
  moving: boolean;
  /** The player decided (yes, no, a folder); until then nothing is kept. */
  decided: boolean;
}

/** A move of the kept-versions store to another folder. */
export interface KeptVersionsMoved {
  moved: {
    from: string;
    to: string;
    unchanged: boolean;
    files: number;
    bytes: number;
    renamed: boolean;
    copies_repointed: number;
    old_left: string | null;
  };
  summary: KeptVersionsSummary;
}

/** One per-mod patch of the shim's part 7, with its switch. */
export interface ShimPatch {
  name: string;
  label: string;
  enabled: boolean;
}

export interface PolyfillSection {
  number: string;
  title: string;
  lines: number;
}

// ==========================================
// Module 3: Mod List & Workshop Inspector
// ==========================================

export interface ModInfo {
  mod_id: string;
  name: string;
  description?: string;
  workshop_id?: string;
  author?: string;
  version?: string;
  pzversion?: string;
  icon_path?: string;
  poster_url?: string;
  url?: string;
  dependencies: string[]; // require= directives
  load_mod_after?: string[]; // loadModAfter= directives (optional ordering hints)
  incompatible?: string[]; // incompatible= directives
  enabled: boolean;
  is_library?: boolean;
  is_map_mod?: boolean;
  /** `category=` of its mod.info (map, vehicle, features, modpack). */
  category?: string | null;
  is_packaged?: boolean;
  /** false: the installed game build cannot load this mod (B41-only or only newer folders). */
  loadable_on_installed_build?: boolean | null;
  /** Switched on in default.txt but no installed folder provides it (unsubscribed or deleted). */
  not_installed?: boolean;
  /** When it was installed (unix seconds): when its folder was made. */
  installed_at?: number | null;
  load_order_index: number;
}

// ==========================================
// Module 4: Monitor Center & Crash Diagnostics
// ==========================================

/** Where a launch goes once the game starts ("Custom" in the launcher). */
export type LaunchTarget =
  | { kind: 'menu' }
  | { kind: 'save'; id: string; label: string }
  | { kind: 'server'; address: string; name: string };

export type GameLaunchMode =
  | 'DEBUG_FULLSCREEN'
  | 'DEBUG_WINDOWED'
  | 'NORMAL_FULLSCREEN'
  | 'NORMAL_WINDOWED'
  | 'MONITORED'
  | 'WINDOWED'
  | 'NORMAL';

export interface TranslatedErrorCard {
  id: string;
  /** The log it came from: left out for the game's own console.txt. */
  log?: 'server' | 'player2' | 'prerelease';
  /** The server's name, for a card from its log. */
  log_name?: string;
  raw_error: string;
  source_file?: string;
  line_number?: number;
  title: string;
  explanation: string;
  recommended_action: string;
  polyfill_rule_id_suggestion?: string;
  /** The mod the game named on the line, when it named one. */
  mod_name?: string;
  /**
   * The level the game wrote the line at: EXCEPTION for ERROR lines and stack traces (something
   * threw), WARNING for WARN lines (the game noticed and carried on).
   */
  severity: 'EXCEPTION' | 'WARNING';
  /** Which kind of card, and the values its texts are made of, for the chosen language (`backendText`). */
  code?: string;
  params?: Record<string, string>;
  /** The other mods on the stack the game printed before the error, nearest caller first. */
  called_from?: string[];
  /** The mod is the player's own, in development (its folder is a link from elsewhere). */
  own_mod?: boolean;
  /** For such a mod: the file on disk that `source_file` is, when exactly one file of that name is loaded. */
  own_file?: string;
}

export interface StudioPathsUI {
  pz_install_dir: string;
  workshop_dir: string;
  user_zomboid_dir: string;
  mod_list_ini_path: string;
  is_valid: boolean;
}

export interface ZomboidFolderState {
  state: 'chosen' | 'missing' | 'not_chosen';
  path: string;
  candidates: string[];
}

// ==========================================
// Module 5: Presets, Server Manager & Instances
// ==========================================

export interface PresetModEntry {
  mod_id: string;
  name: string;
  workshop_id?: string;
  enabled: boolean;
  /** What the sender's mod.info claimed. */
  version?: string | null;
  /** Publish time (unix seconds) of the Workshop copy the sender had. */
  updated_at?: number | null;
}

export interface ModPreset {
  packages?: {id: string; position: number; sources: string[]; files: { relative_path: string; content: string }[]}[];
  id: string;
  name: string;
  description?: string;
  author?: string;
  created_at: string;
  mods: PresetModEntry[];
  load_order: string[];
  /** The game build the pack was made on. */
  game_version?: string | null;
  /** The sandbox settings the sender played this list with, when they included them. */
  sandbox?: PresetSandbox | null;
  /** What the sender's PC did to some mods so they work, as recipes (never the mods). */
  fixes?: SharedFix[];
}

/** A fix a shared list carries: a compatible copy to make, or a jar to patch (changed bytes only). */
export type SharedFix =
  | { kind: 'compatible_copy'; mod_id: string; workshop_id?: string | null; changes: string[] }
  | { kind: 'jar_patch'; mod_id: string; workshop_id?: string | null; jar: string; jar_sha256: string; note: string; entries: unknown[] };

/** What happened to one shared fix on this PC. */
export interface FixOutcome {
  mod_id: string;
  kind: 'compatible_copy' | 'jar_patch';
  status: 'applied' | 'already' | 'skipped' | 'failed';
  detail: string;
}

/** One mod whose copy here is not the copy a pack was made with. */
export interface PresetModDrift {
  mod_id: string;
  name: string;
  pack_version?: string | null;
  your_version?: string | null;
  pack_updated_at?: number | null;
  your_updated_at?: number | null;
  /** 'older' | 'newer' (by publish time) | 'different' (only the version string differs). */
  direction: string;
}

export interface MissingModsReport {
  missing_mods: PresetModEntry[];
  installed_count: number;
  total_count: number;
  /** Installed, but not the same copy the pack was made with. */
  drift?: PresetModDrift[];
  pack_game_version?: string | null;
  your_game_version?: string | null;
}

export interface PZServerConfig {
  name: string;
  file_path: string;
  mods: string[];
  workshop_items: string[];
}

export interface DedicatedServerStatus {
  is_running: boolean;
  pid?: number | null;
  server_name?: string | null;
  memory_gb?: number | null;
  start_timestamp?: number | null;
  /** Started without Steam (-nosteam). */
  nosteam?: boolean | null;
  /** The dedicated server's folder when it runs from there; none for the game's folder. */
  program_dir?: string | null;
}

export interface ConnectedPlayer {
  username: string;
  role: string;
  /** The log said the player died (x, y, z are then where). The game logs no ping or health. */
  died: boolean;
  /** Where the player entered (or died), from the log: not a live position. */
  x: number;
  y: number;
  z: number;
  steam_id: string;
}

/** One option of a server's settings, as the game lists it (the Studio Link writes the list). */
export interface ServerOptionDef {
  kind: 'server' | 'sandbox';
  name: string;
  type: 'boolean' | 'integer' | 'double' | 'enum' | 'string' | 'text';
  default: string;
  min: number | null;
  max: number | null;
  label: string;
  help: string;
  /** An enum's choices; the value is the choice's number, from 1. */
  values: string[];
  page: string;
}

export interface ServerSettingsSchema {
  key: string;
  /** [kind, page name], in the game's order. */
  pages: [string, string][];
  options: ServerOptionDef[];
}

export interface ServerSettingsValues {
  server: Record<string, string>;
  sandbox: Record<string, string>;
  ini_path: string;
  sandbox_path: string;
}

export interface ServerQuickSettings {
  public_name: string;
  public_description: string;
  password: string;
  max_players: number;
  pvp: boolean;
  pause_empty: boolean;
  open: boolean;
  port: number;
  rcon_port: number;
  rcon_password: string;
  map_names: string;
}

export interface LogFileInfoUI {
  file_name: string;
  absolute_path: string;
  size_bytes: number;
  modified_timestamp: number;
  is_active_console: boolean;
}

export interface AppInstance {
  id: string;
  name: string;
  description?: string;
  created_at: string;
  is_active: boolean;
  active_mod_ids: string[];
  load_order: string[];
  /** The game build this profile was last played on from the Studio ("42.21"), if ever. */
  last_played_build?: string | null;
  /** The major build this profile is meant for ("41", "42"), set by hand; null = as last played. */
  target_build?: string | null;
  /** The mods that belong to the profile, on or off; null for an older profile (= its active mods). */
  members?: string[] | null;
  /** The memory (MB) the game gets with this profile on; null: the last chosen. */
  game_memory_mb?: number | null;
  /** Isolated ("Isolate this profile"): its single-player saves, game options and mod settings are its own, put in place when it is switched on. The mods are shared. */
  own_saves?: boolean;
}

/** The mod the Studio keeps on in every profile so the game's Mods screen shows the profile. */
export const STUDIO_LINK_MOD_ID = 'Z_StudioLink';

/** The profile's mods, on or off: the game's Mods screen shows these and nothing else. */
export const profileMembers = (p: AppInstance): string[] => {
  const set = new Set(p.members ?? p.active_mod_ids);
  for (const id of p.active_mod_ids) set.add(id);
  return [...set];
};

/** The major build a profile is for: set by hand, else the one it was last played on. */
export const profileBuildMajor = (p: AppInstance | null | undefined): string | null =>
  p?.target_build ?? (p?.last_played_build ? p.last_played_build.split('.')[0] : null);

export type AppProfile = AppInstance;

export type ActiveTab = 'HOME' | 'MOD_LIST' | 'HEALTH' | 'BROWSE' | 'DOWNLOADS' | 'SERVERS' | 'PROFILES' | 'SAVES' | 'WHATS_NEW' | 'MAPS' | 'MERGER' | 'MONITOR' | 'DEVELOPER' | 'SETTINGS';

/** One map folder of one mod, and its cells (map_cells::MapFolder). */
export interface MapFolder {
  mod_id: string;
  mod_name: string;
  workshop_id: string | null;
  folder: string;
  title: string;
  lots: string[];
  active: boolean;
  cells: [number, number][];
  over_vanilla: number;
}

export interface MapClash {
  a: string;
  b: string;
  mod_a: string;
  mod_b: string;
  cells: [number, number][];
  both_active: boolean;
}

/** A mod about maps with no cells of its own (map_cells::MapRelated). */
export interface MapRelated {
  mod_id: string;
  mod_name: string;
  workshop_id: string | null;
  active: boolean;
  /** "spawn" (map folders with spawn points or a map list), "tiles" (pack= / tiledef=). */
  kinds: string[];
  detail: string[];
}

/** One tile definition number several mods use (map_cells::TiledefClash). */
export interface TiledefClash {
  number: number;
  /** [mod id, mod name, tiledef name, on]. */
  mods: [string, string, string, boolean][];
  both_active: boolean;
}

export interface MapCells {
  vanilla: [number, number][];
  maps: MapFolder[];
  related: MapRelated[];
  clashes: MapClash[];
  tiledef_clashes: TiledefClash[];
}

/** The player's notes on mods and groups of mods (mod_meta::ModMeta). */
export interface ModGroup {
  shared?: boolean;
  name: string;
  mods: string[];
  note?: string;
  /** The profile it belongs to (the app only ever gets the active profile's). */
  profile?: string | null;
  /** The Studio's note on the group (the Doctor's), apart from the player's. */
  studio_note?: string;
  /** The Studio made it (the player asked the Doctor). */
  by_studio?: boolean;
  /** Out of sight in the Mod List, its mods with it (they stay on). */
  hidden?: boolean;
  /** The Studio's own group ("PZ Mod Studio"): only hidden or shown by hand. */
  locked?: boolean;
  /** Its picture: a file name in the media folder's pictures/groups (TauriService.modGroupImage). */
  image?: string | null;
  /** Its accent colour: a GROUP_COLORS key (utils/groupPanel.ts). */
  color?: string | null;
}
export interface ModMeta {
  /** The player's own notes: the Studio never writes or removes one. */
  notes: Record<string, string>;
  /** The Studio's notes (the Doctor's), shown apart. */
  studio_notes?: Record<string, string>;
  groups: ModGroup[];
  /** The active profile's mods hidden from the Mod List (they stay on). */
  hidden_mods?: string[];
}

/** The Studio's window (window_prefs::WindowPrefs). */
export interface WindowPrefs {
  remember_window: boolean;
  close_to_tray: boolean;
  tray_open: string;
  tray_quit: string;
  tray_tip: string;
}

/** One server in Steam's list (server_browser::PublicServer). */
export interface PublicServer {
  name: string;
  address: string;
  query_address: string;
  players: number;
  max_players: number;
  map: string;
  version: string;
  dedicated: boolean;
  secure: boolean;
  tags: string;
  /** Whether it asks for a password (known from the Steam client's list). */
  password: boolean | null;
  ping_ms: number | null;
}

/** What one server says about itself (server_browser::ServerRules). */
export interface ServerRules {
  description: string;
  version: string;
  open: boolean;
  mods: string[];
  /** How many mods the server has: `mods` holds only the first few. */
  mod_count: number | null;
  pvp: boolean | null;
  last_wipe: number | null;
  ping_ms: number;
  raw: [string, string][];
  query_address: string;
}

/** A server the player keeps (server_browser::SavedServer); its password stays in Windows. */
export interface SavedServer {
  name: string;
  address: string;
  note: string;
  profile_id: string | null;
  has_password: boolean;
  starred: boolean;
  last_joined: number | null;
  /** The mods the game loaded on it last time, from that session's log. */
  mods: string[];
  items: string[];
  mods_seen: number | null;
  /** The player's account on it, filled into the game's connect window by the Studio Link. */
  username: string;
  /** The profile made from it with "Make a profile". */
  made_profile_id: string | null;
}

/** One real map image, placed in squares (map_cells::images::MapImage). */
export interface MapImage {
  id: string;
  folder: string;
  bounds: [number, number, number, number];
  width: number;
  height: number;
}

/** One update of one Workshop item (whats_new::ChangeNote). */
export interface ChangeNote {
  at: number;
  text: string;
}

export interface UpdatedItem {
  workshop_id: string;
  title: string;
  mod_ids: string[];
  active: boolean;
  installed_time: number | null;
  latest_time: number | null;
  /** A newer version waits in Steam. */
  pending: boolean;
  since_last_play: boolean;
  map_mod: boolean;
  notes: ChangeNote[];
  /** "later", "busy", or what went wrong reading the notes. */
  notes_error: string | null;
  risks: { code: string; level: 'breaks' | 'read'; detail: string }[];
  /** Ids the list still names that this item no longer has: renamed by its author in an update. */
  renamed_in_list?: string[];
  /** The old id still loads, from a copy in Zomboid/mods (the version from before the rename). */
  renamed_copy?: boolean;
  /** The profiles that have one of its mods on; `current` is the one on now. */
  profiles: { name: string; current: boolean }[];
  /** The entries of the mod's own changelog not read yet, newest first. */
  changelog: LogEntry[];
  changelog_file: string | null;
  /** The links its author put in it to support them (https only). */
  support: AuthorLink[];
  /** The newest entry was already shown in the game (its alert system). */
  read_in_game: boolean;
  /** A mod in Zomboid/mods, not from the Workshop: its changelog is what is new. */
  local: boolean;
}

export interface LogEntry {
  title: string;
  text: string;
}

export interface AuthorLink {
  name: string;
  url: string;
}

/** One ZombieBuddy `@Patch` class of a mod's jar. */
export interface JavaPatch {
  /** The class it names; null when the annotation carries none that can be read. */
  target_class: string | null;
  /** The method name it names (`<init>`: the constructors; `*`: a wildcard). */
  target_method: string | null;
  patch_class: string;
  kind: 'advice' | 'delegation';
  /** Of: enter, exit, skip, return, args. */
  effects: string[];
  /** Applied by the mod's own code rather than by ZombieBuddy's scan. */
  by_code?: boolean;
  /** Why ZombieBuddy does not apply it: outside_package, zombiebuddy_class, exposer, experimental. */
  not_applied?: string;
}

/** What a mod's Java declares it changes, read from its jar. */
export interface ModJavaPatches {
  mod_id: string;
  name: string;
  jar: string | null;
  package: string | null;
  side?: 'client' | 'server';
  patches: JavaPatch[];
  target_classes: string[];
  classes_read: number;
  /** The jar's own code uses these directly: bytebuddy, instrumentation, asm, javassist. */
  patches_in_code: string[];
  /** jar_missing, no_package or `unreadable: ...`: nothing could be read. */
  unknown?: string;
  /** The classes it shares with other mods of the active list (empty when it is not on it). */
  shared: { target_class: string; methods: string[]; owner_mod?: string; mods: string[] }[];
}

/** The changelog a mod ships in its own folder. */
export interface ModChangelog {
  file: string;
  entries: LogEntry[];
  links: AuthorLink[];
}

export interface WhatsNew {
  last_played: number | null;
  since: number | null;
  items: UpdatedItem[];
}

/** One item a subscription needs too (workshop::RequiredNode). */
export interface RequiredNode {
  workshop_id: string;
  title: string;
  preview_url: string | null;
  file_size: number;
  /** False when Steam no longer has it. */
  found: boolean;
  /** Titles of the items that list it. */
  required_by: string[];
  depth: number;
}

export interface RequiredChain {
  items: RequiredNode[];
  cut_short: boolean;
  /** Items whose page could not be read: the list may be incomplete. */
  unread: string[];
  read_errors?: Record<string, string>;
  asked: { workshop_id: string; title: string }[];
}

/** One backup of one save (save_backup::BackupEntry). */
export interface SaveBackupEntry {
  file: string;
  /** manual, exit, before-load, before-fix, before-restore */
  reason: string;
  /** Unix seconds. */
  at: number;
  zip_bytes: number;
  save_bytes: number;
  files: number;
  save_newest: number;
  mods: string[];
  /** Kept until the player removes it. */
  kept: boolean;
  /** Read back after writing, every CRC matching. */
  verified: boolean;
}

export interface SaveBackupOutcome {
  entry: SaveBackupEntry;
  /** Nothing changed since this backup, so nothing was written. */
  unchanged: boolean;
  pruned: string[];
}

/** Who uses a mod folder: profiles, saves, kept servers, the game's active list. */
export interface DiskUsedBy {
  /** Profiles that have it on / keep it switched off. */
  profiles: string[];
  profiles_off: string[];
  saves: string[];
  servers: string[];
  active: boolean;
}

/** What can be given back as one: a Workshop item, a folder in Zomboid/mods, an upload, a leftover. */
export interface DiskUnit {
  kind: 'workshop' | 'local' | 'upload' | 'leftover';
  workshop_id: string | null;
  folder: string;
  name: string;
  mod_ids: string[];
  bytes: number;
  files: number;
  used_by: DiskUsedBy;
  unused: boolean;
  /** Only kept switched off by some profile: nothing plays with it. */
  idle: boolean;
  link_target?: string | null;
}

/** One disk among those holding the game, the Workshop items and the Zomboid folder. */
export interface DiskSpace {
  /** `C:` on Windows. */
  name: string;
  free_bytes: number;
  total_bytes: number;
  /** What is on it: `game`, `workshop`, `zomboid`. */
  holds: string[];
}

/** What the cleanup in Diagnostics > Game > Disk can give back. */
export interface Cleanup {
  cache_bytes: number;
  second_dir: string;
  second_exists: boolean;
  second_bytes: number;
}

export interface DiskReport {
  units: DiskUnit[];
  /** `kind`: `game`, `workshop`, `mods`, `saves`, or the Zomboid folder's name (`Logs`, `PZModStudio_Cache`...). */
  folders: { name: string; kind: string; path: string; bytes: number; disk: string }[];
  mods_bytes: number;
  unused_bytes: number;
  unused_count: number;
  idle_bytes: number;
  idle_count: number;
  free_bytes: number | null;
  total_bytes: number | null;
  disks: DiskSpace[];
}

/** A mod a save's own list names that is not installed. */
export interface SaveMissingMod {
  id: string;
  /** The Workshop item, when the list names one. */
  workshop_id: string | null;
}

/** A map folder a save's mods bring that the save does not load (save_backup::maps). */
export interface SaveMissingMap {
  folder: string;
  mod_id: string;
  mod_name: string;
  cells: number;
  /** Chunks already generated bare in its cells (no loaded map covers them). */
  empty_chunks: number;
  /** Its cells a loaded map covers too: the chunks there stay. */
  over_listed: number;
}

export interface SaveMaps {
  listed: string[];
  missing: SaveMissingMap[];
  empty_chunks: number;
}

export interface SaveMapsFix {
  listed: string[];
  added: string[];
  moved_chunks: number;
  chunks_dir: string;
  backup: string;
}

/** Mods the active profile has on that a save's own list lacks (in the profile's load order). */
export interface SaveProfileMods {
  profile_id: string;
  profile_name: string;
  mods: string[];
  /** Those of them that bring map folders. */
  map_mods: string[];
}

/** What adding the profile's mods to a save did. */
export interface SaveAddedProfileMods {
  added: string[];
  list: string[];
  backup: string;
  maps: SaveMapsFix | null;
}

export interface SaveSummary {
  /** <mode>/<world> */
  id: string;
  mode: string;
  world: string;
  bytes: number;
  files: number;
  /** Unix seconds of the newest change in the save. */
  modified: number;
  mods: string[];
  backups: SaveBackupEntry[];
  /** Unchanged since its newest backup. */
  backed_up: boolean;
  busy: boolean;
  /** The save format's version (map_ver.bin) and the build that wrote it, when known. */
  world_version: number | null;
  made_on: string | null;
  /** single | server_world (a dedicated server's world kept on this PC) | joined (a server the player joined). */
  kind: 'single' | 'server_world' | 'joined';
  /** For a server's world: how many mods its Mods= lists. */
  server_mods: number | null;
  /** For a server's world: the mods its server lists. */
  server_mod_ids: string[];
  /** The save this one is a hand-made copy of (its name continues the other's). */
  copy_of: string | null;
}

/** What changed for a save since its last session (studio_link::SessionDiff). */
export interface SessionDiff {
  at: number;
  /** The Studio profile it was played with (id), and its name then. */
  profile?: string | null;
  profile_name?: string | null;
  added: string[];
  removed: string[];
  updated: string[];
  reordered: boolean;
}

export interface SavesOverview {
  saves: SaveSummary[];
  backup_dir: string;
  backups_bytes: number;
  free_bytes: number | null;
  total_bytes: number | null;
  keep_automatic: number;
  /** Saves taken out of the saves folder, not yet deleted for good. */
  removed: RemovedSave[];
  /** Saves gone from disk that still have backups. */
  lost: LostSave[];
}

/** A save that is gone from disk and still has backups. */
export interface LostSave {
  id: string;
  mode: string;
  world: string;
  /** Newest first. */
  backups: SaveBackupEntry[];
  zip_bytes: number;
}

export interface RemovedSave {
  mode: string;
  /** Its folder in the bin. */
  folder: string;
  /** The name it had as a save. */
  world: string;
  bytes: number;
  removed_at: number;
}

/** One thing wrong in one file of a mod, as the Developer screen lists it. */
export interface FileProblem {
  path: string;
  line: number | null;
  col: number | null;
  message: string;
  kind: 'lua' | 'script';
  /** Set for the Studio's own problems (script_extra_close, script_unclosed, not_utf8); empty for the parser's words. */
  code?: string;
}

/** One call a mod's client code makes that the game routes through the server in multiplayer. */
export interface MpFinding {
  path: string;
  line: number;
  method: string;
  what: string;
  handler: string;
  evidence: string;
  snippet: string;
  guarded: boolean;
  aware: boolean;
  /** The game's own file at the same path makes the same call: a copied vanilla file, not the mod's doing. */
  same_as_game: boolean;
}

/** no: the author says it is single player only; partial: some actions would stay on one client;
 * likely_ok: nothing seen against it; ok: the author says it works in multiplayer. */
export type MpVerdict = 'no' | 'partial' | 'likely_ok' | 'ok';

export interface MpReport {
  root: string;
  files_checked: number;
  has_server_lua: boolean;
  findings: MpFinding[];
  verdict: MpVerdict;
  /** What the mod's own description says about multiplayer, when it says anything. */
  declared: 'sp_only' | 'mp_ok' | null;
  declared_quote: string | null;
}

export interface MpModReport {
  mod_id: string;
  name: string;
  report: MpReport;
}

/** TileZed and WorldEd, where they were found, and where the Studio looked. */
export interface MapTools {
  tilezed: string | null;
  worlded: string | null;
  searched: string[];
}

/** What a new mod is made from. */
export interface NewMod {
  client_lua?: string;
  project_files?: { path: string; content: string }[];
  id: string;
  name: string;
  author: string;
  description: string;
  builds: string[];
}

export interface CreatedMod {
  folder: string;
  files: string[];
}

/** A hosted server's Discord channel: which news go to its webhook. */
export interface DiscordSettings {
  enabled: boolean;
  status: boolean;
  players: boolean;
  restarts: boolean;
  updates: boolean;
  language: string;
  /** One message that says the server's state, edited as it changes. */
  status_message: boolean;
  status_message_id?: string;
  /** `!` commands read from a Discord channel while the Studio runs (the game's bot token). */
  commands: boolean;
  command_channel: string;
  command_role: string;
}

/** The game's own Discord bot, as the server's .ini has it (never the token itself). */
export interface GameBot {
  enabled: boolean;
  has_token: boolean;
  chat_channel: string;
  log_channel: string;
  /** Set by hand: anyone who can write there runs admin commands. */
  command_channel: string;
  invite_url: string | null;
}

/** How the Studio's Discord commands are doing. */
export interface DiscordCommandsStatus {
  server: string;
  listening: boolean;
  channel: string;
  /** "code: English text", empty while it works. */
  error: string;
}

export interface DiscordView {
  settings: DiscordSettings;
  /** A webhook is stored (the address itself never comes back). */
  has_webhook: boolean;
}

/** One stage of reloading a mod's Lua in the running game (the `dev-reload` event). */
export interface DevReloadEvent {
  /** syntax (files not sent), sent, applied, no_answer, not_running */
  stage: 'syntax' | 'sent' | 'applied' | 'no_answer' | 'not_running';
  id: string;
  files: string[];
  results: string[];
  problems: FileProblem[];
  detected_ms: number;
  sent_ms: number;
  applied_ms: number;
  answered_ms: number;
}

/** One of the player's own Workshop items (`Zomboid/Workshop/<item>`), as its workshop.txt says. */
export interface WorkshopItemMeta {
  folder: string;
  path: string;
  /** Steam's id once published. */
  id: number | null;
  title: string;
  description: string;
  tags: string[];
  visibility: 'public' | 'friends' | 'private' | 'unlisted' | string;
  has_preview: boolean;
  mod_ids: string[];
  /** A subscribed Workshop item of someone else ships one of these mods: not the player's to upload. */
  published_elsewhere: string | null;
  other_lines: string[];
}

export interface UploadFile {
  path: string;
  bytes: number;
  state: 'new' | 'changed' | 'same' | 'removed';
}

export interface UploadPreview {
  review: string;
  item: WorkshopItemMeta;
  files: UploadFile[];
  ignored: string[];
  total_bytes: number;
  new_count: number;
  changed_count: number;
  same_count: number;
  removed_count: number;
  last_upload_at: number | null;
  has_ignore_file: boolean;
  problems: string[];
}

export interface PublishOutcome {
  id: number;
  created: boolean;
  files: number;
  bytes: number;
  needs_legal_agreement: boolean;
  url: string;
}

export interface PublishProgress {
  folder: string;
  stage: 'copying' | 'creating' | 'preparing' | 'uploading' | 'preview' | 'committing' | 'done' | string;
  processed: number;
  total: number;
}

/** A name a mod's Lua calls that the installed build does not have. */
export interface ApiFinding {
  /** `global`, `method` or `event`. */
  kind: 'global' | 'method' | 'event';
  name: string;
  file: string;
  line: number;
  /** A known name one or two letters away, when there is one. */
  suggestion: string | null;
}

export interface ModApiReport {
  mod_id: string;
  files_checked: number;
  calls_checked: number;
  findings: ApiFinding[];
  /** The mod ships Java: names its Java gives Lua are not seen here. */
  has_java: boolean;
  api_key: string;
}

/** One language of a mod's translations, as it stands. */
export interface DraftLanguage {
  /** The game's folder name (`ES`, `PTBR`). */
  lang: string;
  present: number;
  missing: number;
  /** Keys written by the Studio and not edited since. */
  machine: number;
  /** Machine keys whose placeholders came back changed: to look at. */
  review: number;
  supported: boolean;
}

export interface DraftStatus {
  source_lang: string;
  keys: number;
  categories: string[];
  folder: string;
  format_b41: boolean;
  languages: DraftLanguage[];
}

export interface DraftReport {
  files: { lang: string; category: string; path: string; keys: number; review: string[] }[];
  service: string;
  keys_written: number;
  keys_kept: number;
}

export interface ModValidation {
  root: string;
  lua_files: number;
  script_files: number;
  problems: FileProblem[];
}

// ---- Mod health (Rust catalog module) ----
export type HealthSeverity = 'error' | 'warning' | 'info';

export type HealthFix =
  | { action: 'enable_mod'; mod_id: string }
  | { action: 'disable_mod'; mod_id: string }
  | { action: 'move_before'; mod_id: string; before: string }
  | { action: 'remove_from_list'; entry: string }
  | { action: 'replace_in_list'; entry: string; mod_id: string }
  | { action: 'subscribe_workshop'; hint: string }
  | { action: 'open_workshop_page'; workshop_id: string }
  | { action: 'make_compatible_copy'; mod_id: string }
  | { action: 'keep_version'; mod_id: string }
  | { action: 'remove_compatible_copy'; folder: string }
  | { action: 'merge_files'; relative_paths: string[] }
  | { action: 'open_in_merger'; relative_path: string }
  | { action: 'enable_shim_patch'; name: string }
  | { action: 'remove_from_package'; relative_path: string; package: string }
  | { action: 'dismiss_known_issue'; mod_id: string; title: string }
  | { action: 'adopt_workshop_copy'; folder: string }
  | { action: 'recopy_workshop'; mod_id: string }
  | { action: 'update_package'; package: string };

/** Texts in the app's language, in the order they were sent. */
export interface Translation {
  texts: string[];
  /** The language the service found ("ru"), or "" when it did not say. */
  source: string;
  /** "deepl", "google" or "mymemory"; "cache" when every text had been translated before. */
  service: string;
}

/** What the error history says about one console line (aligned with the lines asked). */
export interface KeyHistory {
  key: string;
  sessions_seen: number;
  first_seen: number | null;
  last_seen: number | null;
  new: boolean;
}

export interface ErrorHistoryView {
  earlier_sessions: number;
  latest_started: number | null;
  keys: KeyHistory[];
}

/** An item type found in a save's data, and how many times. */
export interface SaveItemCount {
  item_type: string;
  count: number;
}

export interface SavePlayer {
  name: string;
  x: number;
  y: number;
  z: number;
  dead: boolean;
  items: SaveItemCount[];
}

export interface SaveVehicle {
  id: number;
  script: string;
  x: number;
  y: number;
  /** Squares from the first character. */
  distance: number | null;
  items: SaveItemCount[];
}

/** The characters and vehicles a save holds, read from its own databases. */
export interface SaveInside {
  save_id: string;
  players: SavePlayer[];
  vehicles: SaveVehicle[];
}

/** One file of the active Studio package beside the mod file it stands in for. */
export interface PackageFileState {
  relative_path: string;
  package_id: string;
  package_folder: string;
  package: string;
  copy_date: string;
  mod_id: string | null;
  mod_name: string | null;
  mod_date: string | null;
  /** The mod changed its own file after the copy was made: the copy runs, the change does not. */
  stale: boolean;
  /** No mod of the active list ships the file. */
  orphan: boolean;
  /** Two or more active mods ship it (a merge). */
  conflict: boolean;
  /** One mod ships it and the copy is not that mod's file: an old merge, or a patch of yours. */
  differs: boolean;
}

/** Result of merging file conflicts automatically into the active patch package. */
export interface AutoMergeResult {
  package_folder: string;
  merged: string[];
  skipped: string[];
}

/**
 * Whose move it is, in the four words every screen uses: the game breaks until the player acts;
 * acting makes it better; nothing to do; the Studio already fixed it (leave it, it can be undone).
 */
export type IssueState = 'act' | 'recommended' | 'info' | 'handled';

export interface HealthIssue {
  severity: HealthSeverity;
  /** Older backends leave it out: `issueStateOf` falls back to the severity. */
  state?: IssueState;
  code: string;
  mod_id: string | null;
  message: string;
  fixes: HealthFix[];
  /** Other mod ids involved (dependency, incompatible mod, ...). */
  related: string[];
  /** The same thing file by file, when the message lumps several (script conflicts). */
  details?: IssueDetail[];
  /** The values `message` is made of, for saying it in the chosen language (`backendText`). */
  params?: Record<string, string>;
  /** The issue is about a mod the player is making (its folder is a link from elsewhere). */
  own_mod?: boolean;
  /** How to place it, decided by the backend (catalog::IssueClass); older backends leave it out. */
  class?: IssueClass;
}

/** Whose move, whose problem, how sure, and whether "fix all" may apply its fix unasked. */
export interface IssueClass {
  state: IssueState;
  scope: 'mod' | 'combo' | 'install' | 'own' | null;
  certainty: 'seen' | 'verified' | 'rule' | 'suspicion';
  auto_fix: boolean;
}

/** One file of one mod, and the things in it another mod also declares. */
export interface IssueDetail {
  mod_id: string;
  mod_name: string;
  file: string;
  declares: { definition: string; merged_path: string; state: string }[];
}

/** One of the player's own load-order rules: `mod_id` must load after `after`. */
export interface UserRule {
  mod_id: string;
  after: string;
  note: string | null;
}

/** The installed game as Steam's app manifest describes it. */
export interface GameInstall {
  /** "stable" when no beta is opted into, else the beta's name ("unstable", "legacy41", ...). */
  branch: string;
  build_id: string | null;
  last_updated: string | null;
}

/** What the Studio knows, counted: its rules, its mod index, and what this player dismissed. */
/** Whether a newer PZ Mod Studio is out (app_update.rs). */
export interface AppUpdateStatus {
  enabled: boolean;
  current: string;
  latest: string | null;
  url: string | null;
  newer: boolean;
  dismissed: boolean;
  checked_at: number | null;
  error: string | null;
  /** "Update now" can fetch and verify the release itself; from itch.io only the page is offered. */
  self_update: boolean;
}

export interface CommunitySummary {
  rules: number;
  pairs: number;
  updated: string | null;
  /** Registries in the Studio's mod index. */
  mods: number;
  index_updated: string | null;
  /** Known issues this player marked as no longer happening. */
  dismissed: number;
}

/** How sure an entry of the community index is: the Studio checked it, or a person said so. */
export type CommunityStatus = 'verified' | 'reported';

export interface CommunityRelation {
  id: string;
  note?: string | null;
  build?: string | null;
  date?: string | null;
  source?: string | null;
  status?: CommunityStatus;
}

export type CommunityIssueFix =
  | { kind: 'shim_patch'; name: string }
  | { kind: 'require_path'; from: string; to: string }
  | { kind: 'compatible_copy' }
  | { kind: 'none' };

export interface CommunityIssue {
  title: string;
  note?: string | null;
  file?: string | null;
  line?: number | null;
  log?: string | null;
  fix: CommunityIssueFix;
  build?: string | null;
  date?: string | null;
  source?: string | null;
  status?: CommunityStatus;
  /** How many players' reports carry it (app/release/community/reports), when the index counted them. */
  seen_by?: number;
  /** The builds those reports saw it on, when more than one. */
  builds_seen?: string[];
  /** Where it comes from (a ficha's issues carry it). */
  prov?: FichaProv | null;
  lifecycle?: { reported?: string; fixed_upstream_in?: string; last_seen?: string; last_verified_needed?: string } | null;
}

/** Where a ficha's fact comes from, most trusted first (rules::ficha::ProvBy). */
export type FichaProvBy = 'measured' | 'seen_in_sessions' | 'studio_verified' | 'author' | 'workshop' | 'imported' | 'reported_by_users';

export interface FichaProv {
  by: FichaProvBy;
  build?: string;
  mod_version?: string;
  date?: string;
  /** Sessions it was seen in, or players who said it. */
  count?: number;
  /** A dataset's name, or the Workshop thread. */
  source?: string;
  licence?: string;
}

export interface FichaFact<T> {
  value: T;
  prov: FichaProv;
}

/** What players say in a Workshop thread: a signal, never a finding. */
export interface FichaSignal {
  kind: string;
  build?: string;
  with?: string[];
  signature?: string;
  reporters: number;
  by_author?: boolean;
  first?: string;
  last?: string;
  before_last_update?: boolean;
  author_says?: string;
  prov: FichaProv;
}

/** A mod's knowledge sheet (rules::ficha::Ficha); the parts the app shows are typed, the rest kept as is. */
export interface CommunityFicha {
  schema: number;
  generated?: string;
  observed_on?: { build?: string | null; mod_version?: string | null };
  name?: FichaFact<string>;
  workshop_ids?: FichaFact<string[]>;
  kind?: FichaFact<string[]>;
  builds?: { min?: string; max?: string; status: string; note?: string; prov: FichaProv }[];
  issues?: CommunityIssue[];
  signals?: FichaSignal[];
  [key: string]: unknown;
}

/** One mod's registry in the community index (app/release/community/index/<id>.json). */
export interface CommunityRegistry {
  id: string;
  name?: string | null;
  workshop_id?: string | null;
  /** Every Workshop item it is published under, when more than workshop_id. */
  workshop_ids?: string[];
  authors: string[];
  builds: string[];
  requires: string[];
  incompatible: CommunityRelation[];
  load_after: CommunityRelation[];
  successor?: { id: string; workshop_id?: string | null; note?: string | null; why?: string | null; prov?: FichaProv | null } | null;
  issues: CommunityIssue[];
  ficha?: CommunityFicha | null;
}

/** The brain (rules::brain): what the sessions this PC learned from tell, side by side. */
export interface BrainChange {
  kind: 'build' | 'added' | 'removed' | 'updated' | 'moved';
  mod_id: string;
  from: string;
  to: string;
}
export interface BrainOnset {
  first_bad: number;
  last_good?: number | null;
  changes: BrainChange[];
  more: number;
  other_list?: boolean;
}
export interface BrainFixRecord {
  at: number;
  mod_id: string;
  action: string;
  code: string;
  key?: string | null;
}
export interface BrainFixOutcome {
  fix: BrainFixRecord;
  before: number;
  before_bad: number;
  after: number;
  after_bad: number;
  verdict: 'waiting' | 'worked' | 'not_worked' | 'mod_off' | 'no_errors_before';
}
export interface BrainPrelaunch {
  looked_at: number;
  bad?: number;
  failed_to_start: number;
  out_of_memory: number;
  crashed?: number;
  last_bad: number;
  last_good?: number | null;
  changes: BrainChange[];
  more: number;
}
export interface BrainInsight {
  code: 'error_onset' | 'load_slower' | 'game_update' | 'game_build';
  mod_id: string;
  params: Record<string, string>;
  onset?: BrainOnset | null;
  mods: string[];
}
export interface BrainSessionBrief {
  started: number;
  ended: number;
  kind: 'client' | 'server';
  build: string;
  reached: '' | 'menu' | 'game' | 'started';
  clean_exit: boolean;
  oom: boolean;
  load_secs?: number | null;
  mods: number;
  errors: number;
  live: boolean;
  /** Java's own crash report for it ('' when none). */
  crash?: '' | 'out_of_memory' | 'fatal';
  crash_reason?: string;
  crash_frame?: string;
  /** What that library is: graphics_nvidia, window_opengl, audio... ('' when unknown). */
  crash_cause?: string;
  /** From the Studio Link's diary: the save it loaded, and that the player went back to the menu. */
  save?: string;
  quit_to_menu?: boolean;
  went_wrong?: boolean;
  aborted?: boolean;
  windows_memory?: boolean;
}
/** A moment the player marked in the game, and what the log says around it (rules::brain::MarkReport). */
export interface BrainMarkReport {
  at: number;
  save: string;
  place: string;
  session?: number | null;
  cards: BrainErrorBrief[];
  lines: string[];
}
/** A mod on in the sessions that went wrong far more than in the others (rules::brain::Suspect). */
export interface BrainSuspect {
  mod_id: string;
  with: number;
  with_bad: number;
  without: number;
  without_bad: number;
  confidence: 'sure' | 'likely' | 'guess';
  chance?: number;
  /** Mods on and off in exactly the same sessions: the logs cannot tell them from mod_id. */
  together?: string[];
  twins?: string[];
  settle_off?: string;
}
export interface BrainDoubt {
  kind: 'tell_apart' | 'not_enough' | 'stopped';
  mods: string[];
  with: number;
  with_bad: number;
  settle_off?: string;
  games: number;
}
export interface BrainErrorBrief {
  mod_id: string;
  /** The name the log gave (brain marks): shown when the id could not be told. */
  mod_name?: string;
  title: string;
  code: string;
  params: Record<string, string>;
}
export interface BrainSessionReport {
  brief: BrainSessionBrief;
  minutes: number;
  new_errors: BrainErrorBrief[];
  repeated: number;
  fixes: BrainFixOutcome[];
}
export interface BrainPeriodReport {
  since: number;
  sessions: number;
  servers: number;
  went_badly: number;
  crashes: number;
  minutes: number;
  new_errors: BrainErrorBrief[];
  fixes: BrainFixOutcome[];
  changes?: BrainOnset | null;
}
/** One of Java's crash reports (hs_err_pid*.log in the game's folder). */
export interface BrainJvmCrash {
  file: string;
  at: number;
  elapsed: number;
  role: 'client' | 'server';
  kind: 'out_of_memory' | 'fatal';
  reason: string;
  frame: string;
}
export interface BrainOverview {
  summary: LearnedSummary;
  recent: BrainSessionBrief[];
  insights: BrainInsight[];
  fixes: BrainFixOutcome[];
  prelaunch?: BrainPrelaunch | null;
  last_report?: BrainSessionReport | null;
  crashes?: BrainJvmCrash[];
  names: Record<string, string>;
}
export interface BrainModError {
  title: string;
  code: string;
  params: Record<string, string>;
  key: string;
  file?: string | null;
  line?: number | null;
  sample: string;
  seen: number;
  on: number;
  first: number;
  last: number;
  stopped: boolean;
  onset?: BrainOnset | null;
}
export interface BrainModHistory {
  mod_id: string;
  sessions: number;
  first?: number | null;
  last?: number | null;
  place?: [number, number] | null;
  versions: { version: string; sessions: number; first: number; last: number }[];
  errors: BrainModError[];
  fixes: BrainFixOutcome[];
  failed_to_start: number;
  out_of_memory: number;
  crashed?: number;
  /** Ids its author gave it before, whose sessions are counted here. */
  old_ids?: string[];
}

/** What this PC learned from its own game and server sessions (rules::learned). */
export interface LearnedIssue {
  mod_id: string;
  version: string;
  key: string;
  title: string;
  code: string;
  params: Record<string, string>;
  file?: string | null;
  line?: number | null;
  sample: string;
  build: string;
  seen: number;
  on: number;
  first_seen: number;
  last_seen: number;
  closed: boolean;
}

export interface LearnedSummary {
  sessions: number;
  sessions_on_build: number;
  build: string;
  logs_read: number;
  first_session?: number | null;
  last_session?: number | null;
  issues: LearnedIssue[];
}

export interface CommunityIndex {
  version: number;
  updated: string | null;
  mods: Record<string, CommunityRegistry>;
}

export interface HealthReport {
  game_version: string | null;
  install?: GameInstall | null;
  community?: CommunitySummary | null;
  active_count: number;
  errors: number;
  warnings: number;
  issues: HealthIssue[];
  /** Parts of the check still being read behind ("api_lint"): their findings come with a later check. */
  incomplete?: string[];
  /** A quick check's report (the slow parts borrowed from the last full one): the full one follows. */
  partial?: boolean;
  /** The build this check judged the folder for (a frozen stable beside Steam's pre-release). */
  judged?: import('../components/builds/judged').JudgedBuild;
}

export interface WorkshopInstallState {
  installed_time: number | null;
  latest_time: number | null;
  size: number | null;
  update_pending: boolean;
  updated_since_last_play: boolean;
}

/** A Java mod ZombieBuddy left out of a session, and the addons that failed without it. */
export interface ExcludedMod {
  mod_id: string;
  kind: 'signature' | 'denied' | 'unapproved' | 'other';
  reason: string;
  addons: string[];
  fatal: boolean;
}

/** What a full check depends on: the game's build, when its log was written, a stamp per active mod. */
export interface HealthInputs {
  build: string | null;
  log_written: number | null;
  mods: Record<string, string>;
}

export interface CatalogModSummary {
  id: string;
  name: string;
  source: CatalogSource;
  origin: ModOrigin | null;
  workshop_state: WorkshopInstallState | null;
  root_dir: string;
  shadowed_by: string | null;
  workshop_copy_of?: string | null;
  /** The player's own mod in development: its folder in Zomboid/mods is a link to a folder elsewhere. */
  in_development?: boolean;
  loadability: { status: 'loadable' | 'no_folder_for_build' | 'outside_version_range' | 'invalid_mod_info' };
}

export type NexusSort = 'updated' | 'downloads' | 'endorsements' | 'newest';

export interface NexusMod {
  mod_id: number;
  name: string;
  summary: string | null;
  author: string | null;
  uploader: string | null;
  version: string | null;
  updated_at: string | null;
  created_at: string | null;
  downloads: number;
  endorsements: number;
  picture_url: string | null;
  thumbnail_url: string | null;
  adult_content: boolean;
  page_url: string;
  /** '41', '42' or '41+42' when the name/summary says so (Nexus has no build tag). */
  build_hint: string | null;
  /** Nexus category ("Gameplay", "Items", ...). */
  category: string | null;
}

export interface NexusCategory {
  name: string;
  count: number;
}

export interface NexusRequirement {
  mod_id: number | null;
  name: string;
  url: string | null;
  /** Hosted outside Nexus (often the Steam Workshop). */
  external: boolean;
  notes: string | null;
}

export interface NexusFile {
  name: string;
  version: string | null;
  /** MAIN, UPDATE, OPTIONAL, MISCELLANEOUS. */
  category: string;
  size_bytes: number | null;
  uploaded: number | null;
  description: string | null;
}

export interface NexusModDetails {
  mod: NexusMod;
  /** BBCode. */
  description: string;
  requirements: NexusRequirement[];
  files: NexusFile[];
}

export interface NexusSearchResult {
  total: number;
  offset: number;
  mods: NexusMod[];
}

export type ModOrigin =
  | { kind: 'nexus'; mod_id: number; page_url: string; name: string | null }
  | { kind: 'manual'; file_name: string | null }
  | { kind: 'url'; url: string; page_url: string | null; source: string }
  | { kind: 'compat'; workshop_id: string | null; source_dir: string; changes: string[] };

/** What a link turns out to offer, before anything is downloaded. */
export interface UrlInstallPlan {
  download_url: string;
  file_name: string;
  size: number | null;
  /** In words: "the latest release of owner/repo (v1.2.0)". */
  source: string;
  page_url: string | null;
}

export type CatalogSource =
  | { kind: 'workshop'; workshop_id: string }
  | { kind: 'workshop_upload'; item_folder: string }
  | { kind: 'local' };

/** What Steam is downloading for the game (steam_downloads.rs). */
export interface SteamDownloads {
  phase: 'idle' | 'queued' | 'preparing' | 'downloading' | 'installing';
  items: string[];
  started: string | null;
  total_bytes: number | null;
  done_bytes: number | null;
  rate_mbps: number | null;
  finished: { at: string; items: string[]; ok: boolean; result: string } | null;
}

/** Why the app queued a Workshop download (downloads.rs); `steam`: Steam fetched it without the app asking. */
export type DownloadOrigin =
  | { kind: 'collection_profile'; collection: string; profile: string }
  | { kind: 'profile'; profile: string }
  | { kind: 'collection'; collection: string }
  | { kind: 'list'; list: string }
  | { kind: 'explore' }
  | { kind: 'steam' };

export type DownloadState = 'waiting' | 'downloading' | 'installing' | 'installed' | 'failed';

/** One row of the Downloads page. */
export interface DownloadRow {
  id: string;
  origin: DownloadOrigin;
  state: DownloadState;
  /** Why it failed, in Steam's words (or the app's, when Steam refused the subscription). */
  why: string | null;
  /** An update of a mod already on disk. */
  update: boolean;
  /** Other items in Steam's running job: Steam reports their bytes together. */
  job_others: number;
  done_bytes: number | null;
  total_bytes: number | null;
  finished_at: string | null;
  started_at?: string | null;
  required_by?: string[];
  queued_at: number | null;
  asked_next: boolean;
  can_remove: boolean;
}

export interface DownloadsView {
  rows: DownloadRow[];
  steam: SteamDownloads;
  steam_running: boolean;
}

export interface WorkshopItem {
  workshop_id: string;
  found: boolean;
  title: string;
  summary: string;
  preview_url: string | null;
  time_updated: number | null;
  /** When it was first posted (unix seconds). */
  time_created?: number | null;
  subscriptions: number;
  favorited: number;
  file_size: number;
  tags: string[];
  builds: string[];
  is_project_zomboid: boolean;
  public_item?: boolean;
  banned: boolean;
  page_url: string;
  /** A collection's items, in the author's order (empty for a normal mod). */
  children: string[];
  is_collection: boolean;
  /** Where to support its author (Ko-fi, Patreon...), from the full Workshop description. */
  support?: AuthorLink[];
  /** The author's SteamID64 (not sent by the browse page). */
  creator?: string | null;
}

/** What to list on the Workshop browse page. */
export interface WorkshopBrowseQuery {
  text?: string | null;
  sort?: WorkshopSort | null;
  /** '41' / '42'. */
  build?: string | null;
  category?: string | null;
  /** How far back "most popular" looks: 1, 7, 90 or 365 days. */
  days?: number | null;
  /** List collections instead of single mods. */
  collections?: boolean;
  page: number;
  perPage?: number;
}

export interface WorkshopRequiredItem {
  workshop_id: string;
  title: string;
}

export interface WorkshopItemDetails {
  guide_sections?: [string, string][];
  guide_issue?: 'limited' | 'paced' | 'unavailable' | 'network' | null;
  is_guide?: boolean;
  item: WorkshopItem;
  /** Steam BBCode. */
  description: string;
  time_created: number | null;
  author: string | null;
  screenshots: string[];
  /** YouTube video ids. */
  videos: string[];
  required_items: WorkshopRequiredItem[];
}

export interface WorkshopComment {
  id: string;
  author: string;
  /** The commenter's Steam profile page. */
  author_profile: string | null;
  /** Unix seconds. */
  when: number | null;
  /** Steam's own wording of the date. */
  when_text: string;
  /** Plain text, line breaks kept. */
  text: string;
  /** Written by the item's author. */
  by_author: boolean;
}

/** One page of a Workshop item's public comments, newest first. */
export interface WorkshopComments {
  workshop_id: string;
  total: number;
  start: number;
  comments: WorkshopComment[];
  /** Steam's reason when the thread is not public. */
  unavailable: string | null;
}

export type WorkshopSort = 'relevance' | 'trending' | 'most_subscribed' | 'recently_updated' | 'newest' | 'top_rated';

export interface WorkshopSearchResult {
  total: number;
  page: number;
  /** Pages available for this search (Steam stops at 1000). */
  pages: number;
  items: WorkshopItem[];
}

/** What Steam accepted when subscribing or unsubscribing. */
export interface SubscribeOutcome {
  done: string[];
  /** [workshop id, reason]. */
  failed: [string, string][];
}

export interface WorkshopLookup {
  collection: WorkshopItem | null;
  items: WorkshopItem[];
}

export interface CompatResult {
  mod_id: string;
  folder: string;
  destination: string;
  changes: string[];
  warnings: string[];
}

export interface InstalledMod {
  folder: string;
  mod_id: string | null;
  name: string | null;
  destination: string;
  replaced: boolean;
  backup: string | null;
}

export interface InstallResult {
  installed: InstalledMod[];
  warnings: string[];
}

export interface SortResult {
  order: string[];
  moved: string[];
  cycle: string[];
  /** Each rule the old order broke, now kept: mod_id loads after other (before, with load_before). */
  reasons?: { mod_id: string; other: string; kind: 'require' | 'load_after' | 'load_before' | 'rule' | 'index' | 'package' }[];
}

/** A module that exists, and where. */
export interface ModuleCandidate {
  module_path: string;
  phase: string;
  owner: string;
  /** The mod's id; empty for the game. */
  owner_id?: string;
  same_path: boolean;
}

/** What became of one failed `require`. */
export interface RequireAnswer {
  wanted: string;
  candidates: ModuleCandidate[];
  summary: string;
  /** When it is nowhere among the game and the mods on: installed mods that are off and have it at that exact path. */
  installed_off?: ModuleCandidate[];
}

/** One text file of an installed mod, as the game reads it. */
export interface ModFile {
  relative_path: string;
  absolute_path: string;
  bytes: number;
  kind: string;
}

/** One of the player's own sandbox presets. */
export interface SandboxPresetInfo {
  name: string;
  path: string;
  bytes: number;
  settings: number;
  /** How many of those settings belong to a mod (keys like `VTB.ServerValidation`). */
  mod_settings: number;
}

/** Sandbox settings travelling inside a pack. */
export interface PresetSandbox {
  name: string;
  contents: string;
  settings: number;
  mod_settings: number;
}

/** One earlier version of the mod list, kept in Zomboid/PZModStudio_Backups. */
export interface ModListVersion {
  file: string;
  saved_at: string;
  active_count: number;
  /** Mods this version had on that the current list does not. */
  added: string[];
  /** Mods the current list has on that this version did not. */
  removed: string[];
}

/** The three mod lines a dedicated server reads. */
export interface ServerLines {
  mods: string[];
  workshop_items: string[];
  maps: string[];
}

/** What a server's .ini says about mods, and what does not add up. */
export interface ServerModReport extends ServerLines {
  issues: HealthIssue[];
}

/** One answered launch of a hunt. */
export interface BisectRound {
  round: number;
  tried: number;
  suspects: number;
  answer: string;
}

/** Halving the mod list to find the one that breaks the game (src-tauri/src/bisect). */
export interface HuntEstimate {
  candidates: number;
  launches: number;
}

export interface BisectSession {
  started_at: string;
  phase: 'Narrowing' | 'Confirming' | 'Done';
  original_active: string[];
  always_on: string[];
  candidates: string[];
  trial: string[];
  round: number;
  launches_left: number;
  history: BisectRound[];
  culprit: string | null;
  note: string | null;
  /** The mods the hunt started from because of what this PC learned, most suspect first. */
  leads?: string[];
  /** It does not happen every time: a "no longer happens" counts once said twice. */
  flaky?: boolean;
  /** Looking for this mod's partner (it stays on); with a culprit, the two together do it. */
  pair_with?: string | null;
  /** The log text that shows the problem. */
  target?: string | null;
  /** What the log of the game played since the trial began suggests. */
  suggested?: 'still' | 'gone' | null;
  /** A first "no longer happens" for this trial is being tried once more. */
  gone_once?: boolean;
  /** The trial on has none of the suspects: it tells whether this one (the most suspect) does it at all. */
  empty_check?: string | null;
}

export interface ModHealth {
  catalog: { game_version: string | null; mods: CatalogModSummary[] };
  report: HealthReport;
  /** The quick check: file conflicts, security and the build check come from the last full check; a full one follows. */
  partial?: boolean;
}

/** One process of the multiplayer test on this PC (the server, or a game). */
export interface MpTestProcess {
  role: 'server' | 'player';
  pid: number;
  /** The server's config name, or "1" / "2" for the games. */
  name: string;
  zomboid_dir: string;
  log_path: string;
  ram_mb: number;
  ram_max_mb: number | null;
  cpu_percent: number;
  /** server: starting / started; player: menu / connecting / in_game. */
  state: string;
  errors: number;
  connect: string | null;
  /** What it is doing now: the last line of its log. */
  step: string | null;
  /** Seconds since it started. */
  uptime_s: number;
  /** A game: the screen its Studio Link last said it is on. */
  screen: string | null;
}

/** Whether player 2's folder has what the server needs. */
export interface MpSecondCheck {
  ready: boolean;
  missing: string[];
  outdated: string[];
  link_outdated: boolean;
}

/** One place the multiplayer test uses (mp_places): `server_ini`, `server_log`, `second`, `second_mods`. */
export interface MpPlace {
  key: string;
  path: string;
  exists: boolean;
  bytes: number;
  copies: number;
  links: number;
}

/** What "Get player 2 ready" would make, measured before anything is made. */
export interface MpSecondPlan {
  second_dir: string;
  exists: boolean;
  bytes: number;
  to_copy: string[];
  copy_bytes: number;
  to_link: string[];
  kept: string[];
  missing: string[];
  disk: string;
  free_bytes: number | null;
  total_bytes: number | null;
  admin_password_kept: boolean;
  places: MpPlace[];
}

/** What the multiplayer test does by itself. */
export interface MpAutomation {
  login: boolean;
  start_click: boolean;
  /** random, first or manual. */
  character: string;
  /** Take the first spawn place the server offers. */
  spawn: boolean;
  /** Player 2 an admin too. */
  admin_all: boolean;
}

export interface MpTestStatus {
  pc_total_mb: number;
  pc_free_mb: number;
  commit_free_mb?: number | null;
  processes: MpTestProcess[];
  second_dir: string;
  second_dir_ready: boolean;
  phase: string | null;
  game_heap_mb: number | null;
}

/** Where getting player 2 ready is: `done` of `total` mods copied or linked, `name` the one being copied (empty at the end). */
export interface MpTestPrepareProgress {
  done: number;
  total: number;
  name: string;
}

export interface MpTestPrepareReport {
  second_dir: string;
  copied: string[];
  linked: string[];
  kept: string[];
  missing: string[];
}

/** What the game and the Studio's server take from the PC now (resources::Resources). */
export interface GameResources {
  pc_total_mb: number;
  pc_free_mb: number;
  processes: { pid: number; kind: 'game' | 'server'; ram_mb: number; ram_max_mb: number | null; cpu_percent: number | null }[];
}

/** The dedicated server program (Steam app 380870) and which program starts the Studio's servers. */
export interface DedicatedConfig {
  /** "game" (default) or "dedicated". */
  source: string;
  dir: string;
  /** "public", "unstable" or another branch. */
  branch: string;
  steamcmd: string;
}

export interface DedicatedInstall {
  dir: string;
  ready: boolean;
  build_id?: string | null;
  branch?: string | null;
  size_on_disk?: number | null;
  last_updated?: number | null;
  incomplete: boolean;
  /** The game version its projectzomboid.jar starts as ("42.22"); a client joins only the same. */
  version?: string | null;
  /** SteamCMD's record says the next update checks every file first (a check was stopped). */
  check_due?: boolean;
}

export interface DedicatedInstallProgress {
  running: boolean;
  /** Set when it worked: SteamCMD said it was already up to date (nothing downloaded). */
  up_to_date?: boolean | null;
  phase: string;
  percent?: number | null;
  done_bytes?: number | null;
  total_bytes?: number | null;
  disk_bytes?: number | null;
  line: string;
  error?: string | null;
  started_at: number;
  finished_at?: number | null;
  dir: string;
  branch: string;
  command: string;
  pid?: number | null;
}

export interface DedicatedView {
  config: DedicatedConfig;
  steamcmd?: string | null;
  steamcmd_url: string;
  installs: DedicatedInstall[];
  chosen?: DedicatedInstall | null;
  starts_from?: string | null;
  progress?: DedicatedInstallProgress | null;
  update_command?: string | null;
  default_dir: string;
  /** The branch the installed game is on ("public" when none): the one a client of this PC can join. */
  game_branch?: string | null;
  /** The installed game's version ("42.22"). */
  game_version?: string | null;
}

/** A Studio server's restart settings (Zomboid/PZModStudio_ServerSchedule.json). */
export interface RestartSchedule {
  enabled: boolean;
  times: string[];
  every_hours: number;
  warn_minutes: number[];
  on_crash: boolean;
  crash_limit: number;
  crash_window_minutes: number;
  on_mod_update: boolean;
  mod_check_minutes: number;
  language: string;
}

export interface RestartPending {
  server: string;
  at: number;
  reason: string;
  detail: string;
  warned: number[];
  announced: boolean;
}

export interface RestartEvent {
  at: number;
  server: string;
  /** schedule, mod_update, manual, crash, gave_up, crash_no_restart, stopped_while_closed */
  reason: string;
  ok: boolean;
  detail: string;
}

export interface RestartView {
  server: string;
  schedule: RestartSchedule;
  next_restart?: number | null;
  pending?: RestartPending | null;
  history: RestartEvent[];
  gave_up_at?: number | null;
  app_watching: boolean;
  restarting_since?: number | null;
  running: boolean;
}
