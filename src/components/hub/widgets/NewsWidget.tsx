import React from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw } from 'lucide-react';
import { TauriService } from '../../../services/tauri';
import { Button } from '../../../theme/ui';
import { GameNews, branchText, eventLine, freshness, installedText, recentEvents } from '../gameNews';
import { GoTo, Muted, ago } from './common';
import type { CycleView } from '../../whatsnew/cycle/cycleApi';
import { hubLine } from '../../whatsnew/cycle/cycle';
import { cycleTitle } from '../../whatsnew/cycle/GameCycles';

const day = (secs: number, lang: string) => new Date(secs * 1000).toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' });

/** The game's official news, its branches' builds and what changed lately. */
export const NewsWidget: React.FC<{ data: GameNews | null; busy: boolean; failed: boolean; onRefresh: () => void; max: number; cycle?: CycleView | null; go?: GoTo | null }> = ({ data, busy, failed, onRefresh, max, cycle, go }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  if (!data) return <Muted>{failed ? t('hub.news.failed') : t('hub.news.reading')}</Muted>;
  const events = recentEvents(data.events, Date.now() / 1000);
  const fresh = freshness(data);
  const line = hubLine(cycle ?? null);
  return (
    <div className="flex flex-col gap-3">
      {line && (
        <div className="flex flex-wrap items-center gap-2">
          <p className={`text-[13px] leading-snug ${line.ready ? 'text-emerald-300' : 'text-amber-300'}`}>
            {line.ready ? t('whatsNew.cycle.hub.ready', { title: cycleTitle(line.cycle, t) }) : t('whatsNew.cycle.hub.line', { title: cycleTitle(line.cycle, t), done: line.done, total: line.total })}
          </p>
          {go && <Button size="sm" onClick={() => go('WHATS_NEW')}>{t('whatsNew.cycle.hub.open')}</Button>}
        </div>
      )}
      {events.map((e) => (
        <p key={`${e.kind}-${e.at}`} className="text-[13px] leading-snug text-amber-300">
          {eventLine(e, t)} <span className="text-[11px] text-slate-400">{ago(e.at, lang)}</span>
        </p>
      ))}
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
        <dt className="text-slate-400">{t('hub.news.stableLabel')}</dt>
        <dd className="text-slate-200">{branchText(data.stable, t)}</dd>
        <dt className="text-slate-400">{t('hub.news.preLabel')}</dt>
        <dd className="text-slate-200">{branchText(data.pre_release, t)}</dd>
        <dt className="text-slate-400">{t('hub.news.yourGame')}</dt>
        <dd className="text-slate-200">{installedText(data.installed, t)}</dd>
      </dl>
      {data.builds_source === 'news' && <Muted>{t('hub.news.fromNewsOnly')}</Muted>}
      <ul className="flex flex-col gap-2">
        {data.news.slice(0, max).map((n) => (
          <li key={n.gid} className="flex flex-col gap-0.5">
            <button type="button" className="hub-link text-left text-[13px] font-medium" onClick={() => void TauriService.openExternalUrl(n.url)} title={t('hub.news.readMore')}>
              {n.title}
            </button>
            <span className="text-[11px] text-slate-400">{day(n.date, lang)}</span>
            {n.excerpt && <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">{n.excerpt}</p>}
          </li>
        ))}
        {data.news.length === 0 && <Muted>{t('hub.news.none')}</Muted>}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={onRefresh} disabled={busy}>
          <RefreshCw className={`w-3.5 h-3.5${busy ? ' animate-spin' : ''}`} aria-hidden="true" /> {busy ? t('hub.news.checking') : t('hub.news.refresh')}
        </Button>
        <span className={`text-[11px] ${fresh.offline ? 'text-amber-300' : 'text-slate-500'}`}>
          {fresh.offline ? (fresh.at ? t('hub.news.offlineSince', { date: day(fresh.at, lang) }) : t('hub.news.offline')) : fresh.at ? t('hub.news.checked', { when: ago(fresh.at, lang) }) : ''}
        </span>
      </div>
    </div>
  );
};
