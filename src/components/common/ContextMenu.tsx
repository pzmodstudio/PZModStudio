import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Press, RADIAL_REACH, RadialMenu, startPress } from './RadialMenu';
import { MENU_STYLE_EVENT, MenuStyle, Slot, flattenGroups, opensAsRing, placeCenter, readMenuStyle } from './radialRules';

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

/** `showContextMenu(event, items, subject?)` — call it from an element's `onContextMenu`. */
export const useContextMenu = () => useContext(ContextMenuContext);

const isEditable = (target: EventTarget | null): boolean => {
  const el = target as HTMLElement | null;
  if (!el || !el.closest) return false;
  return Boolean(el.closest('input, textarea, [contenteditable="true"]'));
};

interface OpenMenu {
  x: number;
  y: number;
  items: MenuItem[];
  /** Set when drawn as a ring around this centre. */
  ring?: { cx: number; cy: number; press: Press | null };
  subject?: MenuSubject;
}

export const ContextMenuProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const style = useRef<MenuStyle>(readMenuStyle());
  const press = useRef<Press | null>(null);
  const opener = useRef<HTMLElement | null>(null);

  // Every menu of the app comes here. With Radial chosen, the mouse gets the ring (a right press,
  // or a click on a menu button); the keyboard (Shift+F10, Menu key, Enter) gets the list. A text
  // field keeps the browser's own menu (cut, copy, paste) even inside something with a menu.
  const showMenu = useCallback<ShowMenu>((event, items, subject) => {
    if (items.length === 0 || isEditable(event.target ?? null)) return;
    event.preventDefault();
    event.stopPropagation();
    opener.current = document.activeElement as HTMLElement | null;
    const p = press.current;
    const ring = opensAsRing(style.current, { pressed: !!p, type: event.type, detail: event.detail });
    const from = event.pointer ?? { x: event.clientX, y: event.clientY };
    const at = ring ? placeCenter(from.x, from.y, RADIAL_REACH, window.innerWidth, window.innerHeight) : null;
    setMenu({ x: event.clientX, y: event.clientY, items: at ? items : flattenGroups(items), ...(subject ? { subject } : {}), ...(at ? { ring: { ...at, press: p } } : {}) });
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
      if (!isEditable(e.target)) e.preventDefault();
    };
    const onNative = (e: MouseEvent) => {
      if (!swallow || !e.isTrusted) return;
      swallow = false;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const onDown = (e: PointerEvent) => {
      if (e.button !== 2 || e.pointerType === 'touch' || style.current !== 'radial' || isEditable(e.target)) return;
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
  }, []);

  // Anything else that happens closes it: a click, Escape, a scroll, a resize.
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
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
      document.removeEventListener('scroll', close, true);
    };
  }, [menu]);

  const closeRing = () => {
    setMenu(null);
    opener.current?.focus?.({ preventScroll: true });
  };

  // Keep it on screen: near the right or bottom edge it opens the other way.
  useEffect(() => {
    const el = menuRef.current;
    if (!el || !menu) return;
    const { width, height } = el.getBoundingClientRect();
    const x = Math.min(menu.x, window.innerWidth - width - 8);
    const y = Math.min(menu.y, window.innerHeight - height - 8);
    el.style.left = `${Math.max(8, x)}px`;
    el.style.top = `${Math.max(8, y)}px`;
  }, [menu]);

  return (
    <ContextMenuContext.Provider value={showMenu}>
      {children}
      {menu?.ring && (
        <RadialMenu
          cx={menu.ring.cx}
          cy={menu.ring.cy}
          items={menu.items}
          press={menu.ring.press}
          subject={menu.subject}
          onSelect={(item) => {
            closeRing();
            item.onSelect();
          }}
          onClose={closeRing}
        />
      )}
      {menu && !menu.ring && (
        <div
          ref={menuRef}
          role="menu"
          className="pz-ctx-menu pz-float fixed z-[100] min-w-[200px] py-1 rounded-lg border border-slate-700 bg-slate-900 shadow-2xl text-xs animate-fade-in"
          style={{ left: menu.x, top: menu.y }}
          onClick={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
          {menu.items.map((item, i) => {
            const Icon = item.icon;
            return (
              <React.Fragment key={`${item.label}-${i}`}>
                {item.separatorBefore && <div className="my-1 border-t border-slate-800" />}
                <button
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  title={item.disabled ? item.disabledReason : item.title}
                  onClick={() => {
                    setMenu(null);
                    item.onSelect();
                  }}
                  className={`w-full flex items-center gap-2 px-3 py-1.5 text-left transition cursor-pointer disabled:cursor-default disabled:text-slate-600 ${
                    item.danger ? 'text-rose-300 hover:bg-rose-950/60' : 'text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  {Icon && <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />}
                  <span className="truncate">{item.label}</span>
                </button>
              </React.Fragment>
            );
          })}
        </div>
      )}
    </ContextMenuContext.Provider>
  );
};
