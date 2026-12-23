import { Slot, ringCount } from './radialRules';

/**
 * "Help" in every right-click menu, always in the same place: the last item of the list (after a
 * line, with F1 beside it) and the NW direction of the ring's first ring. NW was the ring's
 * "history / diagnosis / note" corner; those items now take the next free direction. Help asks for
 * NW ahead of every other item (`pinned`), so it is on the first ring whatever the menu holds.
 *
 * It opens the help already on the clicked thing: the nearest `data-help` marker from the element
 * clicked up whose id a help page links (`[text](ui:id)`), else the help of what the thing is (a
 * module, a window, a mod), else the screen's own page. A thing with no help of its own is noted
 * on this PC ("help still to write") and in the Studio log once per session; nothing is sent.
 */

export const HELP_SLOT: Slot = 'NW';

type Item = { label: string; slot?: Slot; danger?: boolean; pinned?: boolean; children?: unknown[]; separatorBefore?: boolean };

/**
 * The menu with Help last (one Help only: an earlier one is replaced). Help takes one of the two
 * rings' fifteen places; a menu that fitted two rings and would need a third with it folds its two
 * last plain items (no direction, nothing that removes, not a group) into one group (`fold`), so
 * it still fits two. An empty menu stays empty (nothing opens).
 */
export const withHelp = <T extends Item>(items: T[], help: T, fold: (children: T[]) => T): T[] => {
  const rest = items.filter((i) => !(i.pinned && i.slot === help.slot));
  if (rest.length === 0) return rest;
  return withPinned(rest, [help], fold);
};

/**
 * The menu with `pins` last (Look… then Help: each at its own direction of the first ring); an
 * item already pinned at one of their directions is replaced. As `withHelp`, a menu that fitted two
 * rings keeps two: its last plain items fold into one group, as few as it takes (two at least).
 */
export const withPinned = <T extends Item>(items: T[], pins: T[], fold: (children: T[]) => T): T[] => {
  const rest = items.filter((i) => !(i.pinned && pins.some((p) => p.slot === i.slot)));
  const out = [...rest, ...pins];
  const cap = Math.max(2, ringCount(rest));
  if (ringCount(out) <= cap) return out;
  const plain = rest.map((i, n) => (!i.slot && !i.danger && !i.pinned && !(i.children && i.children.length) ? n : -1)).filter((n) => n >= 0);
  let best = out;
  for (let k = 2; k <= plain.length; k++) {
    const take = new Set(plain.slice(-k));
    const group = fold(rest.filter((_, n) => take.has(n)));
    const at = Math.min(...take);
    const folded: T[] = [];
    rest.forEach((i, n) => {
      if (n === at) folded.push(group);
      else if (!take.has(n)) folded.push(i);
    });
    best = [...folded, ...pins];
    if (ringCount(best) <= cap) return best;
  }
  return best;
};

// ---- which help ----

/** The little of an element the lookup reads (tests hand in plain objects). */
export interface HelpNode {
  getAttribute(name: string): string | null;
  parentElement: HelpNode | null;
}

