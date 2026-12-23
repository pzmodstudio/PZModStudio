import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppWindow as WindowIcon, ArrowUpDown, BookOpen, Check, ClipboardPaste, Copy, Eraser, ExternalLink, Filter, Flag, Gauge, Image as ImageIcon, LayoutDashboard, LayoutGrid, Link as LinkIcon,
  HelpCircle, ListChecks, Monitor, MoreHorizontal, MousePointerClick, Palette, PanelTop, PanelsTopLeft, Puzzle, RotateCcw, Rows3, Scissors, Search, TextCursorInput, TextQuote, TextSelect, CircleDot,
} from 'lucide-react';
import { Press, RADIAL_REACH, RadialMenu, startPress } from './RadialMenu';
import { withIcons } from './menuIcons';
import { MENU_STYLE_EVENT, MenuStyle, Slot, flattenGroups, opensAsRing, placeCenter, readMenuStyle } from './radialRules';
import { MenuStep, withOffered } from './menuPlace';
import { MenuTone, toneOf } from './menuTone';
import { playUi } from '../../services/uiSound';
import { FieldActions, FoundSubject, SubjectKind, SubjectNode, findSubject, isTextField, menuAtSubject, namedSubject, subjectItems, subjectLabel, withSubjectOffers } from './menuSubject';
import { goTo } from './goTo';
import { HELP_SLOT, HelpNode, HelpQuery, helpKeysFrom, helpOnlyZone, opensMenu, openHelpFor } from './menuHelp';
import { LOOK_OPEN_EVENT, LookScope, lookOwnerFor, lookOwnerKeys, withLookAndHelp } from './menuLook';
import { screenMenu } from '../../services/screenMenu';
import './menuFx.css';

/**
 * The app's own right-click menu.
 *
 * A webview comes with a browser menu (Reload, Inspect, Back) that has nothing to do with a mod
 * manager, so it is turned off everywhere except in text fields, where cut/copy/paste is the
 * point. Anywhere the app has something useful to offer, it offers that instead.
 */

export interface MenuItem {
  label: string;
  onSelect: () => void;
  icon?: React.ElementType;
  /** Shown greyed out, with the reason on hover. */
  disabled?: boolean;
  disabledReason?: string;
  /** A line on hover saying what the item does, when the label alone is not enough. */
  title?: string;
  /** Draws a line above this item. */
  separatorBefore?: boolean;
  /** Red, for anything that removes or undoes something. */
  danger?: boolean;
  /**
   * Its colour, when its icon does not already say what it does (menuTone: danger, good for
   * on/off, go for opening, look, fav, neutral). Unset: from `danger`, then the icon.
   */
  tone?: MenuTone;
  /**
   * Its direction in the radial menu, the same kind of action everywhere. Without one it fills a
   * free direction in list order (radialRules FILL_ORDER), so list the most used first; what does
   * not fit waits behind "More…".
   */
  slot?: Slot;
  /**
   * A group: on the ring it opens a ring of its own with these (their own slots kept), so a long
   * menu fits in two rings; in the list they stand in its place. `onSelect` is not called.
   */
  children?: MenuItem[];
  /**
   * It opens a panel ("Look…"): when that panel is closed with its own close button or Escape
   * (`menuPanelClosed(true)`), this menu comes back where it was, at the same ring.
   */
  comesBack?: boolean;
  /**
   * A look item and whose look it opens (menuLook). The place's own "Look…" (a screen's, a window's,
   * a Hub card's): right-clicking something inside it names whose look it is ("Look of this
   * screen…"), and a panel there offers it as its own. Every menu shows one look item at NE.
   */
  lookScope?: LookScope;
  /** Takes its `slot` before every other item (Help: always NW, Look: always NE on the first ring). */
  pinned?: boolean;
  /** A key that does the same, shown at the end of its row in the list ("F1"). */
  hint?: string;
}

