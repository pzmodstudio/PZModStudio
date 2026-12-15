import { useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { StudioPathsUI } from '../types';
import { TauriService } from '../services/tauri';
import { onGameRun } from '../services/gameSounds';
import { GameRun, GameSeen, MENU_MARK, ServerRun, gameRunOf, serverRunOf, setRunAttrs } from '../utils/runState';

const RUNNING_MS = 3000;
const CLOSED_MS = 8000;
const RANK: Record<GameRun, number> = { closed: 0, starting: 1, menu: 2, ingame: 3 };

/**
 * Keeps html[data-game] (closed | starting | menu | ingame) and html[data-server] (off | starting |
 * on) up to date for the looks (utils/runState). Cheap while nothing runs (the process list every
 * 8 s); while a game or server starts, its log is read every 3 s until it is in or up; after that
 * only the process list and the Link's game-state events. Paused while the window is hidden.
 */
export function useRunStateAttrs(paths: StudioPathsUI | undefined) {
  useEffect(() => {
    const root = document.documentElement;
    setRunAttrs(root, 'closed', 'off');
    if (!paths?.is_valid) return;
    let off = false;
    let timer: number | undefined;
    /** What was seen of each game process, by pid. */
    const games = new Map<number, GameSeen & { primary: boolean }>();
    /** The servers known to be up, by pid. */
    const serversUp = new Set<number>();
    let link: { state: string; at: number } | null = null;
    let linkAsked = false;
    let server: ServerRun = 'off';
    let shown: GameRun | null = null;

    const show = () => {
      let game: GameRun = 'closed';
      for (const g of games.values()) {
        const r = gameRunOf({ ...g, link: g.primary ? link : null });
        if (RANK[r] > RANK[game]) game = r;
      }
      setRunAttrs(root, game, server);
      onGameRun(paths, shown, game);
      shown = game;
    };

    const tick = async () => {
      window.clearTimeout(timer);
      const res = await TauriService.gameResources(paths);
      if (off) return;
      const procs = res?.processes ?? [];
      const gamePids = new Set(procs.filter((p) => p.kind === 'game').map((p) => p.pid));
      const serverPids = new Set(procs.filter((p) => p.kind === 'server').map((p) => p.pid));
      for (const pid of [...games.keys()]) if (!gamePids.has(pid)) games.delete(pid);
      if (gamePids.size === 0) linkAsked = false;
      for (const pid of [...serversUp]) if (!serverPids.has(pid)) serversUp.delete(pid);
      // A game is settled once it is in a save or the Link speaks for it; a server once it is up.
      const settled = (pid: number) => {
        const g = games.get(pid);
        if (!g) return false;
        const r = gameRunOf({ ...g, link: g.primary ? link : null });
        return r === 'ingame' || (g.primary && r === 'menu' && !!link && g.startedAt !== null && link.at >= g.startedAt - 2);
      };
      const unsettled = [...gamePids].some((pid) => !settled(pid)) || [...serverPids].some((pid) => !serversUp.has(pid));
      if (unsettled) {
        const st = await TauriService.mpTestStatus(paths).catch(() => null);
        if (off) return;
        const now = Date.now() / 1000;
        for (const p of st?.processes ?? []) {
          if (p.role === 'server') {
            if (p.state === 'started') serversUp.add(p.pid);
            continue;
          }
          if (!gamePids.has(p.pid)) continue;
          const was = games.get(p.pid);
          const g = {
            running: true,
            startedAt: now - p.uptime_s,
            uptime: p.uptime_s,
            logState: p.state,
            menuMark: was?.menuMark ?? false,
            link: null,
            primary: p.name === '1',
          };
          // Past the first screens: the log's menu mark (read until it is seen).
          if (!g.menuMark && p.state === 'menu' && p.log_path) {
            const lines = await TauriService.readLogFile(p.log_path, 4000);
            if (off) return;
            g.menuMark = lines.some((l) => MENU_MARK.test(l));
          }
          games.set(p.pid, g);
        }
        // The Link's file, once, for a game the app found already running.
        if (!linkAsked && [...games.values()].some((g) => g.primary)) {
          linkAsked = true;
          try {
            const status = await invoke<{ game: { state: string; at: number } | null }>('link_status_cmd', { paths });
            if (off) return;
            if (status.game) link = { state: status.game.state, at: status.game.at };
          } catch {
            // no Link: the log says it
          }
        }
      }
      for (const pid of gamePids) if (!games.has(pid)) games.set(pid, { running: true, startedAt: null, uptime: null, logState: null, menuMark: false, link: null, primary: false });
      server = serverPids.size === 0 ? 'off' : [...serverPids].some((pid) => serversUp.has(pid)) ? 'on' : serverRunOf(true, null);
      show();
      if (!document.hidden) timer = window.setTimeout(tick, procs.length ? RUNNING_MS : CLOSED_MS);
    };

    // The Link says at once when the player enters the menu or a save.
    let unlisten: (() => void) | null = null;
    void listen<{ state?: string; at?: number }>('link-game-state', (e) => {
      if (typeof e.payload?.state === 'string' && typeof e.payload.at === 'number') {
        link = { state: e.payload.state, at: e.payload.at };
        show();
      }
    })
      .then((fn) => {
        if (off) fn();
        else unlisten = fn;
      })
      .catch(() => undefined);

    const onVisible = () => (document.hidden ? window.clearTimeout(timer) : void tick());
    document.addEventListener('visibilitychange', onVisible);
    void tick();
    return () => {
      off = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      unlisten?.();
    };
  }, [paths]);
}
