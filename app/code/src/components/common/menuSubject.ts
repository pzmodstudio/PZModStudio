import { PLACE_LOOK_SCOPES, type LookScope } from './menuLook';

/**
 * What a right-click was on, so the menu offers that thing's options first.
 *
 * From the element clicked, up to the element whose menu is opening (its `onContextMenu`), the
 * nearest one that says what it is: `data-menu-subject="<kind>"` (with `data-menu-label` for its
 * name), or what it plainly is (a button, a picture, a row, a link, a text field, a list to choose
 * from). Its own items come first, then the place's after a line, said once.
 *
 * A text field with text selected keeps the browser's own cut, copy and paste; without a
 * selection it is the app's: cut, copy, paste, select all, clear, and the field's own items.
 * A list to choose from (a `<select>`, a row of chips that toggle in a `role="group"`, tabs) offers
 * its options directly and, when one is marked `data-menu-default`, going back to it.
 *
 * Pure: the element is read through the few fields below, so tests can hand in plain objects.
 */

export type SubjectKind =
  | 'button' | 'mod' | 'module' | 'card' | 'panel' | 'banner' | 'background' | 'row' | 'image' | 'window'
  | 'input' | 'search' | 'filter' | 'sort' | 'choice' | 'pager' | 'tab' | 'line' | 'stat' | 'link';
export const SUBJECT_KINDS: SubjectKind[] = [
  'button', 'mod', 'module', 'card', 'panel', 'banner', 'background', 'row', 'image', 'window',
  'input', 'search', 'filter', 'sort', 'choice', 'pager', 'tab', 'line', 'stat', 'link',
];

/** The little of an element the resolver reads. */
export interface SubjectNode {
  tagName: string;
  parentElement: SubjectNode | null;
  getAttribute(name: string): string | null;
  textContent?: string | null;
  isContentEditable?: boolean;
  classList?: { contains(c: string): boolean };
  querySelector?(sel: string): SubjectNode | null;
  querySelectorAll?(sel: string): ArrayLike<SubjectNode>;
  disabled?: boolean;
  /** A text field's or a list's value. */
  value?: string;
  readOnly?: boolean;
  /** A `<select>`'s options. */
  options?: ArrayLike<{ value: string; text: string; disabled?: boolean }>;
}

export interface FoundSubject {
  kind: SubjectKind;
  el: SubjectNode;
  /**
   * It is the element whose menu opens (or holds it, or fills it: a tile's button): its items are
   * already the menu's; only its kind names the centre.
   */
  own: boolean;
  /** Said by `data-menu-subject` (not guessed from the tag). */
  explicit: boolean;
  /** In a group (filter chips, tabs, pages): the one of them right-clicked; `el` is the group. */
  part?: SubjectNode;
}

const attr = (el: SubjectNode, n: string) => el.getAttribute(n);
const isKind = (v: string | null): v is SubjectKind => !!v && (SUBJECT_KINDS as string[]).includes(v);

const TEXT_TYPES = new Set(['', 'text', 'search', 'email', 'url', 'tel', 'password', 'number']);
const ROW_ROLES = new Set(['row', 'listitem', 'option', 'treeitem']);
/** Kinds that hold options or pages: a button inside one is one of them. */
const GROUP_KINDS = new Set<SubjectKind>(['filter', 'sort', 'choice', 'tab', 'pager']);
const LIST_KINDS = new Set<SubjectKind>(['filter', 'sort', 'choice']);

const tagOf = (el: SubjectNode) => (el.tagName || '').toUpperCase();

