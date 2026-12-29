import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { SHOW_WELCOME_EVENT } from '../onboarding/tour';
import i18next from 'i18next';
import { ActiveTab } from '../../types';
import { PageGuide } from './PageGuide';
import { GUIDE_OF_TAB, markGuideSeen } from './screenGuides';
import { HelpScreenContext, HelpSpotlightLayer, findHelpTarget, shownOnScreen, spotlight } from './HelpSpotlight';
import { HelpCard, CardState } from './HelpCard';
import { cardAnchor, cardText } from './cardPlace';
import { WikiFrame, WikiTab } from '../../wiki/WikiWindow';
import { WikiHistory, canBack, canForward, currentStop, goBack, goForward, pushStop, startHistory } from '../../wiki/wikiHistory';
import type { MenuItem } from './ContextMenu';
import { HelpLinksContext } from './HelpTerm';
import { uiLinkTexts } from './helpTerms';
import { HelpWindowState, readHelpWindow, saveHelpWindow } from './helpWindowState';
import { getWins, useExternalWindow, useWindowLayer, useWins, winFocus } from '../../services/windows';
import { frontWin, stackIndex } from '../../utils/windows';
import { useTaskbar } from '../../services/taskbar';
import { SHORTCUTS_PAGE, shortcutsMarkdown } from './shortcutsPage';
import { HELP_FOR_EVENT, HelpQuery, MISSING_HELP_EVENT, MISSING_HELP_PAGE, helpKeysFrom, missingHelpMarkdown, openHelpFor, readMissingHelp, recordMissingHelp, resolveHelp } from './menuHelp';
import { invoke } from '@tauri-apps/api/core';
import { readUiMode } from '../../utils/uiMode';
import { MiniMarkdown } from '../../wiki/WikiMarkdown';
import { pageOfHelp, wikiIds, wikiPage, wikiPages } from '../../wiki/wikiPages';
import { WIKI_PAGE_EVENT, WIKI_SEARCH_EVENT, WIKI_TOGGLE_EVENT, openWikiPage, wikiOpenOf } from '../../wiki/wikiEvents';
import { setWikiShown } from '../../wiki/wikiShown';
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
const linksOfLanguage = (language: string): Map<string, string> => uiLinkTexts(wikiIds().map((page) => (helpPage(page, language) ?? '').replace(/\[[^\]]+\]\(ui:hub\.card\.[\w-]+\)/g, '')));

