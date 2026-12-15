import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { SHOW_WELCOME_EVENT } from '../onboarding/tour';
import i18next from 'i18next';
import { HelpCircle, X } from 'lucide-react';
import { ActiveTab } from '../../types';
import { PageGuide } from './PageGuide';
import { GUIDE_OF_TAB, GuidePage, guideSeen, markGuideSeen, screenHintsOn, setScreenHints } from './screenGuides';
import { HelpScreenContext, HelpSpotlightLayer, spotlight } from './HelpSpotlight';
import { HelpFrame, HelpTab } from './HelpWindow';
import type { MenuItem } from './ContextMenu';
import { HelpLinksContext } from './HelpTerm';
import { uiLinkTexts } from './helpTerms';
import { HelpWindowState, readHelpWindow, saveHelpWindow } from './helpWindowState';
import { getWins, useExternalWindow, useWindowLayer, useWins, winFocus } from '../../services/windows';
import { frontWin, stackIndex } from '../../utils/windows';
import { useTaskbar } from '../../services/taskbar';
import { SHORTCUTS_PAGE, shortcutsMarkdown } from './shortcutsPage';
import { HELP_FOR_EVENT, HelpQuery, MISSING_HELP_EVENT, MISSING_HELP_PAGE, helpKeysFrom, missingHelpMarkdown, readMissingHelp, recordMissingHelp, resolveHelp } from './menuHelp';
import { invoke } from '@tauri-apps/api/core';
import { readUiMode } from '../../utils/uiMode';
import { MiniMarkdown } from '../../wiki/WikiMarkdown';
import { pageOfHelp, wikiIds, wikiPage, wikiPages } from '../../wiki/wikiPages';
import { WIKI_PAGE_EVENT, WIKI_SEARCH_EVENT, openWikiPage, wikiOpenOf } from '../../wiki/wikiEvents';
import { WikiTop, SeeAlso, ShelfList, shelfOf } from '../../wiki/WikiNav';
import { WikiResults } from '../../wiki/WikiResults';
import { DidItHelp } from '../../wiki/DidItHelp';
import { learnOpen } from '../../wiki/wikiLearn';

export const PAGE_OF_TAB: Record<ActiveTab, string> = {
  HOME: 'hub',
  PROFILES: 'profiles',
  SAVES: 'saves',
  MONITOR: 'monitor',
  MOD_LIST: 'mod-list',
  WHATS_NEW: 'whats-new',
  HEALTH: 'health',
  BROWSE: 'browse',
  DOWNLOADS: 'downloads',
  MAPS: 'maps',
  MERGER: 'merger',
  DEVELOPER: 'developer',
  SERVERS: 'servers',
  SETTINGS: 'settings',
};

/** A page's text in this language, else in English. */
export function helpPage(page: string, language: string): string | null {
  if (page === SHORTCUTS_PAGE) return shortcutsMarkdown(i18next.getFixedT(language));
  if (page === MISSING_HELP_PAGE) return missingHelpMarkdown(i18next.getFixedT(language), readMissingHelp());
  return wikiPage(page, language)?.body ?? null;
}

/** Each page's English text by its name, for finding which page links a `ui:` id. */
const EN_PAGES: Record<string, string> = Object.fromEntries(wikiPages('en').map((p) => [p.id, p.body]));

const logToStudio = (text: string) => {
  void invoke('log_from_window_cmd', { level: 'INFO', text }).catch(() => undefined);
};

/** Opens the help on one page (the quick search's help topics). */
export const openHelpPage = (page: string) => openWikiPage(page);