/**
 * A group item for a long menu ("Order…", "Lists and profiles…"). Empty: nothing; one item: that
 * item itself, in the group's direction.
 */
export const menuGroup = (group: Omit<MenuItem, 'onSelect' | 'children'>, children: MenuItem[]): MenuItem[] => {
  if (children.length === 0) return [];
  if (children.length === 1) return [{ ...children[0], ...(group.slot ? { slot: group.slot } : {}), separatorBefore: group.separatorBefore ?? children[0].separatorBefore }];
  return [{ ...group, children, onSelect: () => undefined }];
};

/**
 * What `showContextMenu` takes: the element's own mouse event, or one made by a menu button
 * (`menuEventAt`) with where the list goes and, in `pointer`, where the click was (the ring's centre).
 */
export type MenuEvent = React.MouseEvent & { pointer?: { x: number; y: number } };

/** What was right-clicked, shown in the ring's centre so the player sees which thing the menu acts on. */
export interface MenuSubject {
  label: string;
  icon?: React.ElementType;
  /** A picture (a mod's preview) instead of the icon. */
  image?: string | null;
}

type ShowMenu = (event: MenuEvent, items: MenuItem[], subject?: MenuSubject) => void;

const ContextMenuContext = createContext<ShowMenu>(() => undefined);

/**
 * Items a thing offers for a right-click inside it (a mod's detail), put first in the menu the
 * place around it opens (the screen's, the window's): `offerMenuItems(e, items, subject)` from its
 * own onContextMenu, without stopping the event. Nothing around it opening a menu: they show alone.
 */
const offers = new WeakMap<Event, { items: MenuItem[]; subject?: MenuSubject }>();
const nativeOf = (e: MenuEvent | MouseEvent): Event | null => ((e as React.MouseEvent).nativeEvent as Event | undefined) ?? (e instanceof Event ? e : null);
export const offerMenuItems = (event: React.MouseEvent, items: MenuItem[], subject?: MenuSubject) => {
  const native = nativeOf(event);
  if (native && items.length > 0) offers.set(native, { items, ...(subject ? { subject } : {}) });
};

/**
 * Items of the thing right-clicked itself (a search field's "Clear search", a pager's "Last
 * page", a filter row's "Reset all filters"), joined to what it is found to be (menuSubject): they
 * come with its own items, before the place's. Called from its own onContextMenu without stopping
 * the event; offered again further up (the filter row around a field), they add on after.
 */
const subjectOffers = new WeakMap<Event, MenuItem[]>();
export const offerSubjectItems = (event: React.MouseEvent, items: MenuItem[]) => {
  const native = nativeOf(event);
  if (!native || items.length === 0) return;
  const had = subjectOffers.get(native) ?? [];
  const seen = new Set(had.map((i) => i.label));
  subjectOffers.set(native, [...had, ...items.filter((i) => !seen.has(i.label))]);
};

/**
 * What marks an element as a subject of the right-click menu: its kind, its name, and the items
 * it adds (built when the menu opens). Spread on the element: `<nav {...menuSubjectProps('pager', …)}>`.
 */
export const menuSubjectProps = (kind: SubjectKind, label?: string | null, items?: () => MenuItem[]) => ({
  'data-menu-subject': kind,
  ...(label ? { 'data-menu-label': label } : {}),
  ...(items ? { onContextMenu: (e: React.MouseEvent) => offerSubjectItems(e, items()) } : {}),
});

/** Where the last menu was when an item that `comesBack` was picked from it. */
interface Return {
  target: Element;
  x: number;
  y: number;
  ring: { cx: number; cy: number } | null;
  path: MenuStep[] | null;
}
let bringBack: ((back: boolean) => void) | null = null;

/**
 * A panel a menu item opened (`comesBack`) has closed: with `back` (its close button, Escape)
 * the menu opens again where it was, built anew; any other way (a click elsewhere, a choice that
 * moved things) only forgets it.
 */
