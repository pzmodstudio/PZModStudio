import React, { useEffect, useRef, useState } from 'react';
import type { ModInfo } from '../../types';

type Snap = { id: string; on: boolean }[];

const snapOf = (list: ModInfo[]): Snap => list.map((m) => ({ id: m.mod_id, on: m.enabled }));
const sameSnap = (a: Snap, b: Snap) => a.length === b.length && a.every((x, i) => x.id === b[i].id && x.on === b[i].on);

export const useOrderHistory = (mods: ModInfo[], onReorder: (mods: ModInfo[]) => void, activeProfileId: string | null) => {
  const history = useRef<Snap[]>([]);
  const future = useRef<Snap[]>([]);
  const [, setHistoryTick] = useState(0);
  const remember = () => {
    const now = snapOf(mods);
    const last = history.current[history.current.length - 1];
    if (!last || !sameSnap(last, now)) {
      history.current.push(now);
      if (history.current.length > 50) history.current.shift();
    }
    future.current = [];
    saveHistory();
    setHistoryTick((n) => n + 1);
  };
  const restore = (snap: Snap) => {
    const byId = new Map(mods.map((m) => [m.mod_id, m]));
    const out = snap.filter((x) => byId.has(x.id)).map((x) => ({ ...byId.get(x.id)!, enabled: x.on }));
    const kept = new Set(snap.map((x) => x.id));
    for (const m of mods) if (!kept.has(m.mod_id)) out.push(m);
    onReorder(out);
  };
  const step = (from: React.MutableRefObject<Snap[]>, to: React.MutableRefObject<Snap[]>) => {
    const now = snapOf(mods);
    let target: Snap | undefined;
    while ((target = from.current.pop()) && sameSnap(target, now)) {
      continue;
    }
    if (target) {
      to.current.push(now);
      restore(target);
    }
    saveHistory();
    setHistoryTick((n) => n + 1);
  };
  const undo = () => step(history, future);
  const redo = () => step(future, history);
  const historyKey = `pzms_list_history_${activeProfileId ?? 'none'}`;
  useEffect(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(historyKey) ?? 'null') as { past: Snap[]; future: Snap[] } | null;
      history.current = kept?.past ?? [];
      future.current = kept?.future ?? [];
    } catch {
      history.current = [];
      future.current = [];
    }
    setHistoryTick((n) => n + 1);
  }, [historyKey]);
  const saveHistory = () => {
    try {
      localStorage.setItem(historyKey, JSON.stringify({ past: history.current, future: future.current }));
    } catch {
      return;
    }
  };
  return { history, future, remember, undo, redo };
};
