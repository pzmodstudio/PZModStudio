import { invoke } from '@tauri-apps/api/core';
import type { StudioPathsUI } from '../components/settings/SettingsModule';
import type { StudioHomePlanItem, StudioHomeStay } from './studioHome';

export type BackKind = 'folder' | 'standard';

export interface LeftPart {
  key: string;
  path: string;
  zomboid: string | null;
  bytes: number;
  why: 'missing' | 'no_record' | 'other_key';
}

export interface BackPlan {
  kind: BackKind | '';
  from_home: string;
  to: string;
  items: StudioHomePlanItem[];
  bytes: number;
  files: number;
  copy_bytes: number;
  same_drive: boolean;
  drive: string;
  free_bytes: number | null;
  total_bytes: number | null;
  problem: string | null;
  stays: StudioHomeStay[];
  left_behind: LeftPart[];
  conflicts: string[];
}

export interface BackStatus {
  kind: BackKind;
  phase: 'copying' | 'switched' | 'done';
  from_home: string;
  to: string;
  left: string[];
  left_behind: string[];
}

export const BACK_PROBLEMS = ['game_running', 'server_running', 'bad_folder', 'no_room', 'same', 'not_empty', 'occupied', 'standard', 'busy', 'stopped', 'nothing', 'switched'];

export const BACK_JOB_KINDS = ['studio_home', 'studio_home_standard'];

export const backState = (s: BackStatus | null): 'copying' | 'switched' | 'done_folder' | 'done_standard' | null => {
  if (!s) return null;
  if (s.phase === 'copying' || s.phase === 'switched') return s.phase;
  return s.kind === 'folder' ? 'done_folder' : 'done_standard';
};

export const StudioBackService = {
  status: () => invoke<BackStatus | null>('studio_home_back_status_cmd'),
  plan: (paths: StudioPathsUI, kind: BackKind, chosen: string) =>
    kind === 'folder' ? invoke<BackPlan>('studio_home_folder_plan_cmd', { paths, chosen }) : invoke<BackPlan>('studio_home_standard_plan_cmd', { paths }),
  run: (paths: StudioPathsUI, kind: BackKind, chosen: string) =>
    kind === 'folder' ? invoke<{ phase: string }>('studio_home_folder_move_cmd', { paths, chosen }) : invoke<{ phase: string }>('studio_home_standard_move_cmd', { paths }),
  undo: (paths: StudioPathsUI) => invoke<'cancelled' | 'moved_back'>('studio_home_back_undo_cmd', { paths }),
};
