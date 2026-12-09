import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { SHOW_WELCOME_EVENT } from '../onboarding/tour';
import i18next from 'i18next';
import { HelpCircle, X } from 'lucide-react';
import { ActiveTab } from '../../types';
import { PageGuide } from './PageGuide';
import { GUIDE_OF_TAB, guideSeen, markGuideSeen } from './screenGuides';
import { HelpRef, HelpScreenContext, HelpSpotlightLayer, spotlight } from './HelpSpotlight';
import { HelpFrame, HelpTab } from './HelpWindow';
import { HelpWindowState, readHelpWindow, saveHelpWindow } from './helpWindowState';
import { getWins, useExternalWindow, useWindowLayer, useWins, winFocus } from '../../services/windows';
import { frontWin, stackIndex } from '../../utils/windows';
import { useTaskbar } from '../../services/taskbar';
import { SHORTCUTS_PAGE, shortcutsMarkdown } from './shortcutsPage';

/**
 * The help of each screen: `docs/app/<lang>/<page>.md`, written for the player, bundled into the
 * app. The "?" button (or F1) opens the page of the screen in front, in the app's language.
 */
const PAGES = import.meta.glob('../../../docs/app/*/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const PAGE_OF_TAB: Record<ActiveTab, string> = {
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
  // the folder of this language: its exact code (pt-BR), else its first part (es-AR reads es)
  const has = (l: string) => Object.keys(PAGES).some((path) => path.includes(`/${l}/`));
  const lang = has(language) ? language : language.split('-')[0];
  // (a byte-order mark an editor left at the start would hide the title)
  const find = (l: string) => Object.entries(PAGES).find(([path]) => path.endsWith(`/${l}/${page}.md`))?.[1]?.replace(/^﻿/, '') ?? null;
  return find(lang) ?? find('en');
}

const HELP_PAGE_EVENT = 'pzms-help-page';
/** Opens the help on one page (the quick search's help topics). */
export const openHelpPage = (page: string) => window.dispatchEvent(new CustomEvent<string>(HELP_PAGE_EVENT, { detail: page }));

