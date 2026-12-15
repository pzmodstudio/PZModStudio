import { invoke } from '@tauri-apps/api/core';
import type { StudioPathsUI } from '../../settings/SettingsModule';
import type { BuildEvent } from '../../hub/gameNews';
import type { Readiness } from '../../builds/gameBuilds';

/** The update cycle as the backend reads it (update_cycle). */

export type StepState = 'done' | 'current' | 'todo' | 'waiting' | 'blocked' | 'unknown' | 'skipped';
export type CycleKind = 'pre_release' | 'stable' | 'game_update';

export interface CycleStep {
  id: string;
  state: StepState;
  reason: string | null;
  /** Part of "Try the pre-release": never counted, current only while the player tries it. */
  optional?: boolean;
}

/** What the pre-release's protective steps left for the stable that follows. */
export interface ProtectNote {
  step: 'freeze' | 'ready' | 'keep';
  state: 'used' | 'skipped' | 'missing';
  detail: string | null;
}

export type TryIt = 'offered' | 'open' | 'hidden' | '';

export interface Cycle {
  key: string;
  kind: CycleKind;
  version: string | null;
  at: number;
  phase: 'prepare' | 'protected' | 'during' | 'after';
  steps: CycleStep[];
  current: string | null;
  /** Every recommended step done, skipped or impossible. */
  done: boolean;
  try_it?: TryIt;
  protected?: ProtectNote[];
}

export interface CycleFacts {
  events: BuildEvent[];
  installed_version: string | null;
  steam_branch: string | null;
  pre_release_active: boolean;
  pre_release_version: string | null;
  frozen: { version: string; branch: string }[];
  keep_missing: number | null;
  data_ready: boolean;
  /** Cycle or event key -> "clean", "close", "try", "not_now", "skip:<step>". */
  marks?: Record<string, string[]>;
}

export interface ReadyDelta {
  target: string;
  checked_at: number;
  total: number;
  now: number;
  before: number | null;
  before_at: number | null;
  newly: string[];
  lost: string[];
  ships: string[];
}

export interface FileChange {
  path: string;
  added: string[];
  removed: string[];
  changed: string[];
}

export interface CodeDiff {
  from: string;
  to: string;
  files_added: string[];
  files_removed: string[];
  files_changed: FileChange[];
  counts: { files_added: number; files_removed: number; files_changed: number; functions_removed: number; functions_changed: number };
}

export interface DoctorRun {
  at: number;
  from: string | null;
  to: string;
  code: CodeDiff | null;
  mod_copies: { mod_id: string; file: string; change: 'removed' | 'changed' }[];
  api: Record<string, number>;
  api_error: string | null;
  rules_stopped: [string, string][];
  sessions_new: number;
}

export interface AfterSummary {
  from: string;
  to: string;
  sessions_before: number;
  sessions_after: number;
  broke: string[];
  fixed: string[];
  still: string[];
  quiet: number;
  not_played: number;
}

export interface CycleView {
  cycles: Cycle[];
  facts: CycleFacts;
  readiness: ReadyDelta | null;
  doctor: DoctorRun | null;
  after: AfterSummary | null;
  game_running: boolean;
}

export interface KeepItem {
  workshop_id: string;
  mod_ids: string[];
  name: string;
  bytes: number;
}

export interface KeepPlan {
  items: KeepItem[];
  total_bytes: number;
  folder: string;
  free_bytes: number | null;
}

export interface CleanupItem {
  kind: 'frozen' | 'data_folder' | 'kept';
  id: string;
  label: string;
  bytes: number;
  saves: number;
  shared: boolean;
}

export const CycleApi = {
  view: (paths: StudioPathsUI) => invoke<CycleView>('update_cycle_view_cmd', { paths }),
  readiness: (paths: StudioPathsUI) => invoke<{ delta: ReadyDelta; report: Readiness }>('update_cycle_readiness_cmd', { paths }),
  keepPlan: (paths: StudioPathsUI) => invoke<KeepPlan>('update_cycle_keep_plan_cmd', { paths }),
  doctor: (paths: StudioPathsUI) => invoke<DoctorRun>('update_cycle_doctor_cmd', { paths }),
  cleanup: (paths: StudioPathsUI) => invoke<CleanupItem[]>('update_cycle_cleanup_cmd', { paths }),
  removeDataFolder: (paths: StudioPathsUI) => invoke<void>('update_cycle_remove_data_folder_cmd', { paths }),
  /** `mark`: clean, close, try, not_now or skip:<step>; `on` false takes it back. */
  mark: (paths: StudioPathsUI, key: string, step: string, on = true) => invoke<void>('update_cycle_mark_cmd', { paths, key, step, on }),
};
