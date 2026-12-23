import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, ChevronLeft, ChevronRight, ExternalLink, Lightbulb, List, Newspaper, X } from 'lucide-react';
import { openNewsWindow } from '../windows/open';
import { NOTICE_EVENT, TauriService } from '../../services/tauri';
import { EMPTY_STRIP, NOTICE_HOLD_MS, StripItem, StripKind, StripState, TICKER_MS, settleNotice, currentItem, dismissItem, pushNotice, stepStrip, tickerNext, withSource } from '../../services/noticeQueue';
import { STRIP_RESTORE_EVENT, TIP_COUNT, keepDismissed, readDismissed, stripPrefs } from '../../services/noticeStrip';
import { useGameNews } from '../hub/useGameNews';
import type { StudioPathsUI } from '../settings/SettingsModule';

const ICON: Record<StripKind, React.ElementType> = { notice: Bell, news: Newspaper, tip: Lightbulb };
const motionOn = () => document.documentElement.getAttribute('data-motion') !== 'reduced';

export const NoticeStrip: React.FC<{ paths: StudioPathsUI }> = ({ paths }) => {
  const { t, i18n } = useTranslation();
  const prefs = stripPrefs.use();
  const [state, setState] = useState<StripState>(EMPTY_STRIP);
  const [listOpen, setListOpen] = useState(false);
  const [held, setHeld] = useState(false);
  const [resting, setResting] = useState(false);
  const news = useGameNews(paths, prefs.tips && paths.is_valid);
  const listRef = useRef<HTMLDivElement>(null);
  const [restored, setRestored] = useState(0);

  useEffect(() => {
    const on = () => {
      setResting(false);
      setRestored((n) => n + 1);
    };
    window.addEventListener(STRIP_RESTORE_EVENT, on);
    return () => window.removeEventListener(STRIP_RESTORE_EVENT, on);
  }, []);

  useEffect(() => {
    const on = (e: Event) => {
      setResting(false);
      setState((s) => pushNotice(s, (e as CustomEvent<string>).detail, Date.now()));
    };
    window.addEventListener(NOTICE_EVENT, on);
    return () => window.removeEventListener(NOTICE_EVENT, on);
  }, []);

  useEffect(() => {
    const tips: StripItem[] = prefs.tips ? Array.from({ length: TIP_COUNT }, (_, n) => ({ id: `tip:${n + 1}`, kind: 'tip', text: t(`strip.tips.t${n + 1}`), at: 0 })) : [];
    setState((s) => withSource(s, 'tip', tips, readDismissed()));
  }, [prefs.tips, t, i18n.language, restored]);

  useEffect(() => {
    const items: StripItem[] = prefs.tips ? (news.data?.news ?? []).slice(0, 3).map((n) => ({ id: `news:${n.gid}`, kind: 'news', text: n.title, url: n.url, at: n.date })) : [];
    setState((s) => withSource(s, 'news', items, readDismissed()));
  }, [prefs.tips, news.data, restored]);

  useEffect(() => {
    if (!prefs.ticker || held || listOpen) return;
    const timer = window.setInterval(() => motionOn() && setState((s) => tickerNext(s, Date.now())), TICKER_MS);
    return () => window.clearInterval(timer);
  }, [prefs.ticker, held, listOpen]);

  useEffect(() => {
    if (!listOpen) return;
    const close = (e: MouseEvent) => listRef.current && !listRef.current.contains(e.target as Node) && setListOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setListOpen(false);
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [listOpen]);

  const item = currentItem(state);
  useEffect(() => {
    if (!item || item.kind !== 'notice' || held || listOpen) return;
    const timer = window.setTimeout(() => {
      setState((s) => {
        const next = settleNotice(s, item.id);
        if (!next) setResting(true);
        return next ?? s;
      });
    }, NOTICE_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [item, held, listOpen]);
  if (!item || resting) return null;
  const dismiss = (it: StripItem) => {
    if (it.kind !== 'notice') keepDismissed(it.id);
    setState((s) => dismissItem(s, it.id));
  };
  const Icon = ICON[item.kind];
  const many = state.items.length > 1;
  const iconBtn = 'pz-btn pz-btn-icon p-1 rounded cursor-pointer hover:bg-white/10 disabled:opacity-40';

  return (
    <div
      data-object="notice-strip"
      data-kind={item.kind}
      role="status"
      aria-live="polite"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      className="pz-notice-strip relative flex items-center gap-2 px-4 py-1 border-b border-slate-800 bg-slate-950/70 text-xs text-slate-200 min-h-[30px]"
    >
      <Icon className="w-3.5 h-3.5 shrink-0 text-amber-300" aria-hidden="true" />
      <span className="pz-label text-[10px] font-bold uppercase tracking-wide text-slate-400 shrink-0">{t(`strip.kind.${item.kind}`)}</span>
      <span key={item.id} data-part="text" className={`flex-1 min-w-0 truncate${prefs.ticker ? ' pz-strip-in' : ''}`} title={item.text}>
        {item.text}
      </span>
      {item.url && (
        <button type="button" title={item.kind === 'news' ? t('rights.readInside') : undefined} onClick={() => item.kind === 'news' ? openNewsWindow(item.id.slice(5), item.text) : void TauriService.openExternalUrl(item.url!)} className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] text-sky-300 hover:bg-white/10 cursor-pointer shrink-0">
          {item.kind === 'news' ? <Newspaper className="w-3 h-3" aria-hidden="true" /> : <ExternalLink className="w-3 h-3" aria-hidden="true" />} {t('strip.read')}
        </button>
      )}
      {many && <span className="pz-quiet font-mono text-[10px] text-slate-500 shrink-0">{t('strip.position', { at: state.index + 1, count: state.items.length })}</span>}
      <button type="button" disabled={!many} onClick={() => setState((s) => stepStrip(s, -1))} className={iconBtn} aria-label={t('strip.prev')} title={t('strip.prev')}>
        <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      <button type="button" disabled={!many} onClick={() => setState((s) => stepStrip(s, 1))} className={iconBtn} aria-label={t('strip.next')} title={t('strip.next')}>
        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      <button type="button" onClick={() => setListOpen((o) => !o)} aria-expanded={listOpen} className={iconBtn} aria-label={t('strip.all')} title={t('strip.all')}>
        <List className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      <button type="button" onClick={() => dismiss(item)} className={iconBtn} aria-label={t('strip.dismiss')} title={t(item.kind === 'notice' ? 'strip.dismiss' : 'strip.dismissForGood')}>
        <X className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      {listOpen && (
        <div ref={listRef} role="dialog" aria-label={t('strip.all')} className="pz-menu absolute right-3 top-full mt-1 z-[90] w-[min(560px,90vw)] max-h-80 overflow-y-auto p-2 flex flex-col gap-1 bg-slate-900 border border-slate-700 shadow-2xl rounded-lg">
          {state.items.map((it, n) => {
            const RowIcon = ICON[it.kind];
            return (
              <div key={it.id} className={`flex items-start gap-2 px-2 py-1.5 rounded ${n === state.index ? 'bg-white/10' : ''}`}>
                <RowIcon className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
                <button type="button" onClick={() => setState((s) => ({ ...s, index: n }))} className="flex-1 min-w-0 text-left text-[11.5px] leading-snug cursor-pointer">
                  {it.text}
                </button>
                <button type="button" onClick={() => dismiss(it)} className={iconBtn} aria-label={t('strip.dismiss')}>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
