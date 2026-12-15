/** The Monitor's live tabs: the game, the Studio's server, player 2 of a test, the pre-release. */
export const LIVE_TABS = ['live_console', 'live_server', 'live_player2', 'live_prerelease'];

const norm = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();

/** Whether a game's Zomboid folder is the one `consoleLog` (its console.txt) belongs to. */
export const inDataFolder = (zomboidDir: string, consoleLog: string | null): boolean => {
  if (!consoleLog || !zomboidDir) return false;
  return norm(zomboidDir) === norm(consoleLog).replace(/\/console\.txt$/, '');
};
