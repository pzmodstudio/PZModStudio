import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { TFunction } from 'i18next';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { DoctorMemory, type FeedbackTarget } from '../../services/doctorMemory';
import { impact, observations, type Evidence, type Played } from './gameplayMemory';

export async function readEvidence(paths: StudioPathsUI): Promise<Evidence | null> {
  const played = await invoke<Played | null>('doctor_played_cmd', { paths }).catch(() => null);
  if (!played) return null;
  return { played, records: observations([...(await DoctorMemory.feedback(paths)).values()]) };
}

export function useGameplay(paths: StudioPathsUI, enabled: boolean) {
  const [state, set] = useState<{ folder: string; data: Evidence } | null>(null);
  const folder = paths.user_zomboid_dir ?? '';
  useEffect(() => {
    set(null);
    if (!enabled || !folder) return;
    let live = true;
    let timer = 0;
    let off = () => {};
    const refresh = async (left: number) => {
      const data = await readEvidence(paths);
      if (!live) return;
      if (!data) {
        if (left) timer = window.setTimeout(() => void refresh(left - 1), 5000);
        return;
      }
      set({ folder, data });
      off = DoctorMemory.subscribe(() => {
        void DoctorMemory.feedback(paths).then(m => {
          if (live) set({ folder, data: { played: data.played, records: observations([...m.values()]) } });
        });
      });
    };
    void refresh(2);
    return () => { live = false; window.clearTimeout(timer); off(); };
  }, [enabled, folder, paths]);
  return enabled && state?.folder === folder ? state.data : null;
}

export function evidenceNote(data: Evidence | null, target: FeedbackTarget | null, t: TFunction) {
  if (!data || !target?.mod_id) return '';
  const { current, yes, no } = impact(data, target);
  const version = current.extra?.version;
  if (!version || !yes || !target.extra?.diagnostic) return '';
  return '[' + target.mod_id + ' · ' + target.extra.diagnostic + '] ' + t('doctorMemory.learning.report', {
    question: t('doctorMemory.judge.questions.' + target.code),
    build: data.played.build, version, yes, no
  });
}

export async function authorWithEvidence(paths: StudioPathsUI, modId: string, note: string, t: TFunction) {
  if (!note.trim()) return note;
  const data = await readEvidence(paths);
  if (!data) return note;
  const entries = new Map(data.records.filter(f => f.target.mod_id === modId).map(f => [f.target.code, f.target]));
  const details = [...entries.values()].map(target => evidenceNote(data, target, t)).filter(Boolean);
  return [note, ...details].join('\n\n');
}
