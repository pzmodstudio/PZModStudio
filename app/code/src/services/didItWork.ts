import { invoke } from '@tauri-apps/api/core';
import { useEffect, useState, useSyncExternalStore, useMemo } from 'react';
import { followChanges, receipts, scopedChecks } from './doctorFollowThrough';
import type { StudioPathsUI } from '../components/settings/SettingsModule';
import type { Answer, FeedbackTarget } from './doctorMemory';

export type Recheck = '' | 'checking' | 'fixed' | 'still';

export interface Check {
  id: string;
  target: FeedbackTarget;
  at: number;
  recheck: Recheck;
  checked_at: number;
  ask: boolean;
  answer: Answer | '';
  answered_at: number;
  played: number;
  brain: string;
}

let cache: Check[] | null = null;
const listeners = new Set<(list: Check[]) => void>();

const publish = (list: Check[] | null): Check[] => {
  if (list) {
    cache = list;
    listeners.forEach((l) => l(list));
  }
  return cache ?? [];
};

const tryCall = async (cmd: string, args: Record<string, unknown>): Promise<Check[] | null> => {
  try {
    return publish(await invoke<Check[]>(cmd, args));
  } catch {
    return null;
  }
};

const call = async (cmd: string, args: Record<string, unknown>): Promise<Check[]> => (await tryCall(cmd, args)) ?? cache ?? [];

export const DidItWork = {
  list: (paths: StudioPathsUI) => call('doctor_checks_cmd', { paths }),
  cached: (): Check[] | null => cache,
  subscribe: (fn: (list: Check[]) => void): (() => void) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  add: (paths: StudioPathsUI, target: FeedbackTarget, ask: boolean) => call('doctor_check_add_cmd', { paths, target, ask }),
  markGameOpen: (paths: StudioPathsUI, target: FeedbackTarget) => call('doctor_check_game_open_cmd', { paths, target }),
  recheck: (paths: StudioPathsUI, id: string, result: Exclude<Recheck, ''>) => call('doctor_check_recheck_cmd', { paths, id, result }),
  answer: (paths: StudioPathsUI, target: FeedbackTarget, answer: Answer | '') => tryCall('doctor_check_answer_cmd', { paths, target, answer }),
};

export const isWaiting = (c: Check): boolean =>
  c.ask && !c.answer && c.recheck !== 'checking' && (c.target.kind !== 'fix' || c.played >= 1);

export const useChecks = (paths: StudioPathsUI, profile?: string | null): Check[] => {
  const changes = useSyncExternalStore(followChanges, () => receipts(profile ? { id: profile, dir: paths.user_zomboid_dir, name: '' } : undefined));
  const [list, setList] = useState<Check[]>(() => cache ?? []);
  useEffect(() => {
    const off = DidItWork.subscribe(setList);
    if (paths.is_valid) void DidItWork.list(paths);
    return () => {
      off();
    };
  }, [paths, profile]);
  return useMemo(() => scopedChecks(list, profile ?? undefined, changes), [list, profile, changes]);
};