export { MiniMarkdown };
export const HelpHost: React.FC<{ tab: ActiveTab }> = ({ tab }) => {
  const { t } = useTranslation();
  const [win, setWin] = useState<HelpWindowState>(readHelpWindow);
  const [open, setOpen] = useState(win.minimised);
  const [hist, setHist] = useState<WikiHistory>(() => startHistory(PAGE_OF_TAB[tab]));
  const stop = currentStop(hist);
  const page = stop.page;
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const setPage = (p: string, section?: number) => setHist((h) => pushStop(h, p, section, bodyRef.current?.scrollTop ?? 0));
  const stepBack = () => setHist((h) => goBack(h, bodyRef.current?.scrollTop ?? 0)?.history ?? h);
  const stepForward = () => setHist((h) => goForward(h, bodyRef.current?.scrollTop ?? 0)?.history ?? h);
  /** What to scroll to once the page shows: a `ui:` id (also lit on screen) or a section. */
  const [focus, setFocus] = useState<{ id?: string; section?: number } | null>(null);
  const [toWrite, setToWrite] = useState(() => readMissingHelp().length);
  const [search, setSearch] = useState('');
  const searchRef = useRef<HTMLInputElement | null>(null);
  const [left, setLeft] = useState<{ page: string; n: number } | null>(null);
  const shown = open && !win.minimised;
  const panelRef = useRef<HTMLElement | null>(null);
  const tabRef = useRef<HTMLButtonElement | null>(null);
  const [card, setCard] = useState<CardState | null>(null);
  const cardRef = useRef(card);
  cardRef.current = card;
  const closeCard = useCallback(() => {
    setCard(null);
    spotlight.clear();
  }, []);
  const dropCard = useCallback(() => setCard(null), []);

  const changeWin = (next: HelpWindowState, persist = true) => {
    setWin(next);
    if (persist) saveHelpWindow(next);
  };
  const minimise = (m: boolean) => {
    if (m) setPage(page, stop.section);
    changeWin({ ...win, minimised: m });
  };
  const close = () => {
    setPage(page, stop.section);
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

  const openPageLatest = useRef((_p: string, _section?: number) => {});
  openPageLatest.current = (p: string, section?: number) => {
    setPage(p, section);
    setSearch('');
    setOpen(true);
    if (win.minimised) minimise(false);
  };
  useEffect(() => {
    const on = (e: Event) => {
      const o = wikiOpenOf((e as CustomEvent).detail);
      if (!o) return;
      learnOpen(o.page);
      openPageLatest.current(o.page, o.section);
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
  }, [shown, search]);
  const tabLatest = useRef(tab);
  tabLatest.current = tab;
  useEffect(() => {
    const on = (e: Event) => {
      const q = (e as CustomEvent<HelpQuery>).detail;
      const answer = resolveHelp(q, EN_PAGES, PAGE_OF_TAB[tabLatest.current], pageOfHelp);
      if (answer.missing.length > 0) {
        setToWrite(recordMissingHelp(answer.missing, logToStudio).length);
        window.dispatchEvent(new Event(MISSING_HELP_EVENT));
      }
      const id = cardAnchor(q, answer);
      if (!id) {
        openPageLatest.current(answer.page, answer.section);
        setFocus(answer.focus || answer.section !== undefined ? { id: answer.focus, section: answer.section } : null);
        return;
      }
      const near = q.from?.closest?.(`[data-help="${CSS.escape(id)}"]`) as HTMLElement | null | undefined;
      const el = near && shownOnScreen(near) ? near : findHelpTarget(id);
      const lookup = answer.key ? cardText(helpPage(answer.page, i18next.language), id, answer.section) : null;
      spotlight.hold(id, () => (el && shownOnScreen(el) ? el : findHelpTarget(id)));
      setCard({ id, name: lookup?.name ?? q.label ?? null, text: lookup?.text ?? null, page: answer.page, section: answer.section, focus: answer.focus, el });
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
        if (cardRef.current) {
          closeCard();
          return;
        }
        const a = document.activeElement as HTMLElement | null;
        const keys = a && a !== document.body && !shownRef.current ? helpKeysFrom(a as unknown as Parameters<typeof helpKeysFrom>[0]) : [];
        if (keys.length > 0) {
          openHelpFor({ keys, from: a });
          return;
        }
        if (!shownRef.current) setPage(PAGE_OF_TAB[tabLatest.current]);
        toggleRefLatest.current();
      } else if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        if (!shownRef.current || !panelRef.current?.contains(document.activeElement)) return;
        e.preventDefault();
        if (e.key === 'ArrowLeft') stepBack();
        else stepForward();
      } else if (e.key === 'Escape') {
        if (cardRef.current && !document.querySelector('.pz-qs, .pz-radial, .pz-ctx-menu')) {
          closeCard();
        } else if (shownRef.current) {
          closeLatest.current();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeCard]);

  useEffect(() => {
    const on = () => {
      if (!shownRef.current) setPage(PAGE_OF_TAB[tabLatest.current]);
      toggleRefLatest.current();
    };
    window.addEventListener(WIKI_TOGGLE_EVENT, on);
    return () => window.removeEventListener(WIKI_TOGGLE_EVENT, on);
  }, []);
  useEffect(() => {
    setWikiShown(shown);
  }, [shown]);

  const wasShown = useRef(shown);
  useEffect(() => {
    if (shown && !wasShown.current) panelRef.current?.focus({ preventScroll: true });
    if (!shown && wasShown.current && open) {
      const a = document.activeElement;
      if (!a || a === document.body || !a.isConnected) tabRef.current?.focus({ preventScroll: true });
    }
    wasShown.current = shown;
  }, [shown, open]);

  const stopKey = `${hist.index}|${stop.page}|${stop.section ?? ''}`;
  useLayoutEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = stop.scrollTop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, stopKey]);

  const titleOf = (p: string) => (helpPage(p, i18next.language) ?? '').match(/^#\s+(.+)$/m)?.[1] ?? null;
  const text = helpPage(page, i18next.language) ?? t('help.missing');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const uiLinks = useMemo(() => linksOfLanguage(i18next.language), [i18next.language]);
  const guide = page === PAGE_OF_TAB[tab] ? GUIDE_OF_TAB[tab] : null;
  useEffect(() => {
    if (shown && guide) markGuideSeen(guide);
  }, [shown, guide]);
  useEffect(() => {
    if (!shown) spotlight.clear();
  }, [shown]);

  const more: MenuItem[] = [
    ...(page !== PAGE_OF_TAB[tab] ? [{ label: t('help.thisScreen'), onSelect: () => setPage(PAGE_OF_TAB[tab]) }] : []),
    ...(page !== 'index' ? [{ label: t('help.allScreens'), onSelect: () => setPage('index') }] : []),
    ...(toWrite > 0 && page !== MISSING_HELP_PAGE && readUiMode() !== 'simple' ? [{ label: t('help.todo.link', { count: toWrite }), onSelect: () => setPage(MISSING_HELP_PAGE) }] : []),
    {
      label: t('welcome.again'),
      separatorBefore: true,
      onSelect: () => {
        close();
        window.dispatchEvent(new Event(SHOW_WELCOME_EVENT));
      },
    },
  ];

  const helpFrame = (
    <WikiFrame
      win={win}
      onWin={changeWin}
      onClose={close}
      onMinimise={() => minimise(true)}
      more={more}
      nav={{ canBack: canBack(hist), canForward: canForward(hist), onBack: stepBack, onForward: stepForward }}
      top={<WikiTop currentScreen={PAGE_OF_TAB[tab]} page={page} lang={i18next.language} search={search} onSearch={setSearch} inputRef={searchRef} titleOf={titleOf} />}
      panelRef={panelRef}
      bodyRef={bodyRef}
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
          <article className="pz-wiki-reading">
            <HelpScreenContext.Provider value={tab}>
              <HelpLinksContext.Provider value={uiLinks}>
                <MiniMarkdown text={text} terms page={page} />
              </HelpLinksContext.Provider>
            </HelpScreenContext.Provider>
            <SeeAlso page={page} lang={i18next.language} />
          </article>
        </>
      )}
    </WikiFrame>
  );

  const openCardInWiki = () => {
    const c = cardRef.current;
    if (!c) return;
    setCard(null);
    openPageLatest.current(c.page);
    if (c.focus || c.section !== undefined) setFocus({ id: c.focus, section: c.section });
    else spotlight.clear();
  };

  return (
    <>
      {card && <HelpCard card={card} onClose={closeCard} onLost={dropCard} onOpenWiki={openCardInWiki} />}
      <HelpSpotlightLayer />
      <DidItHelp left={left} />
      {open && win.minimised && !bar.on && <WikiTab tabRef={tabRef} onRestore={() => minimise(false)} />}
      {shown && (layer ? createPortal(helpFrame, layer) : helpFrame)}
    </>
  );
};