/** Every `data-help` id from the clicked element up, nearest first (the help column's own left out). */
export const helpKeysFrom = (el: HelpNode | null): string[] => {
  const out: string[] = [];
  for (let n = el; n; n = n.parentElement) {
    if (n.getAttribute('data-help-panel') !== null) return [];
    const id = n.getAttribute('data-help');
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
};

/** The help page that links `ui:id`: the screen's own page first, then the others in their order. */
export const pageOfHelpId = (id: string, pages: Record<string, string>, screenPage: string): string | null => {
  const links = (text: string | undefined) => !!text && text.includes(`](ui:${id})`);
  if (links(pages[screenPage])) return screenPage;
  return Object.keys(pages).sort().find((p) => links(pages[p])) ?? null;
};

/**
 * Markers whose help is a whole section of a page (no `ui:` link of their own): the page and the
 * section's heading as the English page writes it. Every language's page has its headings in the
 * same order, so the section is found by its place.
 */
export const HELP_SECTIONS: Record<string, { page: string; heading: string }> = {
  'shell.taskbar': { page: 'workspace', heading: 'The taskbar' },
  'hub.card': { page: 'hub', heading: 'The cards' },
  'hub.news': { page: 'hub', heading: 'Game news' },
  'modlist.panel': { page: 'mod-list', heading: 'The panel on the right' },
  'modlist.groups': { page: 'mod-list-organize', heading: 'Groups and notes' },
  'monitor.live': { page: 'monitor', heading: 'Live (while the game runs)' },
  'monitor.log': { page: 'monitor', heading: 'The log viewer' },
  'monitor.cards': { page: 'monitor', heading: 'The error cards' },
  'monitor.bisect': { page: 'monitor', heading: 'Find the mod that does it' },
  'merger.packages': { page: 'merger', heading: 'What a package is' },
  'downloads.rows': { page: 'downloads', heading: 'What a row says' },
  'maps.view': { page: 'maps', heading: 'Moving around the map' },
  'maps.colours': { page: 'maps', heading: 'What the colours mean' },
  'maps.list': { page: 'maps', heading: 'The list of map mods' },
  'saves.backups': { page: 'saves', heading: 'The backups of a save' },
  'browse.tabs': { page: 'browse', heading: 'What you see' },
  'browse.install': { page: 'browse', heading: 'Installing a downloaded mod' },
  'profiles.create': { page: 'profiles', heading: 'Creating a profile' },
};

/** The headings a page's sections start at ("##" and "###"), as the help column numbers them. */
export const sectionHeadings = (text: string): string[] =>
  [...text.replace(/\r/g, '').matchAll(/^#{2,3}\s+(.+)$/gm)].map((m) => m[1].replace(/[*`]/g, '').trim());

/** Which section (0 the first heading) a marker's help is, or null when its page does not have it. */
export const sectionOf = (key: string, pages: Record<string, string>): { page: string; section: number } | null => {
  const s = HELP_SECTIONS[key];
  const text = s ? pages[s.page] : undefined;
  if (!s || text === undefined) return null;
  const at = sectionHeadings(text).indexOf(s.heading);
  return at >= 0 ? { page: s.page, section: at } : null;
};

/** The page that says what a kind of thing is, where there is one. */
export const KIND_HELP: Partial<Record<string, string>> = {
  module: 'workspace',
  window: 'workspace',
  mod: 'mod-list',
};

export interface HelpQuery {
  /** `data-help` ids from the element clicked up, nearest first. */
  keys: string[];
  /** What the thing is (menuSubject), when found. */
  kind?: string | null;
  /** Its name, for the "still to write" note. */
  label?: string | null;
  /** Right-clicked inside the help itself: the screen's page, nothing noted. */
  inHelp?: boolean;
  from?: Element | null;
}

export interface HelpAnswer {
  page: string;
  /** The `ui:` id to show in the page (scrolled to, lit on screen). */
  focus?: string;
  key?: string;
  /** The section to scroll to (0 the page's first "##"/"###" heading). */
  section?: number;
  /** What has no help yet, to note. */
  missing: string[];
  /** Which rule found it. */
  by: 'marker' | 'section' | 'claim' | 'kind' | 'screen';
}

/** Kinds whose name is the player's own content (a mod's, a log line's): left out of the note. */
const PRIVATE_KINDS = new Set(['mod', 'row', 'line', 'image', 'stat', 'input', 'search']);

/** The note for a thing with no help: screen page, kind, and its name for the app's own controls. */
export const missingKeyOf = (q: HelpQuery, screenPage: string): string => {
  const kind = q.kind || 'place';
  const name = !PRIVATE_KINDS.has(kind) && q.label ? q.label.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
  return `${screenPage}/${kind}${name ? `: ${name}` : ''}`;
};

/**
 * Which help a right-click's Help opens: the nearest marker a page links or a section is, else the kind's page,
 * else the screen's. Markers no page links are noted as missing; so is the thing when only the
 * screen's page is left.
 */
export const resolveHelp = (q: HelpQuery, pages: Record<string, string>, screenPage: string, claim?: (id: string) => string | null): HelpAnswer => {
  const missing: string[] = [];
  if (q.inHelp) return { page: screenPage, missing, by: 'screen' };
  for (const key of q.keys) {
    const page = pageOfHelpId(key, pages, screenPage);
    if (page) return { page, focus: key, key, missing, by: 'marker' };
    const at = sectionOf(key, pages);
    if (at) return { page: at.page, section: at.section, key, missing, by: 'section' };
    const claimed = claim?.(key);
    if (claimed && pages[claimed] !== undefined) return { page: claimed, key, missing, by: 'claim' };
    missing.push(key);
  }
  const kindPage = q.kind ? KIND_HELP[q.kind] : undefined;
  if (kindPage && pages[kindPage] !== undefined) return { page: kindPage, missing, by: 'kind' };
  if (q.keys.length === 0) missing.push(missingKeyOf(q, screenPage));
  return { page: screenPage, missing, by: 'screen' };
};

export interface ZoneNode {
  closest(selector: string): unknown;
}

export const HELP_ONLY_ZONES = '[data-help-panel], [data-help^="settings."], [data-look-tab="SETTINGS"]';

export const helpOnlyZone = (node: ZoneNode | null | undefined): boolean => !!node?.closest?.(HELP_ONLY_ZONES);

export const opensMenu = (itemCount: number, helpOnly: boolean): boolean => itemCount > 0 || helpOnly;

export const HELP_FOR_EVENT = 'pzms-help-for';
/**
 * Opens the help on the thing a right-click was on (the menus' Help): the help column resolves it
 * for the screen in front (`resolveHelp`), scrolls to it and lights it, and notes what is missing.
 */
export const openHelpFor = (q: HelpQuery) => window.dispatchEvent(new CustomEvent<HelpQuery>(HELP_FOR_EVENT, { detail: q }));

// ---- the "still to write" note ----

export interface MissingHelp {
  key: string;
  /** How many times Help was asked for it. */
  count: number;
  /** Last time, ms. */
  at: number;
}

export const MISSING_HELP_KEY = 'pz_help_missing';
export const MISSING_HELP_CAP = 100;
export const MISSING_HELP_EVENT = 'pzms-help-missing';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const storeOf = (): Store | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export const readMissingHelp = (store: Store | null = storeOf()): MissingHelp[] => {
  try {
    const raw = JSON.parse(store?.getItem(MISSING_HELP_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((m) => m && typeof m.key === 'string' && m.key && typeof m.count === 'number' && typeof m.at === 'number')
      .map((m) => ({ key: String(m.key).slice(0, 120), count: Math.max(1, Math.floor(m.count)), at: m.at }));
  } catch {
    return [];
  }
};

/** Logged once per session per key. */
const loggedThisSession = new Set<string>();

/**
 * Notes keys with no help: counted, newest first, at most MISSING_HELP_CAP (the oldest go). Each
 * key is written to the log (`log`) the first time this session.
 */
export const recordMissingHelp = (keys: string[], log: (text: string) => void, now = Date.now(), store: Store | null = storeOf(), logged: Set<string> = loggedThisSession): MissingHelp[] => {
  const list = readMissingHelp(store);
  for (const key of keys) {
    if (!key) continue;
    const had = list.findIndex((m) => m.key === key);
    const entry = had >= 0 ? { ...list[had], count: list[had].count + 1, at: now } : { key, count: 1, at: now };
    if (had >= 0) list.splice(had, 1);
    list.unshift(entry);
    if (!logged.has(key)) {
      logged.add(key);
      log(`Help still to write: ${key}`);
    }
  }
  const out = list.slice(0, MISSING_HELP_CAP);
  if (keys.length > 0) {
    try {
      store?.setItem(MISSING_HELP_KEY, JSON.stringify(out));
    } catch {
      // the session keeps none
    }
  }
  return out;
};


/** The note as a help page. */
export const MISSING_HELP_PAGE = 'help-to-write';

export const missingHelpMarkdown = (t: (k: string) => string, list: MissingHelp[]): string =>
  [`# ${t('help.todo.title')}`, '', t('help.todo.intro'), '', ...list.map((m) => `- \`${m.key}\` (${m.count})`)].join('\n');
