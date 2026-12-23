import { useEffect, useRef, useState } from 'react';
import i18next from 'i18next';
import type { StudioPathsUI } from '../../settings/SettingsModule';
import { reportNotice } from '../../../services/tauri';
import { CycleApi } from './cycleApi';
import { openCount, unseenCycles } from './cycle';

const TOLD_KEY = 'pz_cycle_told';
const EVERY = 5 * 60 * 1000;

export const told = (): string[] => {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(TOLD_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

/**
 * Says each new game cycle once (the toast and the taskbar's tray: "42.24 pre-release is out")
 * and returns how many cycles still have a step to do, for the Diagnostics badge. Read at most
 * every five minutes, and when `tick` moves.
 */
export function useCycleNotice(paths: StudioPathsUI, tick: number): number {
  const [open, setOpen] = useState(0);
  const last = useRef(0);
  useEffect(() => {
    if (!paths.is_valid || !paths.user_zomboid_dir) return;
    const look = () => {
      if (Date.now() - last.current < EVERY) return;
      last.current = Date.now();
      CycleApi.view(paths)
        .then((v) => {
          setOpen(openCount(v));
          const fresh = unseenCycles(v, told());
          if (!fresh.length) return;
          // A pre-release already protected (done or skipped) is not pushed again.
          for (const c of fresh.filter((x) => !x.done)) reportNotice(i18next.t(`whatsNew.cycle.notice.${c.kind}`, { version: c.version ?? '?' }));
          localStorage.setItem(TOLD_KEY, JSON.stringify([...told(), ...fresh.map((c) => c.key)].slice(-40)));
        })
        .catch(() => undefined);
    };
    look();
    const timer = window.setInterval(look, EVERY);
    return () => window.clearInterval(timer);
  }, [paths, tick]);
  return open;
}
