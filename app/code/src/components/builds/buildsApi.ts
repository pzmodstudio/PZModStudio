import { invoke } from '@tauri-apps/api/core';
import type { StudioPathsUI } from '../settings/SettingsModule';
import type { JudgedBuild } from './judged';
import type { DataDirPlan, FreezePlanView, FreezeProgress, GameBuildsView, LaunchCheck, Readiness, SteamBranch } from './gameBuilds';

/** The backend's game_builds calls. Every one that writes has a *Plan call shown first. */
export const BuildsApi = {
  view: (paths: StudioPathsUI) => invoke<GameBuildsView>('game_builds_view_cmd', { paths }),
  freezePlan: (paths: StudioPathsUI, dest: string | null) => invoke<FreezePlanView>('game_builds_freeze_plan_cmd', { paths, dest }),
  freezeStart: (paths: StudioPathsUI, dest: string, hardlinks: boolean, expected: string) => invoke<FreezeProgress>('game_builds_freeze_start_cmd', { paths, dest, hardlinks, expected }),
  freezeProgress: () => invoke<FreezeProgress | null>('game_builds_freeze_progress_cmd'),
  freezeCancel: () => invoke<boolean>('game_builds_freeze_cancel_cmd'),
  check: (dir: string) => invoke<string[]>('game_builds_check_cmd', { dir }),
  /** Where it went: recycle, studio_bin, or gone (the folder was not there any more). */
  remove: (paths: StudioPathsUI, dir: string) => invoke<'recycle' | 'studio_bin' | 'gone'>('game_builds_remove_cmd', { paths, dir }),
  dataPlan: (paths: StudioPathsUI, dir: string | null) => invoke<DataDirPlan>('game_builds_data_plan_cmd', { paths, dir }),
  previewSaves: (paths: StudioPathsUI, dir: string, save: string | null) => invoke<string[]>('preview_saves_cmd', { paths, dir, save }),
  dataCreate: (paths: StudioPathsUI, dir: string) => invoke<DataDirPlan>('game_builds_data_create_cmd', { paths, dir }),
  readiness: (paths: StudioPathsUI, target: string | null) => invoke<Readiness>('game_builds_readiness_cmd', { paths, target }),
  launch: (paths: StudioPathsUI, key: string, mode: string) => invoke<number>('game_builds_launch_cmd', { paths, key, mode }),
  launchCheck: () => invoke<LaunchCheck | null>('game_builds_launch_check_cmd'),
  openSteam: () => invoke<void>('game_builds_open_steam_cmd'),
  steamcmdOpen: (paths: StudioPathsUI, dir: string) => invoke<string[]>('game_builds_steamcmd_open_cmd', { paths, dir }),
  steamcmdDownload: () => invoke<string>('game_builds_steamcmd_download_cmd'),
  branches: (paths: StudioPathsUI) => invoke<SteamBranch[]>('steam_branches_cmd', { paths }),
  judged: (paths: StudioPathsUI) => invoke<JudgedBuild | null>('game_builds_judged_cmd', { paths }),
  setJudged: (key: string) => invoke<void>('game_builds_set_judged_cmd', { key }),
  prereleaseLog: (paths: StudioPathsUI) => invoke<string | null>('game_builds_prerelease_log_cmd', { paths }),
};

/** A rejected call's words. */
export const errText = (e: unknown): string => (typeof e === 'string' ? e : e instanceof Error ? e.message : String(e));
