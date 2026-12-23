/** Every key the app answers to, in one list: the help page and Settings show it, tooltips quote it. */

export type ShortcutGroup = 'everywhere' | 'modList' | 'columns' | 'search' | 'menus' | 'help' | 'start' | 'windows';
export const GROUPS: ShortcutGroup[] = ['everywhere', 'modList', 'columns', 'search', 'menus', 'help', 'start', 'windows'];

export interface Shortcut {
  /** Its text: `shortcuts.item.<id>`. */
  id: string;
  /** Alternatives, each a combination of key tokens. */
  keys: string[][];
  group: ShortcutGroup;
  /** Where it is live; 'app' coexists with every screen scope. */
  scope: string;
  /** The file (under src/) that handles it, and a piece of that handler. */
  at: string;
  needle: string;
}

const s = (id: string, keys: string[][], group: ShortcutGroup, scope: string, at: string, needle: string): Shortcut => ({ id, keys, group, scope, at, needle });
const GLOBAL = 'services/globalKeys.ts';
const LIST = 'components/load_order/LoadOrderModule.tsx';
const WINDOWS = 'utils/windows.ts';

export const SHORTCUTS: Shortcut[] = [
  s('quickSearch', [['Ctrl', 'F']], 'everywhere', 'app', 'utils/quickSearchKeys.ts', "'f'"),
  s('screenSearch', [['/']], 'everywhere', 'app', GLOBAL, "'search'"),
  s('goModule', [['Ctrl', '1–9']], 'everywhere', 'app', GLOBAL, "'module'"),
  s('goHub', [['Alt', 'Home']], 'everywhere', 'app', GLOBAL, "'hub'"),
  s('textSize', [['Ctrl', '+'], ['Ctrl', '-'], ['Ctrl', '0']], 'everywhere', 'app', 'utils/textSizeKeys.ts', "'NumpadAdd'"),
  s('play', [['Ctrl', 'Enter']], 'everywhere', 'app', GLOBAL, "'play'"),
  s('nextLayout', [['Ctrl', 'Shift', 'L']], 'everywhere', 'app', GLOBAL, "'layout'"),
  s('help', [['F1']], 'everywhere', 'app', 'components/common/HelpPanel.tsx', "'F1'"),
  s('close', [['Esc']], 'everywhere', 'front', 'components/common/HelpSpotlight.tsx', "'Escape'"),
  s('toggleMod', [['Space']], 'modList', 'modList', LIST, 'isToggleKey('),
  s('undo', [['Ctrl', 'Z']], 'modList', 'modList', LIST, "=== 'z'"),
  s('redo', [['Ctrl', 'Y'], ['Ctrl', 'Shift', 'Z']], 'modList', 'modList', LIST, "=== 'y'"),
  s('pickMany', [['Ctrl', 'Click'], ['Shift', 'Click']], 'modList', 'modList', 'components/load_order/useRowPicking.ts', 'e.shiftKey && anchor.current'),
  s('dropPicked', [['Esc']], 'modList', 'modList', LIST, "if (e.key === 'Escape') setPicked"),
  s('moveModule', [['Alt', '↑'], ['Alt', '↓']], 'columns', 'moduleRow', 'components/layout/StudioSidebar.tsx', "e.key !== 'ArrowUp'"),
  s('stepModuleTile', [['←'], ['→'], ['↑'], ['↓']], 'columns', 'moduleTile', 'components/layout/ModuleTiles.tsx', 'nearest(e.currentTarget, all, e.key)'),
  s('moveModuleTile', [['Alt', '←'], ['Alt', '→'], ['Alt', '↑'], ['Alt', '↓']], 'columns', 'moduleTile', 'components/layout/ModuleTiles.tsx', 'host.onStep(id'),
  s('stepBarModule', [['←'], ['→']], 'columns', 'barModule', 'components/layout/taskbar/TaskbarModules.tsx', 'step(e.currentTarget, dir)'),
  s('moveBarModule', [['Alt', '←'], ['Alt', '→']], 'columns', 'barModule', 'components/layout/taskbar/TaskbarModules.tsx', 'host.onStep(id, dir, shown)'),
  s('movePin', [['Alt', '↑'], ['Alt', '↓']], 'columns', 'sidebarPin', 'components/layout/SidebarPins.tsx', "e.key !== 'ArrowUp'"),
  s('stepTaskbarPin', [['←'], ['→']], 'columns', 'taskbarPin', 'components/layout/taskbar/TaskbarPins.tsx', 'focusStep(e.currentTarget, dir)'),
  s('moveTaskbarPin', [['Alt', '←'], ['Alt', '→']], 'columns', 'taskbarPin', 'components/layout/taskbar/TaskbarPins.tsx', 'stepPin(getPins(), key, dir)'),
  s('removeGonePin', [['Del'], ['Backspace']], 'columns', 'goneTaskbarPin', 'components/layout/taskbar/TaskbarPins.tsx', "e.key === 'Delete'"),
  s('resizeColumn', [['←'], ['→'], ['↑'], ['↓']], 'columns', 'divider', 'components/common/ResizeHandle.tsx', 'e.key === back || e.key === fwd'),
  s('resetColumn', [['Enter'], ['Home']], 'columns', 'divider', 'components/common/ResizeHandle.tsx', "e.key === 'Home'"),
  s('searchMove', [['↑'], ['↓'], ['PgUp'], ['PgDn']], 'search', 'quickSearch', 'components/quick/QuickSearch.tsx', "'PageDown'"),
  s('searchGroup', [['Tab'], ['Shift', 'Tab']], 'search', 'quickSearch', 'components/quick/QuickSearch.tsx', "e.key === 'Tab'"),
  s('searchOpen', [['Enter']], 'search', 'quickSearch', 'components/quick/QuickSearch.tsx', "e.key === 'Enter'"),
  s('searchClose', [['Esc']], 'search', 'quickSearch', 'components/quick/QuickSearch.tsx', "e.key === 'Escape'"),
  s('contextMenu', [['Shift', 'F10'], ['Menu']], 'menus', 'app', 'components/common/ContextMenu.tsx', 'Shift+F10'),
  s('menuHelp', [['F1']], 'menus', 'menuOpen', 'components/common/ContextMenu.tsx', "if (e.key !== 'F1') return"),
  s('radialAim', [['↑'], ['↓'], ['←'], ['→']], 'menus', 'radial', 'components/common/RadialMenu.tsx', 'isArrow(e.key)'),
  s('radialSlot', [['1–8']], 'menus', 'radial', 'components/common/RadialMenu.tsx', 'digitToSlot(e.key)'),
  s('radialPick', [['Enter'], ['Space']], 'menus', 'radial', 'components/common/RadialMenu.tsx', "e.key === ' '"),
  s('radialClose', [['Esc'], ['Tab']], 'menus', 'radial', 'components/common/RadialMenu.tsx', "e.key === 'Tab'"),
  s('helpClose', [['Esc']], 'help', 'helpOpen', 'components/common/HelpPanel.tsx', "else if (shownRef.current) {"),
  s('helpMove', [['←'], ['→'], ['↑'], ['↓']], 'help', 'helpBar', 'wiki/WikiWindow.tsx', "kind === 'move'"),
  s('helpResize', [['←'], ['→'], ['↑'], ['↓']], 'help', 'helpCorner', 'wiki/WikiWindow.tsx', 'w: rect.w + d[0]'),
  s('helpBack', [['Alt', '←']], 'help', 'helpOpen', 'components/common/HelpPanel.tsx', "e.key === 'ArrowLeft'"),
  s('helpForward', [['Alt', '→']], 'help', 'helpOpen', 'components/common/HelpPanel.tsx', "e.key === 'ArrowRight'"),
  s('tourStep', [['←'], ['→']], 'start', 'tour', 'components/onboarding/WelcomeTour.tsx', "e.key === 'ArrowRight'"),
  s('tourClose', [['Esc']], 'start', 'tour', 'components/onboarding/WelcomeTour.tsx', "if (e.key === 'Escape') finish()"),
  s('splashSkip', [['Any']], 'start', 'splash', 'components/layout/SplashScreen.tsx', 'Any key leaves'),
  s('windowSwitch', [['Ctrl', 'Tab'], ['Ctrl', 'Shift', 'Tab']], 'windows', 'app', WINDOWS, "e.key === 'Tab'"),
  s('windowClose', [['Ctrl', 'W']], 'windows', 'app', WINDOWS, "=== 'w'"),
  s('windowEsc', [['Esc']], 'windows', 'window', WINDOWS, "e.key === 'Escape'"),
  s('windowMaximise', [['Ctrl', '↑'], ['Ctrl', '↓']], 'windows', 'app', WINDOWS, "ArrowUp: 'max'"),
  s('windowSnap', [['Ctrl', '←'], ['Ctrl', '→']], 'windows', 'app', WINDOWS, "ArrowLeft: 'snap-left'"),
];