/** Every page's title, aliases and its "##" headings, in this language. */
export const helpTopics = (language: string): { page: string; title: string; headings: string[]; aliases?: string[] }[] => [
  ...wikiPages(language).map((p) => ({ page: p.id, title: p.title, aliases: p.aliases, headings: [...p.body.matchAll(/^##\s+(.+)$/gm)].map((m) => m[1].replace(/[*`]/g, '').trim()) })),
  { page: SHORTCUTS_PAGE, title: (helpPage(SHORTCUTS_PAGE, language) ?? '').match(/^#\s+(.+)$/m)?.[1] ?? SHORTCUTS_PAGE, headings: [] },
];

/** Every help page's `[text](ui:id)` links in this language, for bold words that name the same thing. */
const linksOfLanguage = (language: string): Map<string, string> => uiLinkTexts(wikiIds().map((page) => helpPage(page, language) ?? ''));

const contextPage = (tab: ActiveTab): string => {
  const a = document.activeElement;
  const keys = a && a !== document.body ? helpKeysFrom(a as unknown as Parameters<typeof helpKeysFrom>[0]) : [];
  for (const key of keys) {
    const page = pageOfHelp(key);
    if (page) return page;
  }
  return PAGE_OF_TAB[tab];
};

export { MiniMarkdown };
/** The "?" button in the corner and the help it toggles: a column on the right, a window, or a tab on the edge. */
export const HelpButton: React.FC<{ tab: ActiveTab }> = ({ tab }) => {
  const { t } = useTranslation();
  const [win, setWin] = useState<HelpWindowState>(readHelpWindow);
  const [open, setOpen] = useState(win.minimised);
  const [page, setPage] = useState<string>(PAGE_OF_TAB[tab]);
  /** What to scroll to once the page shows: a `ui:` id (also lit on screen) or a section. */
  const [focus, setFocus] = useState<{ id?: string; section?: number } | null>(null);
  const [toWrite, setToWrite] = useState(() => readMissingHelp().length);
  const [search, setSearch] = useState('');
  const searchRef = useRef<HTMLInputElement | null>(null);
  const [left, setLeft] = useState<{ page: string; n: number } | null>(null);
  const shown = open && !win.minimised;
  const panelRef = useRef<HTMLElement | null>(null);
  const tabRef = useRef<HTMLButtonElement | null>(null);
  const roundRef = useRef<HTMLButtonElement | null>(null);

  const changeWin = (next: HelpWindowState, persist = true) => {
    setWin(next);
    if (persist) saveHelpWindow(next);
  };
  const minimise = (m: boolean) => changeWin({ ...win, minimised: m });
  const close = () => {
    setOpen(false);
    if (win.minimised) minimise(false);
  };
  const toggle = () => {
    if (!open) setOpen(true);
    else if (win.minimised) minimise(false);
    else close();
  };
  // One of the app's windows: in the taskbar (minimised there instead of the edge tab), in Ctrl+Tab, stacked with the others.
  const bar = useTaskbar();
  const winId = useExternalWindow('help', open, win.minimised, t('help.title'), { minimise, close });
  const layer = useWindowLayer();
  const wins = useWins();
  const z = winId ? stackIndex(wins, winId) : 0;
  const toFront = () => winId && frontWin(getWins())?.id !== winId && winFocus(winId);
  const toggleRefLatest = useRef(toggle);
  toggleRefLatest.current = toggle;
  const closeLatest = useRef(close);
  closeLatest.current = close;
  const shownRef = useRef(shown);
  shownRef.current = shown;

  useEffect(() => {
    setPage(PAGE_OF_TAB[tab]);
  }, [tab]);
  const openPageLatest = useRef((_p: string) => {});
  openPageLatest.current = (p: string) => {
    setPage(p);
    setSearch('');
    setOpen(true);
    if (win.minimised) minimise(false);
  };
  useEffect(() => {
    const on = (e: Event) => {
      const o = wikiOpenOf((e as CustomEvent).detail);
      if (!o) return;
      learnOpen(o.page);
      openPageLatest.current(o.page);
      if (o.section !== undefined) setFocus({ section: o.section });
    };
    const find = (e: Event) => {
      openPageLatest.current(pageRef.current);
      setSearch(String((e as CustomEvent<string>).detail ?? ''));
      window.setTimeout(() => searchRef.current?.focus(), 60);
    };
    window.addEventListener(WIKI_PAGE_EVENT, on);
    window.addEventListener(WIKI_SEARCH_EVENT, find);
    return () => {
      window.removeEventListener(WIKI_PAGE_EVENT, on);
      window.removeEventListener(WIKI_SEARCH_EVENT, find);
    };
  }, []);
  const pageRef = useRef(page);
  const readSince = useRef(Date.now());
  const leave = (p: string) => {
    if (Date.now() - readSince.current >= 3000 && wikiPage(p, 'en')) setLeft((l) => ({ page: p, n: (l?.n ?? 0) + 1 }));
    readSince.current = Date.now();
  };
  useEffect(() => {
    const was = pageRef.current;
    pageRef.current = page;
    if (was !== page && shownRef.current) leave(was);
    else readSince.current = Date.now();
  }, [page]);
  const wasOpen = useRef(shown);
  useEffect(() => {
    if (wasOpen.current && !shown && !search) leave(pageRef.current);
    if (shown && !wasOpen.current) readSince.current = Date.now();
    wasOpen.current = shown;
  }, [shown]);
  const tabLatest = useRef(tab);
  tabLatest.current = tab;
  useEffect(() => {
    const on = (e: Event) => {
      const answer = resolveHelp((e as CustomEvent<HelpQuery>).detail, EN_PAGES, PAGE_OF_TAB[tabLatest.current], pageOfHelp);
      if (answer.missing.length > 0) {
        setToWrite(recordMissingHelp(answer.missing, logToStudio).length);
        window.dispatchEvent(new Event(MISSING_HELP_EVENT));
      }
      openPageLatest.current(answer.page);
      setFocus(answer.focus || answer.section !== undefined ? { id: answer.focus, section: answer.section } : null);
    };
    window.addEventListener(HELP_FOR_EVENT, on);
    return () => window.removeEventListener(HELP_FOR_EVENT, on);
  }, []);
  // Focused on the thing: its mention in the page scrolled into view, the thing lit on screen.
  useEffect(() => {
    if (!shown || !focus) return;
    const { id, section } = focus;
    const timer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (id) {
        panel?.querySelector<HTMLElement>(`[data-help-ref="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center' });
        spotlight.pin(id);
      } else if (section !== undefined) {
        panel?.querySelector<HTMLElement>(`[data-help-section="${section}"]`)?.scrollIntoView({ block: 'start' });
      }
      setFocus(null);
    }, 60);
    return () => window.clearTimeout(timer);
  }, [shown, focus, page]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
        if (!shownRef.current) setPage(contextPage(tabLatest.current));
        toggleRefLatest.current();
      } else if (e.key === 'Escape' && shownRef.current) {
        closeLatest.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Focus follows the help: into it when it appears, back to the "?" or the tab when it goes.
  const wasShown = useRef(shown);
  useEffect(() => {
    if (shown && !wasShown.current) panelRef.current?.focus({ preventScroll: true });
    if (!shown && wasShown.current) {
      const a = document.activeElement;
      if (!a || a === document.body || !a.isConnected) (open ? tabRef : roundRef).current?.focus({ preventScroll: true });
    }
    wasShown.current = shown;
  }, [shown, open]);

  const text = helpPage(page, i18next.language) ?? t('help.missing');
  const uiLinks = useMemo(() => linksOfLanguage(i18next.language), [i18next.language]);
  const guide = page === PAGE_OF_TAB[tab] ? GUIDE_OF_TAB[tab] : null;
  const hint = GUIDE_OF_TAB[tab];
  const [hintFor, setHintFor] = useState<GuidePage | null>(null);
  const [hintsOn, setHintsOn] = useState(screenHintsOn);
  const showHint = !open && hintsOn && hint !== null && hintFor === hint;

  useEffect(() => {
    if (open || !hint || !hintsOn || guideSeen(hint)) return;
    markGuideSeen(hint);
    setHintFor(hint);
  }, [hint, hintsOn, open]);
  useEffect(() => {
    if (shown && guide) markGuideSeen(guide);
  }, [shown, guide]);
  useEffect(() => {
    if (!shown) spotlight.clear();
  }, [shown]);

  const dismissHint = () => setHintFor(null);
  const switchHints = (on: boolean) => {
    setScreenHints(on);
    setHintsOn(on);
    setHintFor(null);
  };

  const more: MenuItem[] = [
    ...(page !== PAGE_OF_TAB[tab] ? [{ label: t('help.thisScreen'), onSelect: () => setPage(PAGE_OF_TAB[tab]) }] : []),
    ...(page !== 'index' ? [{ label: t('help.allScreens'), onSelect: () => setPage('index') }] : []),
    ...(toWrite > 0 && page !== MISSING_HELP_PAGE && readUiMode() !== 'simple' ? [{ label: t('help.todo.link', { count: toWrite }), onSelect: () => setPage(MISSING_HELP_PAGE) }] : []),
    { label: hintsOn ? t('guide.hintsOff') : t('guide.hintsOn'), title: t('guide.hintsHint'), onSelect: () => switchHints(!hintsOn), separatorBefore: true },
    {
      label: t('welcome.again'),
      onSelect: () => {
        close();
        window.dispatchEvent(new Event(SHOW_WELCOME_EVENT));
      },
    },
  ];

  const helpFrame = (
    <HelpFrame
      win={win}
      onWin={changeWin}
      onClose={close}
      onMinimise={() => minimise(true)}
      more={more}
      top={<WikiTop page={page} lang={i18next.language} search={search} onSearch={setSearch} inputRef={searchRef} />}
      panelRef={panelRef}
      z={z}
      onFront={toFront}
    >
      {search.trim() ? (
        <WikiResults query={search} lang={i18next.language} onPicked={() => setSearch('')} />
      ) : shelfOf(page) ? (
        <ShelfList part={shelfOf(page)!} lang={i18next.language} />
      ) : (
        <>
          {guide && <PageGuide page={guide} />}
          <HelpScreenContext.Provider value={tab}>
            <HelpLinksContext.Provider value={uiLinks}>
              <MiniMarkdown text={text} terms page={page} />
            </HelpLinksContext.Provider>
          </HelpScreenContext.Provider>
          <SeeAlso page={page} lang={i18next.language} />
        </>
      )}
    </HelpFrame>
  );

  // Docked, the column covers the corner: the "?" sits on its left edge, by its title, so it can still close it.
  const docked = shown && win.mode === 'docked';
  return (
    <>
      {showHint && (
        <div style={{ bottom: 'calc(1.25rem + var(--pz-taskbar-bottom, 0px))' }} className="pz-menu pz-float fixed right-16 z-40 flex items-center gap-1 rounded-full bg-slate-900 border border-sky-800 shadow-lg pl-3 pr-1 py-1 text-[11px] text-sky-200">
          <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 hover:text-sky-100 cursor-pointer">
            <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
            {t('guide.whatIsThis')}
          </button>
          <button type="button" onClick={() => switchHints(false)} className="px-1.5 text-[10px] text-slate-400 hover:text-slate-200 underline cursor-pointer" title={t('guide.hintsHint')}>
            {t('guide.hintsOff')}
          </button>
          <button data-tone="neutral" type="button" onClick={dismissHint} title={t('help.close')} className="pz-btn pz-btn-icon p-1 rounded-full hover:bg-slate-800 text-slate-400 cursor-pointer" aria-label={t('help.close')}>
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        </div>
      )}
        <button
          ref={roundRef}
          type="button"
          onClick={toggle}
          data-help="shell.help"
          aria-pressed={open}
          style={docked ? { right: 'min(calc(min(520px, 100vw) - 18px), calc(100vw - 44px))', top: 'calc(58px + var(--pz-taskbar-top, 0px))' } : { right: 16, bottom: 'calc(16px + var(--pz-taskbar-bottom, 0px))' }}
          className={`pz-help-round fixed z-[55] w-9 h-9 rounded-full border flex items-center justify-center shadow-lg cursor-pointer ${
            open ? 'pz-help-round-on' : 'bg-slate-800 hover:bg-emerald-700 border-slate-600 text-slate-200'
          }`}
          title={t('help.button')}
          aria-label={t('help.button')}
        >
          <HelpCircle className="w-5 h-5" aria-hidden="true" />
        </button>
      <HelpSpotlightLayer />
      <DidItHelp left={left} />
      {open && win.minimised && !bar.on && <HelpTab tabRef={tabRef} onRestore={() => minimise(false)} />}
      {shown && (layer ? createPortal(helpFrame, layer) : helpFrame)}
    </>
  );
};