export const menuPanelClosed = (back: boolean) => bringBack?.(back);

/** `showContextMenu(event, items, subject?)` — call it from an element's `onContextMenu`. */
export const useContextMenu = () => useContext(ContextMenuContext);

const helpOnlyMarks = new WeakSet<Event>();

let menuIds = 0;
/** The menus' closing fade, in ms (none under reduced motion). */
const FADE_MS = 100;
const motionReduced = () => typeof document !== 'undefined' && document.documentElement.getAttribute('data-motion') === 'reduced';

const copyText = (text: string) => {
  void navigator.clipboard?.writeText(text).catch(() => undefined);
};

/** The text field a right-click is in (not a tick or a slider), if any. */
const textFieldAt = (target: EventTarget | null): HTMLElement | null => {
  const el = target as HTMLElement | null;
  if (!el || !el.closest) return null;
  const field = el.closest<HTMLElement>('input, textarea, [contenteditable="true"], [contenteditable=""]');
  return field && isTextField(field as unknown as SubjectNode) ? field : null;
};

/** Text is selected in that field. */
const hasSelection = (field: HTMLElement): boolean => {
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
    try {
      return field.selectionStart !== null && field.selectionStart !== field.selectionEnd;
    } catch {
      return false;
    }
  }
  const sel = window.getSelection?.();
  return !!sel && !sel.isCollapsed && !!sel.anchorNode && field.contains(sel.anchorNode);
};

/**
 * The browser's own menu stays where it is the point: text selected in a field (cut, copy, paste
 * of that text), a code editor, a part marked `none`. A field with nothing selected gets the app's
 * (cut, copy, paste, select all, clear, and the field's own items).
 */
const leaveToBrowser = (target: EventTarget | null): boolean => {
  const field = textFieldAt(target);
  if (!field) return false;
  if (field.closest('.monaco-editor, [data-menu-subject="none"]')) return true;
  return hasSelection(field);
};

/** Puts text where the caret is in a field (replacing what is selected), the way typing does: undo and React's onChange keep working. */
const insertInField = (el: HTMLElement, text: string) => {
  el.focus({ preventScroll: true });
  const done = text ? document.execCommand?.('insertText', false, text) : document.execCommand?.('delete');
  if (done) return;
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const v = el.value;
    let from = v.length;
    let to = v.length;
    try {
      from = el.selectionStart ?? v.length;
      to = el.selectionEnd ?? v.length;
    } catch {
      // A field without a caret (a number): the end.
    }
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, v.slice(0, from) + text + v.slice(to));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    el.textContent = text;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
};

const selectAllIn = (el: HTMLElement) => {
  el.focus({ preventScroll: true });
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    el.select();
    return;
  }
  const range = document.createRange();
  range.selectNodeContents(el);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
};

const fieldValue = (el: HTMLElement) => (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value : el.textContent ?? '');

/** A text field's cut, paste, select all and clear, on the real field. */
const FIELD: FieldActions = {
  cut: (node) => {
    const el = node as unknown as HTMLElement;
    copyText(fieldValue(el));
    selectAllIn(el);
    insertInField(el, '');
  },
  paste: (node) => {
    const el = node as unknown as HTMLElement;
    const read = navigator.clipboard?.readText?.();
    if (!read) {
      el.focus({ preventScroll: true });
      document.execCommand?.('paste');
      return;
    }
    read.then(
      (text) => insertInField(el, text),
      () => {
        el.focus({ preventScroll: true });
        document.execCommand?.('paste');
      },
    );
  },
  selectAll: (node) => selectAllIn(node as unknown as HTMLElement),
  clear: (node) => {
    const el = node as unknown as HTMLElement;
    selectAllIn(el);
    insertInField(el, '');
  },
};

/** The text selected on the page inside `el` (not in a field), if any. */
const selectedTextIn = (el: HTMLElement): string => {
  const sel = window.getSelection?.();
  if (!sel || sel.isCollapsed || !sel.anchorNode || !el.contains?.(sel.anchorNode)) return '';
  return sel.toString().trim();
};