/** Tokens said in words: translated under `shortcuts.key`. */
export const WORD_KEYS = ['Ctrl', 'Shift', 'Alt', 'Esc', 'Enter', 'Space', 'Del', 'Backspace', 'Tab', 'Menu', 'Click', 'Home', 'PgUp', 'PgDn', 'Any'];

type T = (key: string) => string;
export const comboText = (t: T, combo: string[]) => combo.map((k) => (WORD_KEYS.includes(k) ? t(`shortcuts.key.${k}`) : k)).join('+');
export const keysText = (t: T, id: string) => (SHORTCUTS.find((x) => x.id === id)?.keys ?? []).map((c) => comboText(t, c)).join(' / ');
/** "Play (Ctrl+Enter)". */
export const withKeys = (t: T, label: string, id: string, combo?: string[]) => `${label} (${combo ? comboText(t, combo) : keysText(t, id)})`;

/** The keys `aria-keyshortcuts` wants. */
export const ariaKeys = (combo: string[]) =>
  combo.map((k) => ({ Ctrl: 'Control', Esc: 'Escape', Space: 'Space', Del: 'Delete', '↑': 'ArrowUp', '↓': 'ArrowDown', '←': 'ArrowLeft', '→': 'ArrowRight' })[k] ?? k).join('+');

