import { LiveSnapshot } from '../types';

/**
 * What the Live panel can truthfully say about the mods' Lua time while the game runs. Each state
 * says only what the readings show:
 *
 * - `measuring`: the profiler's sample is fresh and from a game (a save loaded): the numbers show.
 * - `runs`: in a game (the Link writes only there) and the profiler runs in it (the Link says so,
 *   or its own sample is fresh), but no numbers from the game yet.
 * - `loaded`: not in a game yet (no Link line), and the profiler is loaded: its sample is fresh
 *   from the menu, or this session's log shows it loading.
 * - `notInGameOn`: in a game, and the Link says the profiler is not running in it, while the mod
 *   list has it: the game was opened before, or the save's own mod list leaves it out.
 * - `notSeenOn`: the mod list has it, but nothing shows it running in this game (no Link, no
 *   sample, no line in the log yet): may still be booting, or opened before it was switched on.
 * - `off`: neither running nor in the list.
 *
 * The Link's `profiler=` flag is the surest sign (it is the game's own Lua seeing the profiler);
 * the log's "loading" line says it is in the last mod load (a save loaded with its own list counts, the boot load before it does not).
 */
export type ProfilerState = 'measuring' | 'runs' | 'loaded' | 'notInGameOn' | 'notSeenOn' | 'off';

type Snap = Pick<LiveSnapshot, 'running' | 'profiler_on' | 'profiler_loaded' | 'profiler' | 'link'>;

export const profilerState = (snap: Snap): ProfilerState => {
  const sample = snap.profiler;
  if (sample?.in_game) return 'measuring';
  if (snap.link) {
    if (snap.link.profiler || sample) return 'runs';
    return snap.profiler_on ? 'notInGameOn' : 'off';
  }
  if (sample || snap.profiler_loaded) return 'loaded';
  return snap.profiler_on ? 'notSeenOn' : 'off';
};

/** The message key of each state that has no numbers to show. */
export const PROFILER_MESSAGE: Record<Exclude<ProfilerState, 'measuring'>, string> = {
  runs: 'monitor.live.profilerRuns',
  loaded: 'monitor.live.profilerWaiting',
  notInGameOn: 'monitor.live.profilerNotInGame',
  notSeenOn: 'monitor.live.profilerNotSeen',
  off: 'monitor.live.profilerOff',
};

/** The button to switch measuring on: only when the profiler is neither running nor listed. */
export const offersTurnOn = (state: ProfilerState): boolean => state === 'off';