/** Every page's title and its "##" headings, in this language. */
export const helpTopics = (language: string): { page: string; title: string; headings: string[] }[] =>
  [...new Set([...Object.keys(PAGES).map((p) => p.replace(/^.*\/([^/]+)\.md$/, '$1')), SHORTCUTS_PAGE])].map((page) => {
    const text = helpPage(page, language) ?? '';
    const clean = (h: string) => h.replace(/[*`]/g, '').trim();
    return { page, title: clean(text.match(/^#\s+(.+)$/m)?.[1] ?? page), headings: [...text.matchAll(/^##\s+(.+)$/gm)].map((m) => clean(m[1])) };
  });

/** `**bold**`, `` `code` ``, `[text](ui:id)` (points at the screen) and `[text](help:page)` inside a line, as React nodes. */
function inline(text: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(\[[^\]]+\]\((?:ui|help):[\w.-]+\)|\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const token = m[0];
    const ref = token.match(/^\[([^\]]+)\]\(ui:([\w.-]+)\)$/);
    const page = token.match(/^\[([^\]]+)\]\(help:([\w.-]+)\)$/);
    out.push(
      page ? (
        <button key={m.index} type="button" onClick={() => openHelpPage(page[2])} className="text-sky-300 hover:text-sky-200 underline cursor-pointer">{page[1]}</button>
      ) : ref ? (
        <HelpRef key={m.index} id={ref[2]}>{ref[1]}</HelpRef>
      ) : token.startsWith('**') ? (
        <b key={m.index} className="text-slate-100">{token.slice(2, -2)}</b>
      ) : (
        <code key={m.index} className="px-1 rounded bg-slate-800 text-emerald-300 text-[0.92em]">{token.slice(1, -1)}</code>
      )
    );
    last = m.index + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** The small part of Markdown the help pages use: headings, paragraphs, lists. */
export const MiniMarkdown: React.FC<{ text: string }> = ({ text }) => {
  const blocks = useMemo(() => {
    const out: React.ReactNode[] = [];
    let para: string[] = [];
    let list: { ordered: boolean; items: string[] } | null = null;
    const flush = () => {
      if (para.length) {
        out.push(<p key={out.length} className="text-[12.5px] leading-relaxed text-slate-300">{inline(para.join(' '))}</p>);
        para = [];
      }
      if (list) {
        const items = list.items.map((it, i) => <li key={i}>{inline(it)}</li>);
        out.push(
          list.ordered ? (
            <ol key={out.length} className="list-decimal pl-5 space-y-1 text-[12.5px] text-slate-300">{items}</ol>
          ) : (
            <ul key={out.length} className="list-disc pl-5 space-y-1 text-[12.5px] text-slate-300">{items}</ul>
          )
        );
        list = null;
      }
    };
    for (const raw of text.replace(/\r/g, '').split('\n')) {
      const line = raw.trimEnd();
      const heading = line.match(/^(#{1,3})\s+(.*)$/);
      const bullet = line.match(/^\s*[-*]\s+(.*)$/);
      const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (heading) {
        flush();
        const level = heading[1].length;
        const cls = level === 1 ? 'text-lg font-bold text-slate-100' : level === 2 ? 'text-sm font-bold text-emerald-300 pt-2' : 'text-[13px] font-bold text-slate-200 pt-1';
        out.push(<div key={out.length} className={cls}>{inline(heading[2])}</div>);
      } else if (bullet || numbered) {
        const ordered = !bullet;
        if (para.length || (list && list.ordered !== ordered)) flush();
        if (!list) list = { ordered, items: [] };
        list.items.push((bullet ?? numbered)![1]);
      } else if (line.trim() === '') {
        flush();
      } else if (list && /^\s{2,}/.test(raw)) {
        // A list item that goes on over the next line.
        list.items[list.items.length - 1] += ' ' + line.trim();
      } else {
        if (list) flush();
        para.push(line.trim());
      }
    }
    flush();
    return out;
  }, [text]);
  return <div className="space-y-2.5">{blocks}</div>;
};

/** The "?" button in the corner and the help it toggles: a column on the right, a window, or a tab on the edge. */
export const HelpButton: React.FC<{ tab: ActiveTab }> = ({ tab }) => {
  const { t } = useTranslation();
  const [win, setWin] = useState<HelpWindowState>(readHelpWindow);
  const [open, setOpen] = useState(win.minimised);
  const [page, setPage] = useState<string>(PAGE_OF_TAB[tab]);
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
    setOpen(true);
    if (win.minimised) minimise(false);
  };
  useEffect(() => {
    const on = (e: Event) => openPageLatest.current((e as CustomEvent<string>).detail);
    window.addEventListener(HELP_PAGE_EVENT, on);
    return () => window.removeEventListener(HELP_PAGE_EVENT, on);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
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
  const guide = page === PAGE_OF_TAB[tab] ? GUIDE_OF_TAB[tab] : null;
  const [hintDone, setHintDone] = useState(0);
  const hint = GUIDE_OF_TAB[tab];
  const showHint = !open && hint !== null && hintDone >= 0 && !guideSeen(hint);

  useEffect(() => {
    if (shown && guide) markGuideSeen(guide);
  }, [shown, guide]);
  useEffect(() => {
    if (!shown) spotlight.clear();
  }, [shown]);

  const dismissHint = () => {
    if (hint) markGuideSeen(hint);
    setHintDone((n) => n + 1);
  };

  const link = 'text-[11px] font-normal text-slate-400 hover:text-slate-200 underline cursor-pointer';
  const links = (
    <>
      {page !== 'index' && (
        <button type="button" onClick={() => setPage('index')} className={link}>
          {t('help.allScreens')}
        </button>
      )}
      {page === 'index' && PAGE_OF_TAB[tab] !== 'index' && (
        <button type="button" onClick={() => setPage(PAGE_OF_TAB[tab])} className={link}>
          {t('help.thisScreen')}
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          close();
          window.dispatchEvent(new Event(SHOW_WELCOME_EVENT));
        }}
        className="ml-auto text-[11px] text-emerald-400 hover:text-emerald-300 underline cursor-pointer"
      >
        {t('welcome.again')}
      </button>
    </>
  );

  const helpFrame = (
    <HelpFrame win={win} onWin={changeWin} onClose={close} onMinimise={() => minimise(true)} links={links} panelRef={panelRef} z={z} onFront={toFront}>
      {guide && <PageGuide page={guide} />}
      <HelpScreenContext.Provider value={tab}>
        <MiniMarkdown text={text} />
      </HelpScreenContext.Provider>
    </HelpFrame>
  );

  // Docked, the column covers the corner: the "?" sits on its left edge, by its title, so it can still close it.
  const docked = shown && win.mode === 'docked';
  return (
    <>
      {showHint && (
        <div style={{ bottom: 'calc(1.25rem + var(--pz-taskbar-bottom, 0px))' }} className="pz-float fixed right-16 z-40 flex items-center gap-1 rounded-full bg-slate-900 border border-sky-800 shadow-lg pl-3 pr-1 py-1 text-[11px] text-sky-200">
          <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 hover:text-sky-100 cursor-pointer">
            <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
            {t('guide.whatIsThis')}
          </button>
          <button type="button" onClick={dismissHint} className="p-1 rounded-full hover:bg-slate-800 text-slate-400 cursor-pointer" aria-label={t('help.close')}>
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
      {open && win.minimised && !bar.on && <HelpTab tabRef={tabRef} onRestore={() => minimise(false)} />}
      {shown && (layer ? createPortal(helpFrame, layer) : helpFrame)}
    </>
  );
};
