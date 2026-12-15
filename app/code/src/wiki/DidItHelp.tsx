import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18next from 'i18next';
import { X } from 'lucide-react';
import { useGameLive } from '../hooks/useGameLive';
import { useJobs } from '../services/jobs';
import { useSpotTarget } from '../components/common/HelpSpotlight';
import { learnHelped } from './wikiLearn';
import { WIKI_SHOWN_EVENT } from './wikiEvents';
import { wikiPage } from './wikiPages';

const asked = new Set<string>();
const SHOW_MS = 8000;

export const canAsk = (page: string | null, busy: boolean, seen: Set<string> = asked): page is string => !!page && !busy && !seen.has(page) && !!wikiPage(page, 'en');

export const DidItHelp: React.FC<{ left: { page: string; n: number } | null }> = ({ left }) => {
  const { t } = useTranslation();
  const { snap } = useGameLive();
  const running = useJobs().some((j) => j.state === 'running');
  const busy = !!snap || running;
  const [page, setPage] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<string | null>(null);
  const lit = useSpotTarget();
  const wasLit = useRef(false);
  const busyRef = useRef(busy);
  busyRef.current = busy;

  const ask = (p: string | null) => {
    if (!canAsk(p, busyRef.current)) return;
    asked.add(p);
    setPage(p);
  };

  useEffect(() => ask(left?.page ?? null), [left]);
  useEffect(() => {
    const on = (e: Event) => {
      const p = (e as CustomEvent<string | undefined>).detail;
      if (p) setWaiting(p);
    };
    window.addEventListener(WIKI_SHOWN_EVENT, on);
    return () => window.removeEventListener(WIKI_SHOWN_EVENT, on);
  }, []);
  useEffect(() => {
    if (!waiting) return;
    if (lit) wasLit.current = true;
    else if (wasLit.current) {
      wasLit.current = false;
      setWaiting(null);
      ask(waiting);
    }
    const timer = window.setTimeout(() => (setWaiting(null), ask(waiting)), 6000);
    return () => window.clearTimeout(timer);
  }, [waiting, lit]);
  useEffect(() => {
    if (!page) return;
    const timer = window.setTimeout(() => setPage(null), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [page]);

  if (!page) return null;
  const answer = (yes: boolean) => {
    learnHelped(page, yes);
    setPage(null);
  };
  const title = wikiPage(page, i18next.language)?.title ?? page;
  return (
    <div role="status" aria-live="polite" style={{ bottom: 'calc(16px + var(--pz-taskbar-bottom, 0px))' }} className="pz-toast pz-toast-s pz-float fixed left-4 z-[60] flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-700 bg-slate-900/95 text-xs text-slate-200 shadow-lg">
      <span>
        {t('wiki.didHelp')} <span className="pz-quiet text-slate-400">{title}</span>
      </span>
      <button type="button" data-tone="good" onClick={() => answer(true)} className="pz-btn pz-btn-quiet px-2 py-0.5 rounded border border-slate-600 hover:bg-slate-800 cursor-pointer">
        {t('wiki.yes')}
      </button>
      <button type="button" data-tone="neutral" onClick={() => answer(false)} className="pz-btn pz-btn-quiet px-2 py-0.5 rounded border border-slate-600 hover:bg-slate-800 cursor-pointer">
        {t('wiki.no')}
      </button>
      <button type="button" data-tone="neutral" onClick={() => setPage(null)} className="pz-btn pz-btn-icon p-0.5 text-slate-400 hover:text-slate-200 cursor-pointer" aria-label={t('help.close')}>
        <X className="w-3 h-3" aria-hidden="true" />
      </button>
    </div>
  );
};
