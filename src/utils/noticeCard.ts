/**
 * The game's error notice (Studio Link) has a "See in the Studio" button. A Link 1.21.3 or later
 * asks the app for `monitor:error|<count>|<File.lua:48>|<mod>|<message>`: the error the notice
 * shows, for the Monitor to find that error's card and light it up. An older Link asks only for
 * `monitor` (the screen, no card), which the app keeps handling as before.
 */
import type { TranslatedErrorCard } from '../types';

export interface NoticeError {
  /** How many errors the notice counted (its "N new Lua error(s)"). */
  count: number;
  /** File and line of the step that failed (`MainOptions.lua:3020`), or empty. */
  at: string;
  /** The mod the game named, or empty for the game's own code. */
  mod: string;
  /** The error's first line, as the notice shows it. */
  message: string;
}

/** The error a navigate payload names, or null (plain `monitor`, another screen, a shape this app does not know). */
export function parseNoticePayload(payload: string): NoticeError | null {
  const prefix = 'monitor:error|';
  if (!payload.startsWith(prefix)) return null;
  const parts = payload.slice(prefix.length).split('|');
  if (parts.length < 4) return null;
  const [count, at, mod, ...rest] = parts;
  const n = Number.parseInt(count, 10);
  return {
    count: Number.isFinite(n) && n > 0 ? n : 1,
    at: at.trim(),
    mod: mod.trim(),
    // The message is last and may hold "|" itself.
    message: rest.join('|').trim(),
  };
}

const baseName = (path: string) => (path.split(/[/\\]/).pop() ?? path).toLowerCase();

/**
 * Cards that are never an error the notice counted: a text the game could not format
 * (translator_text) is a WARN line the game wrote and went on from; no Lua error reached the
 * Link. Its words ("Conversion = ')'") can be the same as a Lua error's.
 */
const NEVER_A_LUA_ERROR = new Set(['translator_text']);

/**
 * How well a card fits the notice's error: the message on its line (or in its words), the file
 * and line it failed at, the mod. 0 is no fit at all: also a card that names another mod than
 * the one the Link sent (a Link 1.21.4 sends the mod of a mod option label too), however alike
 * its words.
 */
export function noticeCardScore(card: TranslatedErrorCard, error: NoticeError): number {
  if (NEVER_A_LUA_ERROR.has(card.code ?? '')) return 0;
  if (error.mod && card.mod_name && card.mod_name !== error.mod) return 0;
  let score = 0;
  const message = error.message.trim();
  if (message.length >= 4) {
    if (card.raw_error.includes(message)) score += 4;
    else if (card.explanation.includes(message) || Object.values(card.params ?? {}).some((v) => v.includes(message))) score += 3;
  }
  const at = error.at.match(/^(.*?):(\d+)$/);
  if (at) {
    const [, file, line] = at;
    if (card.source_file && baseName(card.source_file) === baseName(file)) {
      score += 3;
      if (card.line_number === Number(line)) score += 2;
    } else if (card.raw_error.includes(`${file}:${line}`)) {
      score += 3;
    }
  }
  if (error.mod && card.mod_name === error.mod) score += 3;
  return Math.max(0, score);
}

/**
 * The card of the notice's error: the best fit, an error before a warning when they fit as well,
 * the first in the list after that. Null when none fits well enough (3): the message, the file the
 * error failed in, or the mod, at the least.
 */
export function cardForNotice(cards: TranslatedErrorCard[], error: NoticeError): TranslatedErrorCard | null {
  let best: TranslatedErrorCard | null = null;
  let bestScore = 0;
  for (const card of cards) {
    const fit = noticeCardScore(card, error);
    if (fit < 3) continue;
    const score = fit + (card.severity === 'WARNING' ? 0 : 0.5);
    if (score > bestScore) {
      best = card;
      bestScore = score;
    }
  }
  return best;
}
