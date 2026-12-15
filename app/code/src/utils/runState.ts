/**
 * Where the game and the Studio's server are, said on <html> as data-game and data-server so a look
 * can show it (a light in the top bar). Read from what the app already watches: the processes
 * (resources_cmd), each one's log (mp_test_status_cmd: a server "starting"/"started", a game
 * "menu"/"connecting"/"in_game") and the Studio Link's game file (state=menu|ingame, sent as
 * link-game-state each time the player enters the menu or a save).
 */
export type GameRun = 'closed' | 'starting' | 'menu' | 'ingame';
export type ServerRun = 'off' | 'starting' | 'on';

/** A console.txt line written once the game is past its first screens: it is at the main menu. */
export const MENU_MARK = /STATE: exit zombie\.gameStates\.(TermsOfServiceState|MainScreenState|LoadingQueueState)/;

/**
 * A log read in the first seconds may still be the last session's (the game rewrites console.txt as
 * it starts): what it says counts only after this long.
 */
export const LOG_TRUSTED_AFTER_S = 15;

export interface GameSeen {
  /** The process runs. */
  running: boolean;
  /** Unix seconds it started (now - its uptime), when known. */
  startedAt: number | null;
  /** Seconds it has run, when known. */
  uptime: number | null;
  /** What its log says: "menu" (also before the menu), "connecting", "in_game". */
  logState: string | null;
  /** The menu mark was seen in its log. */
  menuMark: boolean;
  /** The Link's last word: state and when (unix seconds, the game's clock). */
  link: { state: string; at: number } | null;
}

/** The game's state from what was seen of it. The Link's word wins when it is about this process. */
export const gameRunOf = (g: GameSeen): GameRun => {
  if (!g.running) return 'closed';
  if (g.link && g.startedAt !== null && g.link.at >= g.startedAt - 2 && (g.link.state === 'ingame' || g.link.state === 'menu')) {
    return g.link.state === 'ingame' ? 'ingame' : 'menu';
  }
  const trusted = g.uptime !== null && g.uptime >= LOG_TRUSTED_AFTER_S;
  if (trusted && g.logState === 'in_game') return 'ingame';
  if (trusted && (g.menuMark || g.logState === 'connecting')) return 'menu';
  return 'starting';
};

/** The Studio's server: off, starting (no SERVER STARTED in its log yet) or on. */
export const serverRunOf = (running: boolean, logState: string | null): ServerRun => (!running ? 'off' : logState === 'started' ? 'on' : 'starting');

/** Puts both on <html> (data-game, data-server). */
export const setRunAttrs = (root: HTMLElement, game: GameRun, server: ServerRun) => {
  if (root.getAttribute('data-game') !== game) root.setAttribute('data-game', game);
  if (root.getAttribute('data-server') !== server) root.setAttribute('data-server', server);
};
