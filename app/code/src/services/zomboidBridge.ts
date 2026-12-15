import { invoke } from '@tauri-apps/api/core';
import type { StudioPathsUI } from '../components/settings/SettingsModule';

export interface BridgeLink {
  path: string;
  target: string;
}

export interface BridgeJournal {
  from: string;
  to: string;
  phase: 'copying' | 'copied' | 'linked' | 'done' | 'undone';
  copy: boolean;
  back: boolean;
  started_at: number;
}

export interface BridgeStatus {
  zomboid: string | null;
  real: string | null;
  is_link: boolean;
  target: string | null;
  journal: BridgeJournal | null;
  game_running: boolean;
  studio_home: string | null;
  mods_links: BridgeLink[];
}

export interface BridgePlan {
  from: string;
  to: string;
  bytes: number;
  files: number;
  links: BridgeLink[];
  same_drive: boolean;
  drive: string;
  free_bytes: number | null;
  problem: string | null;
}

export interface BridgeBackPlan {
  place: string;
  data: string;
  bytes: number;
  files: number;
  links: BridgeLink[];
  same_drive: boolean;
  drive: string;
  free_bytes: number | null;
  problem: string | null;
}

export const BRIDGE_OPEN_EVENT = 'pzms-open-zomboid-bridge';
export const BRIDGE_AFTER_MOVE = 'pzms.bridgeAfterMove';
export const openBridge = (base?: string | null) => window.dispatchEvent(new CustomEvent(BRIDGE_OPEN_EVENT, { detail: { base: base ?? null } }));

export const BRIDGE_QUESTIONS = ['what', 'why', 'cost', 'breaks', 'undo', 'workshop'] as const;

export const bridgeState = (s: BridgeStatus | null): 'none' | 'ours' | 'foreign' | 'unfinished' | null => {
  if (!s) return null;
  const j = s.journal;
  if (j && j.phase !== 'done') return 'unfinished';
  if (s.is_link) return j && j.phase === 'done' ? 'ours' : 'foreign';
  return 'none';
};

export const ZomboidBridgeService = {
  status: (paths: StudioPathsUI) => invoke<BridgeStatus>('zomboid_bridge_status_cmd', { paths }),
  plan: (paths: StudioPathsUI, base: string) => invoke<BridgePlan>('zomboid_bridge_plan_cmd', { paths, base }),
  move: (paths: StudioPathsUI, base: string) => invoke<BridgeJournal>('zomboid_bridge_move_cmd', { paths, base }),
  finish: (paths: StudioPathsUI) => invoke<BridgeJournal>('zomboid_bridge_finish_cmd', { paths }),
  undo: (paths: StudioPathsUI) => invoke<BridgeJournal>('zomboid_bridge_undo_cmd', { paths }),
  backPlan: (paths: StudioPathsUI) => invoke<BridgeBackPlan>('zomboid_bridge_back_plan_cmd', { paths }),
  bringBack: (paths: StudioPathsUI) => invoke<BridgeJournal>('zomboid_bridge_back_cmd', { paths }),
};