/** A field to type in (not a tick, a slider, a colour). */
export const isTextField = (el: SubjectNode): boolean => {
  const tag = tagOf(el);
  if (tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') return TEXT_TYPES.has((attr(el, 'type') ?? '').toLowerCase());
  return !!el.isContentEditable || attr(el, 'contenteditable') === 'true';
};

/** What this one element is, when it says or plainly is something; null to keep walking. */
const kindOf = (el: SubjectNode): { kind: SubjectKind | 'none'; explicit: boolean } | null => {
  const tag = tagOf(el);
  if (el.classList?.contains('monaco-editor')) return { kind: 'none', explicit: true };
  const said = attr(el, 'data-menu-subject');
  if (said === 'none') return { kind: 'none', explicit: true };
  if (isTextField(el)) {
    const search = said === 'search' || attr(el, 'data-screen-search') !== null || (attr(el, 'type') ?? '').toLowerCase() === 'search' || attr(el, 'role') === 'searchbox';
    return { kind: search ? 'search' : 'input', explicit: said === 'search' || said === 'input' };
  }
  if (tag === 'SELECT') return isKind(said) && LIST_KINDS.has(said) ? { kind: said, explicit: true } : { kind: 'choice', explicit: false };
  if (tag === 'INPUT') {
    const type = (attr(el, 'type') ?? '').toLowerCase();
    return type === 'checkbox' || type === 'radio' ? { kind: 'button', explicit: false } : null;
  }
  if (tag === 'TEXTAREA') return null;
  if (isKind(said)) return { kind: said, explicit: true };
  const role = attr(el, 'role');
  if (role === 'menuitem' || role === 'menu') return { kind: 'none', explicit: true };
  if (tag === 'BUTTON' || role === 'button' || role === 'switch' || role === 'tab' || role === 'radio') return { kind: 'button', explicit: false };
  if (tag === 'A' && attr(el, 'href')) return { kind: 'link', explicit: false };
  // A figure the app shows big (its text role, `pz-number`): copy it.
  if (el.classList?.contains('pz-number')) return { kind: 'stat', explicit: false };
  if (tag === 'IMG') return { kind: 'image', explicit: false };
  if (tag === 'TR' || (role && ROW_ROLES.has(role))) return { kind: 'row', explicit: false };
  return null;
};

/** One of a set that toggles: pressed, ticked, selected, the current page. */
const isToggle = (el: SubjectNode) =>
  attr(el, 'aria-pressed') !== null || attr(el, 'aria-checked') !== null || attr(el, 'aria-selected') !== null || attr(el, 'role') === 'tab' || attr(el, 'role') === 'radio';

/**
 * The group a button is one of: a part marked `pager` a few levels up, or, for one of a set that
 * toggles, a part marked `filter|sort|choice|tab` or a `tablist`, `radiogroup` or `group`. Another subject in between
 * (a card) keeps the button its own.
 */
const groupOf = (btn: SubjectNode, stop: SubjectNode | null): { kind: SubjectKind; el: SubjectNode; explicit: boolean } | null => {
  const toggle = isToggle(btn);
  let n = btn.parentElement;
  for (let depth = 0; n && depth < 4; depth++, n = n.parentElement) {
    const said = attr(n, 'data-menu-subject');
    // A pager takes all its buttons; a list only those that toggle (its "New list" button stays a button).
    if (isKind(said) && GROUP_KINDS.has(said)) return toggle || said === 'pager' ? { kind: said, el: n, explicit: true } : null;
    if (said) return null;
    const role = attr(n, 'role');
    if (toggle && role === 'tablist') return { kind: 'tab', el: n, explicit: false };
    if (toggle && (role === 'radiogroup' || role === 'group')) return { kind: 'choice', el: n, explicit: false };
    if (n === stop) return null;
  }
  return null;
};

const isWithin = (el: SubjectNode, outer: SubjectNode | null) => {
  for (let n: SubjectNode | null = el; n; n = n.parentElement) if (n === outer) return true;
  return false;
};

/**
 * The nearest subject from `target` up to `stop` (the element whose menu opens; null: the whole
 * page). `fills(el, stop)`: the element covers (nearly) all of `stop`, the thing's face, not a
 * part of it (a tile's button). Null: nothing says what it is (or a code editor, or `none`).
 */
export const findSubject = (target: SubjectNode | null, stop: SubjectNode | null, fills: (el: SubjectNode, stop: SubjectNode) => boolean = () => false): FoundSubject | null => {
  // A menu opened from a portal (not under its element in the page): the whole way up counts.
  const bounded = !!stop && !!target && isWithin(target, stop);
  // Inside a code editor or a part marked `none`, nothing is resolved, whatever is in there.
  for (let el = target; el; el = el.parentElement) if (el.classList?.contains('monaco-editor') || attr(el, 'data-menu-subject') === 'none') return null;
  for (let el = target; el; el = el.parentElement) {
    const k = kindOf(el);
    if (k) {
      if (k.kind === 'none') return null;
      if (k.kind === 'input' || k.kind === 'search') return { kind: k.kind, el, own: false, explicit: k.explicit };
      if (k.kind === 'button' && !(bounded && el === stop)) {
        const g = groupOf(el, bounded ? stop : null);
        if (g) return { kind: g.kind, el: g.el, part: el, own: bounded && g.el === stop, explicit: g.explicit };
      }
      const own = bounded && (el === stop || (!k.explicit && fills(el, stop!)));
      return { kind: k.kind, el, own, explicit: k.explicit };
    }
    if (bounded && el === stop) return null;
  }
  return null;
};

const squash = (s: string | null | undefined, max = 60) => {
  const t = (s ?? '').replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
};

/** An option of a list or a group: what it says. */
const optionText = (el: SubjectNode) => squash(attr(el, 'data-menu-label') || attr(el, 'aria-label') || el.textContent || attr(el, 'title'));

/** One choice of a list (`<select>`) or of a group of toggles. */
export interface SubjectOption {
  label: string;
  current: boolean;
  /** Marked `data-menu-default` (the option itself, or the list's value). */
  isDefault: boolean;
  disabled: boolean;
  /** A group's option, to click; a list's option has its `value` instead. */
  node?: SubjectNode;
  value?: string;
}

const OPTION_SELECTOR = 'button, [role="tab"], [role="radio"], [role="option"]';

/** The options of a list or a group of toggles; none for anything else (a pager, a card). */
export const subjectOptions = (f: FoundSubject): SubjectOption[] => {
  const el = f.el;
  if (tagOf(el) === 'SELECT') {
    const def = attr(el, 'data-menu-default');
    return Array.from(el.options ?? []).map((o) => ({ label: squash(o.text), value: o.value, current: o.value === el.value, isDefault: def !== null && o.value === def, disabled: !!o.disabled }));
  }
  if (!(f.kind === 'filter' || f.kind === 'sort' || f.kind === 'choice' || f.kind === 'tab')) return [];
  const all = Array.from(el.querySelectorAll?.(OPTION_SELECTOR) ?? []);
  const toggles = all.filter(isToggle);
  const nodes = toggles.length > 0 ? toggles : all;
  return nodes.map((n) => ({
    label: optionText(n),
    node: n,
    current: attr(n, 'aria-pressed') === 'true' || attr(n, 'aria-checked') === 'true' || attr(n, 'aria-selected') === 'true' || (attr(n, 'aria-current') ?? 'false') !== 'false',
    isDefault: attr(n, 'data-menu-default') !== null,
    disabled: !!n.disabled || attr(n, 'aria-disabled') === 'true',
  })).filter((o) => o.label);
};

/** Its name: `data-menu-label`, else what it shows (a button's words, a picture's description, a panel's heading). */
export const subjectLabel = (f: FoundSubject): string => {
  const el = f.el;
  // One of a group: the one right-clicked ("Filter: Vehicles"), unless the group names itself.
  if (f.part && f.kind !== 'pager') {
    const part = optionText(f.part);
    if (part) return part;
  }
  const said = attr(el, 'data-menu-label');
  if (said) return squash(said);
  switch (f.kind) {
    case 'button':
      return squash(attr(el, 'aria-label') || el.textContent || attr(el, 'title'));
    case 'image':
      return squash(attr(el, 'alt') || attr(el, 'title'));
    case 'panel':
    case 'card':
    case 'banner': {
      const h = el.querySelector?.('h1, h2, h3, h4, .pz-heading, .pz-page-title');
      return squash(h?.textContent || attr(el, 'aria-label'));
    }
    case 'row':
    case 'line':
    case 'stat':
    case 'link':
      return squash(attr(el, 'aria-label') || el.textContent || attr(el, 'href'));
    case 'input':
    case 'search':
      return squash(attr(el, 'aria-label') || attr(el, 'placeholder') || attr(el, 'title'));
    case 'filter':
    case 'sort':
    case 'choice':
    case 'tab': {
      // A list: what it shows now ("Sort: Most subscribed").
      const now = subjectOptions(f).find((o) => o.current);
      return now?.label || squash(attr(el, 'aria-label') || attr(el, 'title'));
    }
    default:
      return squash(attr(el, 'aria-label'));
  }
};

/** Its help line, when it has one apart from its name. */
export const subjectHelp = (f: FoundSubject): string => {
  const help = squash(attr(f.el, 'title') || attr(f.el, 'aria-description'), 400);
  return help && help !== subjectLabel(f) ? help : '';
};

/** "Button: Auto-sort"; the kind alone when it has no name. */
export const namedSubject = (t: (k: string, o?: Record<string, unknown>) => string, kind: SubjectKind, label: string) =>
  label ? t('contextMenu.subject.named', { kind: t(`contextMenu.kind.${kind}`), name: label }) : t(`contextMenu.kind.${kind}`);

/** An item as the menus build it (ContextMenu's MenuItem, without React). */
export interface SubjectMenuItem {
  label: string;
  onSelect: () => void;
  title?: string;
  slot?: string;
  separatorBefore?: boolean;
  disabled?: boolean;
  disabledReason?: string;
  children?: SubjectMenuItem[];
  /** A look item and whose look it opens (menuLook): a place's own (screen, window, card) or a kind's. */
  lookScope?: LookScope;
  comesBack?: boolean;
  icon?: unknown;
  tone?: string;
}

/** What a text field's items do (ContextMenu does them on the real field). */
export interface FieldActions {
  cut: (el: SubjectNode) => void;
  paste: (el: SubjectNode) => void;
  selectAll: (el: SubjectNode) => void;
  clear: (el: SubjectNode) => void;
}

export interface SubjectActions {
  press: () => void;
  copy: (text: string) => void;
  openAppearance: () => void;
  /** Click one option of a group. */
  pick?: (option: SubjectNode) => void;
  /** Set a list (`<select>`) to a value, as if chosen. */
  choose?: (list: SubjectNode, value: string) => void;
  field?: FieldActions;
}

export type SubjectIcon =
  | 'press' | 'copy' | 'look' | 'cut' | 'paste' | 'selectAll' | 'clear' | 'pick' | 'current' | 'reset' | 'open' | 'link';

/** Past this many options, they wait in one "Choose…" group so the ring keeps room. */
export const OPTIONS_INLINE = 6;

/** A text field's own items: cut, copy, paste, select all, clear, as far as each makes sense. */
export const fieldItems = (f: FoundSubject, t: (k: string) => string, field: FieldActions, copy: (text: string) => void, icons: Partial<Record<SubjectIcon, unknown>> = {}): SubjectMenuItem[] => {
  const el = f.el;
  const value = el.value ?? el.textContent ?? '';
  const readOnly = !!el.readOnly || attr(el, 'readonly') !== null || !!el.disabled;
  const secret = (attr(el, 'type') ?? '').toLowerCase() === 'password';
  const out: SubjectMenuItem[] = [];
  if (value && !readOnly && !secret) out.push({ label: t('contextMenu.field.cut'), icon: icons.cut, onSelect: () => field.cut(el) });
  if (value && !secret) out.push({ label: t('contextMenu.field.copy'), icon: icons.copy, onSelect: () => copy(value) });
  if (!readOnly) out.push({ label: t('contextMenu.field.paste'), icon: icons.paste, onSelect: () => field.paste(el) });
  if (value) out.push({ label: t('contextMenu.field.selectAll'), icon: icons.selectAll, onSelect: () => field.selectAll(el) });
  if (value && !readOnly) out.push({ label: t(f.kind === 'search' ? 'contextMenu.field.clearSearch' : 'contextMenu.field.clear'), icon: icons.clear, tone: 'danger', onSelect: () => field.clear(el) });
  return out;
};

/**
 * A list's or a group's items: each option to pick directly (the one chosen now ticked), past
 * `OPTIONS_INLINE` in one "Choose…" group; then back to the default when one is marked and it is
 * not the one chosen.
 */
export const optionItems = (f: FoundSubject, t: (k: string) => string, a: SubjectActions, icons: Partial<Record<SubjectIcon, unknown>> = {}): SubjectMenuItem[] => {
  const opts = subjectOptions(f);
  const choose = (o: SubjectOption) => () => {
    if (o.node) a.pick?.(o.node);
    else if (o.value !== undefined) a.choose?.(f.el, o.value);
  };
  const off = !!f.el.disabled;
  const picks: SubjectMenuItem[] = opts
    .filter((o) => !o.disabled)
    .map((o) => ({
      label: o.current ? `✓ ${o.label}` : o.label,
      icon: o.current ? icons.current : icons.pick,
      ...(o.current ? { title: t('contextMenu.option.current') } : {}),
      ...(off ? { disabled: true, disabledReason: t('contextMenu.unavailable') } : {}),
      onSelect: choose(o),
    }));
  const out: SubjectMenuItem[] = picks.length > OPTIONS_INLINE ? [{ label: t('contextMenu.option.choose'), icon: icons.pick, children: picks, onSelect: () => undefined }] : picks;
  const def = opts.find((o) => o.isDefault);
  if (def && !def.current && !off) {
    const key = f.kind === 'filter' || f.kind === 'sort' ? f.kind : 'choice';
    out.push({ label: t(`contextMenu.option.reset.${key}`), title: def.label, icon: icons.reset, separatorBefore: out.length > 0, onSelect: choose(def) });
  }
  return out;
};

/**
 * The subject's own items. A button: press it (its help on hover), copy its words and its help,
 * and the look of buttons (they follow the app's look: Settings > Appearance). A panel, card or
 * banner: copy its title (its look is the place's, see `combineSubjectMenu`). A row or a line:
 * copy its text. A picture: copy its description, and its address when it is on the web. A link:
 * open it, copy its address. A text field: cut, copy, paste, select all, clear. A list or a group
 * of toggles: its options and its default.
 */
export const subjectItems = (f: FoundSubject, t: (k: string) => string, a: SubjectActions, icons: Partial<Record<SubjectIcon, unknown>> = {}): SubjectMenuItem[] => {
  const label = subjectLabel(f);
  const help = subjectHelp(f);
  const out: SubjectMenuItem[] = [];
  const copy = (key: string, text: string) => text && out.push({ label: t(key), icon: icons.copy, onSelect: () => a.copy(text) });
  switch (f.kind) {
    case 'button': {
      const off = !!f.el.disabled || attr(f.el, 'aria-disabled') === 'true';
      out.push({ label: t('contextMenu.subject.press'), title: help || label || undefined, icon: icons.press, tone: 'go', disabled: off, disabledReason: off ? t('contextMenu.unavailable') : undefined, onSelect: a.press });
      copy('contextMenu.subject.copyText', label);
      copy('contextMenu.subject.copyHelp', help);
      out.push({ label: t('contextMenu.subject.buttonLook'), title: t('contextMenu.subject.buttonLookTitle'), icon: icons.look, tone: 'look', lookScope: 'buttons', onSelect: a.openAppearance });
      break;
    }
    case 'panel':
    case 'card':
    case 'banner':
      copy('contextMenu.subject.copyTitle', label);
      break;
    case 'row':
      copy('contextMenu.subject.copyText', squash(f.el.textContent || label, 400));
      break;
    case 'line':
      copy('contextMenu.line.copy', attr(f.el, 'data-menu-text') || squash(f.el.textContent || label, 4000));
      break;
    case 'stat':
      copy('contextMenu.stat.copy', attr(f.el, 'data-menu-text') || squash(f.el.textContent || label, 400));
      break;
    case 'link': {
      out.push({ label: t('contextMenu.link.open'), icon: icons.open, tone: 'go', onSelect: a.press });
      const href = attr(f.el, 'href') ?? '';
      if (/^https?:\/\//i.test(href)) copy('contextMenu.link.copy', href);
      break;
    }
    case 'image': {
      copy('contextMenu.subject.copyImageText', label);
      const src = attr(f.el, 'src') ?? '';
      if (/^https?:\/\//i.test(src)) copy('contextMenu.subject.copyImageLink', src);
      break;
    }
    case 'input':
    case 'search':
      if (a.field) out.push(...fieldItems(f, t, a.field, a.copy, icons));
      break;
    case 'filter':
    case 'sort':
    case 'choice':
    case 'tab':
      out.push(...optionItems(f, t, a, icons));
      break;
    default:
      break;
  }
  return out;
};

/**
 * The subject's items with those its component offered (`offerSubjectItems`): an offered item
 * with the same label takes the found one's place (the component knows better what "Clear search"
 * must also undo), the rest follow.
 */
export const withSubjectOffers = <T extends SubjectMenuItem>(found: T[], offered: T[]): T[] => {
  if (offered.length === 0) return found;
  const byLabel = new Map(offered.map((i) => [i.label, i]));
  const used = new Set<string>();
  const out = found.map((i) => {
    const o = byLabel.get(i.label);
    if (!o) return i;
    used.add(i.label);
    return o;
  });
  const rest = offered.filter((i) => !used.has(i.label));
  return [...out, ...rest.map((i, n) => (n === 0 && out.length > 0 && !i.separatorBefore ? { ...i, separatorBefore: true } : i))];
};

/**
 * A pager's items: first, previous, next, last, and go to a page (`ask` asks which); only those
 * that lead somewhere.
 */
export const pagerItems = (
  page: number,
  pages: number,
  go: (page: number) => void,
  t: (k: string, o?: Record<string, unknown>) => string,
  ask?: () => void,
  icons: Partial<Record<'first' | 'previous' | 'next' | 'last' | 'goTo', unknown>> = {},
): SubjectMenuItem[] => {
  const out: SubjectMenuItem[] = [];
  if (pages <= 1) return out;
  if (page > 1) {
    out.push({ label: t('contextMenu.pager.first'), icon: icons.first, onSelect: () => go(1) });
    out.push({ label: t('contextMenu.pager.previous'), icon: icons.previous, onSelect: () => go(page - 1) });
  }
  if (page < pages) {
    out.push({ label: t('contextMenu.pager.next'), icon: icons.next, onSelect: () => go(page + 1) });
    out.push({ label: t('contextMenu.pager.last', { count: pages }), icon: icons.last, onSelect: () => go(pages) });
  }
  if (ask && pages > 2) out.push({ label: t('contextMenu.pager.goTo'), icon: icons.goTo, onSelect: ask });
  return out;
};

/** A page number typed by the player, within 1…pages; null when it is not one. */
export const parsePage = (text: string | null | undefined, pages: number): number | null => {
  const n = Number(String(text ?? '').trim());
  return Number.isInteger(n) && n >= 1 && n <= pages ? n : null;
};

/** Two rings hold fifteen: seven and "More…", then eight. */
export const TWO_RINGS = 15;
/** What a menu's own items may take of them: one place is every menu's Help (menuHelp). */
export const MENU_ROOM = TWO_RINGS - 1;

/**
 * The subject's items first, then the place's after a line, each said once. The place's look
 * ("Look…") is named for whose it is ("Look of this screen…"); for a panel, card or banner it
 * becomes theirs ("Look of this panel…", first): a panel follows its screen's or window's look.
 * Past two rings (Help's place kept), the place's items wait in one group (`placeLabel`), so the subject's stay on
 * the first ring.
 */
export const combineSubjectMenu = <T extends SubjectMenuItem>(
  own: T[],
  rest: T[],
  kind: SubjectKind,
  t: (k: string) => string,
  placeLabel?: string,
): T[] => {
  let mine = [...own];
  let place = [...rest];
  const look = place.find((i) => i.lookScope && PLACE_LOOK_SCOPES.includes(i.lookScope));
  if (look) {
    if (kind === 'panel' || kind === 'card' || kind === 'banner') {
      const scope = look.lookScope;
      const own = scope === 'card' ? { label: look.label, title: look.title } : { label: t(`contextMenu.subject.look.${kind}`), title: t(`contextMenu.subject.panelLookTitle.${scope}`) };
      mine = [...mine, { ...look, ...own, slot: undefined, separatorBefore: false }];
      place = place.filter((i) => i !== look);
    } else {
      place = place.map((i) => (i === look && look.lookScope !== 'card' ? { ...i, label: t(`contextMenu.look.${look.lookScope}`) } : i));
    }
  }
  if (mine.length === 0) return place;
  const seen = new Set(mine.map((i) => i.label));
  place = place.filter((i) => !seen.has(i.label));
  if (place.length === 0) return mine;
  const tail = place.map((i, n) => {
    const free = { ...i, separatorBefore: n === 0 ? true : i.separatorBefore };
    delete free.slot;
    return free;
  });
  if (mine.length + tail.length <= MENU_ROOM || !placeLabel) return [...mine, ...tail];
  const group = { label: `${placeLabel}…`, separatorBefore: true, children: place, onSelect: () => undefined } as unknown as T;
  return [...mine, group];
};

/**
 * The menu a right-click opens, from what was found under the pointer (`findSubject`) and the
 * items the element whose menu opens gave. `centre`: `keep` the subject that element gave (none
 * given: the thing found names it), `named` it prefixed with the kind it says it is, `found` the
 * thing found names it.
 *
 * The element whose menu opens (or a button that is its face) keeps its own items as they are,
 * slots and all: a group heading's right-click is the group's menu, never "Press" first. Something
 * inside it with nothing of its own to offer (a picture without a description) changes nothing.
 */
export const menuAtSubject = <T extends SubjectMenuItem>(
  found: FoundSubject | null,
  items: T[],
  ownItems: (f: FoundSubject) => T[],
  t: (k: string) => string,
  placeLabel?: string,
): { items: T[]; centre: 'keep' | 'named' | 'found' } => {
  if (!found) return { items, centre: 'keep' };
  if (found.own) return { items, centre: found.explicit ? 'named' : 'keep' };
  const own = ownItems(found);
  if (own.length === 0) return { items, centre: 'keep' };
  return { items: combineSubjectMenu<T>(own, items, found.kind, t, placeLabel), centre: 'found' };
};

/** A line with the `n` lines before and after it, as one text. */
export const linesAround = (lines: readonly string[], at: number, n = 5): string => lines.slice(Math.max(0, at - n), at + n + 1).join('\n');

/**
 * What to search for from a log line: its words without the time and level the game puts in front
 * ("[09-12-26 10:01:02.345] LOG  : General     f:0, t:1733, st:5> "), at most 80 characters.
 */
export const searchTextOfLine = (line: string): string => {
  let s = line.replace(/^\s*\[[^\]]*\]\s*/, '');
  s = s.replace(/^(LOG|WARN|ERROR|DEBUG|TRACE)\s*:\s*\S+\s+(f:\d+,\s*t:\d+,\s*st:[\d,]+>\s*)?/i, '');
  s = s.replace(/\s+/g, ' ').trim();
  return s.length <= 80 ? s : s.slice(0, 80).trimEnd();
};