export interface KeyLike {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

/** Where focus is: a code editor, a field that takes text, a control Space/Enter press, or nothing in particular. */
export type FocusKind = 'editor' | 'text' | 'control' | 'none';
const TEXT_SELECTOR = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=range]), textarea, select, [contenteditable=""], [contenteditable="true"]';
const CONTROL_SELECTOR = 'button, a[href], summary, input, [role=button], [role=checkbox], [role=switch], [role=radio], [role=tab], [role=menuitem], [role=option], [role=slider], [role=separator]';
export const focusKind = (el: { closest: (s: string) => unknown } | null | undefined): FocusKind => {
  if (!el || typeof el.closest !== 'function') return 'none';
  if (el.closest('.monaco-editor, [data-find="editor"]')) return 'editor';
  if (el.closest(TEXT_SELECTOR)) return 'text';
  if (el.closest(CONTROL_SELECTOR)) return 'control';
  return 'none';
};

export type GlobalAction = { kind: 'module'; n: number } | { kind: 'hub' } | { kind: 'play' } | { kind: 'search' } | { kind: 'layout' } | null;

/** The app-wide keys added here; nothing where the key means something (editors, text fields). */
export const globalAction = (e: KeyLike, focus: FocusKind): GlobalAction => {
  const ctrl = e.ctrlKey || e.metaKey;
  if (focus === 'editor') return null;
  if (ctrl && e.shiftKey && !e.altKey && (e.code === 'KeyL' || e.key.toLowerCase() === 'l')) return { kind: 'layout' };
  if (ctrl && !e.altKey && !e.shiftKey) {
    const digit = /^Digit([0-9])$/.exec(e.code ?? '')?.[1] ?? (/^[0-9]$/.test(e.key) ? e.key : null);
    if (digit && digit !== '0') return { kind: 'module', n: Number(digit) };
    if (e.key === 'Enter' && focus !== 'text') return { kind: 'play' };
    return null;
  }
  if (!ctrl && e.altKey && !e.shiftKey && e.key === 'Home') return { kind: 'hub' };
  if (!ctrl && !e.altKey && e.key === '/' && focus !== 'text') return { kind: 'search' };
  return null;
};

/** Space in the Mod List: the selected mod on or off, unless focus is on something Space presses. */
export const isToggleKey = (e: KeyLike, focus: FocusKind) =>
  e.key === ' ' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && focus === 'none';