/** A list (`<select>`) set to a value as if chosen: React's onChange hears it. */
const chooseIn = (node: SubjectNode, value: string) => {
  const el = node as unknown as HTMLSelectElement;
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(el, value);
  el.dispatchEvent(new Event('change', { bubbles: true }));
};

/** The icon the centre shows for a thing found by what it is (menuSubject). */
const KIND_ICON: Record<SubjectKind, React.ElementType> = {
  button: MousePointerClick, mod: Puzzle, module: LayoutGrid, card: LayoutDashboard, panel: PanelTop, banner: Flag, background: Monitor, row: Rows3, image: ImageIcon, window: WindowIcon,
  input: TextCursorInput, search: Search, filter: Filter, sort: ArrowUpDown, choice: ListChecks, pager: BookOpen, tab: PanelsTopLeft, line: TextQuote, stat: Gauge, link: LinkIcon,
};

/** The icons of a subject's own items. */
const ITEM_ICONS = {
  press: MousePointerClick, copy: Copy, look: Palette, cut: Scissors, paste: ClipboardPaste, selectAll: TextSelect, clear: Eraser,
  pick: CircleDot, current: Check, reset: RotateCcw, open: ExternalLink, link: LinkIcon,
};

/** A button that is (nearly) all of the thing whose menu opens is that thing's face (a tile), not a part of it. */
const fillsBox = (el: SubjectNode, stop: SubjectNode) => {
  const a = (el as unknown as Element).getBoundingClientRect?.();
  const b = (stop as unknown as Element).getBoundingClientRect?.();
  if (!a || !b || b.width * b.height <= 0) return false;
  return (a.width * a.height) / (b.width * b.height) >= 0.8;
};

/** What a right-click at `target` was on, up to `stop` (the element whose menu opens; null: the page). */
const subjectAt = (target: EventTarget | null, stop: EventTarget | null): FoundSubject | null => {
  if (!target || !(target as Element).tagName) return null;
  const st = stop && (stop as Element).tagName ? (stop as unknown as SubjectNode) : null;
  return findSubject(target as unknown as SubjectNode, st, fillsBox);
};


/** The kinds of text in Settings > Appearance, scrolled to once the settings show them. */
const openTextKinds = () => {
  void goTo({ screen: 'SETTINGS', sub: 'LOOK', target: () => document.querySelector<HTMLElement>('[data-look-section="text-kinds"]') });
};

/**
 * "Look…" for a thing with no look item of its own (menuLook): the window it is in, else its
 * screen's look panel, else the app's look; a control the app's look, text the kinds of text.
 * Named for whose look it changes.
 */
const fallbackLook = (target: Element | null, kind: SubjectKind | null, at: { x: number; y: number }, t: (k: string) => string): MenuItem => {
  const win = target?.closest?.('[data-look-owner="window"]') ?? null;
  const tab = target?.closest?.('[data-look-tab]')?.getAttribute('data-look-tab') ?? null;
  const screenLook = tab ? screenMenu(tab, at).items.find((i) => i.lookScope === 'screen') : undefined;
  const owner = lookOwnerFor(kind, { window: !!win, screen: !!screenLook });
  const keys = lookOwnerKeys(owner);
  const onSelect =
    owner === 'window'
      ? () => window.dispatchEvent(new CustomEvent(LOOK_OPEN_EVENT, { detail: win?.getAttribute('data-app-window') }))
      : owner === 'screen' && screenLook
        ? screenLook.onSelect
        : owner === 'text'
          ? openTextKinds
          : () => void goTo({ screen: 'SETTINGS', sub: 'LOOK' });
  return { label: t(keys.label), title: t(keys.title), icon: Palette, tone: 'look', lookScope: owner, comesBack: owner === 'window' || owner === 'screen', onSelect };
};

interface OpenMenu {
  /** Each menu opened has its own: the one fading out is never the one opening. */
  id: number;
  x: number;
  y: number;
  items: MenuItem[];
  /** Set when drawn as a ring around this centre. */
  ring?: { cx: number; cy: number; press: Press | null };
  subject?: MenuSubject;
  /** What was right-clicked (a menu opened by a right-click can be opened again there). */
  target?: Element | null;
  /** The rings to open on. */
  path?: MenuStep[] | null;
}

export const ContextMenuProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const style = useRef<MenuStyle>(readMenuStyle());
  const press = useRef<Press | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const shownPath = useRef<MenuStep[] | null>(null);
  const returnTo = useRef<Return | null>(null);
  const reopening = useRef<Return | null>(null);
  const { t } = useTranslation();
  const tRef = useRef(t);
  tRef.current = t;

  // Every menu of the app comes here. With Radial chosen, the mouse gets the ring (a right press,
  // or a click on a menu button); the keyboard (Shift+F10, Menu key, Enter) gets the list. A text
  // field keeps the browser's own menu (cut, copy, paste) even inside something with a menu.
  const showMenu = useCallback<ShowMenu>((event, given, givenSubject) => {
    const native = nativeOf(event);
    const helpOnly = !!native && helpOnlyMarks.has(native);
    const offer = native ? offers.get(native) : undefined;
    if (native) offers.delete(native);
    let items = offer ? withOffered(offer.items, given) : given;
    let subject = offer?.subject ?? givenSubject;
    const ownOffer = native ? subjectOffers.get(native) ?? [] : [];
    if (native) subjectOffers.delete(native);
    if (leaveToBrowser(event.target ?? null)) return;
    // A right-click: what exactly was clicked (a button, a panel, a picture…) offers its own
    // items first, the place's after them (menuSubject), and the centre names it.
    const found = event.type === 'contextmenu' ? subjectAt(event.target, event.currentTarget ?? null) : null;
    if (found) {
      const tt = (k: string, o?: Record<string, unknown>) => String(tRef.current(k, o as never));
      const kind = found.kind;
      const el = found.el as unknown as HTMLElement;
      const actions = {
        press: () => el.click(),
        copy: copyText,
        openAppearance: () => void goTo({ screen: 'SETTINGS', sub: 'LOOK' }),
        pick: (n: SubjectNode) => (n as unknown as HTMLElement).click(),
        choose: chooseIn,
        field: FIELD,
      };
      // Text selected in it (a log line, a description): "Copy" that first, as the browser would.
      const picked = selectedTextIn(el);
      const copyPicked: MenuItem[] = picked && found.kind !== 'input' && found.kind !== 'search' ? [{ label: tt('contextMenu.field.copy'), title: picked.slice(0, 200), icon: Copy, onSelect: () => copyText(picked) }] : [];
      const ownItems = (f: FoundSubject) => withSubjectOffers([...copyPicked, ...(subjectItems(f, tt, actions, ITEM_ICONS) as MenuItem[])], ownOffer);
      const at = menuAtSubject<MenuItem>(found, items, ownItems, tt, givenSubject?.label);
      // Its own menu opening (or nothing found of its own): what it offered still comes first.
      items = at.centre === 'found' ? at.items : withOffered(ownOffer, at.items);
      const foundSubject = (): MenuSubject => ({ label: namedSubject(tt, kind, subjectLabel(found)), icon: KIND_ICON[kind], ...(kind === 'image' ? { image: el.getAttribute('src') } : {}) });
      if (at.centre === 'named') subject = subject ? { ...subject, label: namedSubject(tt, kind, subject.label) } : foundSubject();
      else if (at.centre === 'found' || !subject) subject = foundSubject();
    } else if (ownOffer.length > 0) items = withOffered(ownOffer, items);
    if (!opensMenu(items.length, helpOnly)) return;
    // Look… (NE) and Help (NW), always last in the list: the clicked thing's look, or its owner's
    // (menuLook), and the help of the clicked thing (menuHelp).
    {
      const tt = (k: string) => String(tRef.current(k));
      const look = fallbackLook((event.target as Element | null) ?? null, found?.kind ?? null, { x: event.clientX, y: event.clientY }, tt);
      const query: HelpQuery = {
        keys: helpKeysFrom((event.target as unknown as HelpNode | null) ?? null),
        kind: found?.kind ?? null,
        label: found ? subjectLabel(found) : null,
        inHelp: !!(event.target as Element | null)?.closest?.('[data-help-panel]'),
        from: (event.target as Element | null) ?? null,
      };
      const help: MenuItem = { label: tt('contextMenu.help'), title: tt('contextMenu.helpTitle'), icon: HelpCircle, tone: 'go', slot: HELP_SLOT, pinned: true, separatorBefore: true, hint: 'F1', onSelect: () => openHelpFor(query) };
      items = withLookAndHelp(items, look, help, (children) => ({
        label: tt('contextMenu.otherItems'),
        icon: MoreHorizontal,
        separatorBefore: children[0].separatorBefore,
        children: children.map((c, n) => (n === 0 ? { ...c, separatorBefore: false } : c)),
        onSelect: () => undefined,
      }));
    }
    items = withIcons(items);
    event.preventDefault();
    event.stopPropagation();
    const again = reopening.current;
    reopening.current = null;
    if (!again) returnTo.current = null;
    opener.current = document.activeElement as HTMLElement | null;
    shownPath.current = null;
    const p = press.current;
    const ring = again ? !!again.ring : opensAsRing(style.current, { pressed: !!p, type: event.type, detail: event.detail });
    const from = event.pointer ?? { x: event.clientX, y: event.clientY };
    const at = again?.ring ?? (ring ? placeCenter(from.x, from.y, RADIAL_REACH, window.innerWidth, window.innerHeight) : null);
    setMenu({
      id: ++menuIds,
      x: again?.x ?? event.clientX,
      y: again?.y ?? event.clientY,
      items: at ? items : flattenGroups(items),
      target: event.type === 'contextmenu' ? (event.target as Element | null) : null,
      ...(again?.path ? { path: again.path } : {}),
      ...(subject ? { subject } : {}),
      ...(at ? { ring: { ...at, press: again ? null : p } } : {}),
    });
  }, []);

  // A panel opened from the menu closed: the menu again where it was (its owner builds it anew
  // from the same right-click), after the click or key that closed the panel is over.
  useEffect(() => {
    bringBack = (back) => {
      const r = returnTo.current;
      returnTo.current = null;
      if (!back || !r || !r.target.isConnected) return;
      window.setTimeout(() => {
        if (!r.target.isConnected) return;
        reopening.current = r;
        try {
          r.target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x, clientY: r.y, button: 2 }));
        } finally {
          reopening.current = null;
        }
      }, 0);
    };
    return () => {
      bringBack = null;
    };
  }, []);
  /** An item picked: kept to come back to when it opens a panel. */
  const keepPlace = (item: MenuItem) => {
    returnTo.current =
      item.comesBack && menu?.target ? { target: menu.target, x: menu.x, y: menu.y, ring: menu.ring ? { cx: menu.ring.cx, cy: menu.ring.cy } : null, path: shownPath.current } : null;
  };
  const onPath = useCallback((p: MenuStep[]) => {
    shownPath.current = p;
  }, []);

  useEffect(() => {
    const onStyle = (e: Event) => {
      style.current = (e as CustomEvent<MenuStyle>).detail;
    };
    window.addEventListener(MENU_STYLE_EVENT, onStyle);
    return () => window.removeEventListener(MENU_STYLE_EVENT, onStyle);
  }, []);

  // The browser's own menu stays only where typing happens. With the radial, the right button's
  // press opens the menu (WebView2 sends contextmenu only on release), so that later event is dropped.
  const ringOpen = useRef(false);
  ringOpen.current = !!menu?.ring;
  useEffect(() => {
    let swallow = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onContextMenu = (e: MouseEvent) => {
      if (leaveToBrowser(e.target)) return;
      // Something that only blocks the browser's menu (the ring itself) keeps it blocked.
      const blocked = e.defaultPrevented;
      e.preventDefault();
      // Items a thing offered and nothing around it opened a menu for: they show alone; so does
      // what a thing is (a button, a picture) where nothing around it has a menu.
      if (!blocked && helpOnlyZone(e.target as Element | null)) helpOnlyMarks.add(e);
      if (offers.has(e) || subjectOffers.has(e) || helpOnlyMarks.has(e) || (!blocked && subjectAt(e.target, null))) showMenu(e as unknown as MenuEvent, []);
    };
    const onNative = (e: MouseEvent) => {
      if (!swallow || !e.isTrusted) return;
      swallow = false;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 2 || e.pointerType === 'touch' || style.current !== 'radial' || leaveToBrowser(e.target)) return;
      swallow = true;
      clearTimeout(timer);
      timer = setTimeout(() => (swallow = false), 10000);
      if (ringOpen.current) return setMenu(null);
      press.current = startPress(e);
      try {
        e.target?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY, button: 2, buttons: 2 }));
      } finally {
        press.current = null;
      }
    };
    const onUp = (e: PointerEvent) => {
      if (e.button !== 2 || !swallow) return;
      clearTimeout(timer);
      timer = setTimeout(() => (swallow = false), 600);
    };
    document.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('contextmenu', onNative, true);
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointerup', onUp, true);
    return () => {
      window.removeEventListener('pointerup', onUp, true);
      clearTimeout(timer);
      document.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('contextmenu', onNative, true);
      window.removeEventListener('pointerdown', onDown, true);
    };
  }, [showMenu]);

  // Anything else that happens closes it: a click, Escape, a scroll, a resize.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    // F1 with a menu open is the menu's Help (the thing's help), ahead of the screen's F1.
    const onHelpKey = (e: KeyboardEvent) => {
      if (e.key !== 'F1') return;
      const help = menu.items.find((i) => i.pinned && i.slot === HELP_SLOT);
      if (!help) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setMenu(null);
      help.onSelect();
    };
    window.addEventListener('keydown', onHelpKey, true);
    window.addEventListener('click', close);
    window.addEventListener('resize', close);
    window.addEventListener('blur', close);
    window.addEventListener('keydown', onKey);
    document.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('resize', close);
      window.removeEventListener('blur', close);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keydown', onHelpKey, true);
      document.removeEventListener('scroll', close, true);
    };
  }, [menu]);

  const closeRing = () => {
    setMenu(null);
    opener.current?.focus?.({ preventScroll: true });
  };

  // A closed menu fades out quickly where it was (the same element, so the ring keeps the ring it
  // showed), unless movement is reduced: then it is gone at once.
  const last = useRef<OpenMenu | null>(null);
  const [faded, setFaded] = useState(0);
  if (menu) last.current = menu;
  const ghost = !menu && last.current && last.current.id !== faded && !motionReduced() ? last.current : null;
  const shown = menu ?? ghost;
  useEffect(() => {
    if (!ghost) return;
    const timer = window.setTimeout(() => setFaded(ghost.id), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [ghost]);

  // The ring opens and closes with a breath of sound (a choice makes its own).
  const chose = useRef(false);
  const ringWas = useRef<number | null>(null);
  const listWas = useRef<number | null>(null);
  useEffect(() => {
    const ringNow = menu?.ring ? menu.id : null;
    if (ringNow !== null && ringNow !== ringWas.current) {
      chose.current = false;
      playUi('open', true);
    } else if (ringNow === null && ringWas.current !== null && !chose.current) playUi('close', true);
    ringWas.current = ringNow;
    const listNow = menu && !menu.ring ? menu.id : null;
    if (listNow !== null && listNow !== listWas.current) playUi('menu-open');
    listWas.current = listNow;
  }, [menu]);
  const choose = (item: MenuItem) => {
    chose.current = true;
    playUi(toneOf(item) === 'danger' ? 'danger' : menu?.ring ? 'click' : 'menu-pick');
  };

  // Keep it on screen: near the right or bottom edge it opens the other way, and grows from the
  // corner it opened at. Placed before the first paint.
  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el || !menu) return;
    const { width, height } = el.getBoundingClientRect();
    const x = Math.max(8, Math.min(menu.x, window.innerWidth - width - 8));
    const y = Math.max(8, Math.min(menu.y, window.innerHeight - height - 8));
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    const left = x < menu.x - 1;
    const up = y < menu.y - 1;
    el.style.setProperty('--ctx-ox', left ? '100%' : '0');
    el.style.setProperty('--ctx-oy', up ? '100%' : '0');
    el.style.setProperty('--ctx-dy', up ? '4px' : '-4px');
  }, [menu]);

  return (
    <ContextMenuContext.Provider value={showMenu}>
      {children}
      {shown?.ring && (
        <RadialMenu
          key={shown.id}
          cx={shown.ring.cx}
          cy={shown.ring.cy}
          items={shown.items}
          press={shown.ring.press}
          subject={shown.subject}
          path={shown.path}
          onPath={onPath}
          closing={!menu}
          chosen={!menu && chose.current}
          onSelect={(item) => {
            choose(item);
            keepPlace(item);
            closeRing();
            item.onSelect();
          }}
          onClose={closeRing}
        />
      )}
      {shown && !shown.ring && (
        <div
          key={shown.id}
          ref={menuRef}
          role="menu"
          aria-hidden={!menu || undefined}
          data-leaving={menu ? undefined : 'true'}
          className={`pz-menu pz-ctx-menu pz-float fixed z-[100] min-w-[200px] py-1 border border-slate-700 bg-slate-900 shadow-2xl${menu ? '' : ' is-closing'}`}
          style={{ left: shown.x, top: shown.y }}
          onClick={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
          {shown.items.map((item, i) => {
            const Icon = item.icon;
            const tone = toneOf(item);
            return (
              <React.Fragment key={`${item.label}-${i}`}>
                {item.separatorBefore && <div role="separator" className="pz-menu-sep my-1 border-t border-slate-800" />}
                <button
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  title={item.disabled ? item.disabledReason : item.title}
                  data-tone={tone}
                  style={{ '--i': i } as React.CSSProperties}
                  onPointerEnter={() => !item.disabled && playUi('hover')}
                  onClick={() => {
                    choose(item);
                    keepPlace(item);
                    setMenu(null);
                    item.onSelect();
                  }}
                  className={`pz-ctx-row pz-menu-item w-full flex items-center px-2.5 py-1 text-left cursor-pointer disabled:cursor-default disabled:text-slate-600 ${
                    item.danger ? 'text-rose-300' : 'text-slate-200'
                  }`}
                >
                  <span className="pz-ctx-bar" aria-hidden="true" />
                  <span className="pz-ctx-row-body flex-1">
                    {Icon ? (
                      <span className="pz-ctx-chip pz-menu-icon" aria-hidden="true">
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                    ) : (
                      <span className="pz-ctx-chip-none" aria-hidden="true" />
                    )}
                    <span className="pz-menu-label truncate">{item.label}</span>
                    {item.hint && (
                      <kbd className="pz-menu-hint ml-auto pl-3 text-[10px] text-slate-500" aria-hidden="true">
                        {item.hint}
                      </kbd>
                    )}
                  </span>
                </button>
              </React.Fragment>
            );
          })}
        </div>
      )}
    </ContextMenuContext.Provider>
  );
};
