import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { useDownloads } from '../../services/downloads';
import { useJobs } from '../../services/jobs';
import { jobAmount, jobCurrent, jobHeading, jobProgress } from '../../utils/jobs';
import { FLASH_S, PillItem, elapsedText, jobTone, logSeconds, pillExpansion, pillView, recentEnded, shownRunning, steamProgress } from '../../utils/jobsPill';
import { PillBar, PillPanel } from './JobsPillRows';
import { useDownloadDone } from './SteamDownloadsBar';
import { formatBytes } from '../../utils/bytes';
import './jobsPill.css';

const toneText: Record<PillItem['tone'], string> = {
  running: 'text-sky-300',
  done: 'text-emerald-300',
  failed: 'text-amber-300',
};

const toneEdge: Record<PillItem['tone'], string> = {
  running: 'border-sky-700/60',
  done: 'border-emerald-600/60',
  failed: 'border-amber-600/60',
};

export const JobsPill: React.FC = () => {
  const { t } = useTranslation();
  const { view, info, openPage } = useDownloads();
  const jobs = useJobs();
  const steam = view?.steam ?? null;
  const [steamDone] = useDownloadDone(steam, false, FLASH_S * 1000);
  const [now, setNow] = useState(() => Date.now() / 1000);
  const [expanded, setExpanded] = useState(false);

  const active = steam && steam.phase !== 'idle' ? steam : null;
  const running = shownRunning(jobs, now);
  const ended = recentEnded(jobs, now);
  const live = !!active || jobs.some((j) => j.state === 'running') || !!ended || !!steamDone;

  useEffect(() => setNow(Date.now() / 1000), [jobs, steam]);
  useEffect(() => {
    if (!live) return;
    const tick = window.setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => window.clearInterval(tick);
  }, [live]);

  const names = new Map([...info].map(([id, i]) => [id, i.title] as [string, string]));
  const label = (items: string[]) => {
    const first = items.length ? names.get(items[0]) ?? items[0] : t('steamDownloads.someItem');
    return items.length > 1 ? t('steamDownloads.andMore', { name: first, count: items.length - 1 }) : first;
  };

  const runningItems: PillItem[] = running.map((j) => ({
    id: j.id,
    title: jobHeading(j, t),
    step: [jobCurrent(j, t), jobAmount(j, t)].filter(Boolean).join(' · ') || t('jobs.pill.working'),
    progress: jobProgress(j),
    tone: 'running',
    started: j.started,
  }));
  if (active) {
    const size = active.phase === 'downloading' && active.total_bytes != null
      ? `${active.done_bytes != null ? `${formatBytes(active.done_bytes)} / ` : ''}${formatBytes(active.total_bytes)}${active.rate_mbps ? ` · ${active.rate_mbps.toFixed(0)} Mbps` : ''}`
      : '';
    runningItems.unshift({
      id: 'steam',
      title: label(active.items),
      step: [t(`steamDownloads.phase.${active.phase}`), size].filter(Boolean).join(' · '),
      progress: steamProgress(active),
      tone: 'running',
      started: logSeconds(active.started),
    });
  }

  const endedItems: PillItem[] = [];
  if (steamDone) {
    endedItems.push({
      id: `steam-${steamDone.at}`,
      title: label(steamDone.items),
      step: steamDone.ok ? t('jobs.state.done') : `${t('jobs.state.failed')}: ${steamDone.result}`,
      progress: null,
      tone: steamDone.ok ? 'done' : 'failed',
      started: null,
    });
  }
  if (ended) {
    endedItems.push({
      id: ended.id,
      title: jobHeading(ended, t),
      step: [t(`jobs.state.${ended.state}`), ended.error].filter(Boolean).join(': '),
      progress: null,
      tone: jobTone(ended.state),
      started: null,
    });
  }

  const shown = pillView(runningItems, endedItems);
  const expansion = pillExpansion(runningItems, expanded);
  useEffect(() => {
    if (!expansion.expandable) setExpanded(false);
  }, [expansion.expandable]);
  if (!shown) return null;
  const { main, count } = shown;
  const busy = main.tone === 'running';
  const pct = main.progress != null ? Math.round(main.progress * 100) : null;
  const Icon = main.tone === 'done' ? CheckCircle2 : main.tone === 'failed' ? AlertTriangle : Loader2;
  const elapsed = busy ? elapsedText(main.started, now) : '';

  const body = (
    <>
      <div className="flex items-center gap-2 min-w-0 text-[11px]">
        <Icon className={`w-4 h-4 shrink-0 ${toneText[main.tone]} ${busy ? 'pz-jobs-pill-spin' : ''}`} aria-hidden="true" />
        {busy && <span className="pz-count shrink-0 px-1.5 rounded-full border border-sky-700/60 text-[10px] font-semibold text-sky-200">{t('jobs.pill.active', { count })}</span>}
        <span className="flex-1 min-w-0 truncate font-semibold text-slate-100">{main.title}</span>
        {busy && pct != null && <span className="pz-number font-mono text-sky-200 shrink-0">{pct}%</span>}
      </div>
      {busy && <PillBar progress={main.progress} />}
      <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-400">
        {busy && <span className="pz-jobs-pill-dot w-1.5 h-1.5 shrink-0 rounded-full bg-sky-400" aria-hidden="true" />}
        <span className="pz-quiet flex-1 min-w-0 truncate">{main.step}</span>
        {elapsed && <span className="pz-mono font-mono shrink-0">{elapsed}</span>}
      </div>
    </>
  );

  const box = `pz-menu pz-float pz-jobs-pill block w-full text-left px-3 py-2 border bg-slate-900/95 shadow-lg ${toneEdge[main.tone]}`;
  return (
    <div
      style={{ bottom: 'calc(1rem + var(--pz-taskbar-bottom, 0px))' }}
      className="fixed right-16 z-[45] w-72 max-w-[calc(100vw-6rem)]"
      role="status"
      aria-live="polite"
    >
      {expansion.open ? (
        <PillPanel view={expansion} count={count} now={now} onCollapse={() => setExpanded(false)} onSeeAll={openPage} />
      ) : expansion.expandable ? (
        <button type="button" onClick={() => setExpanded(true)} aria-expanded="false" className={`${box} cursor-pointer hover:border-sky-500/70`} title={t('jobs.pill.expand')} aria-label={`${main.title}. ${main.step}. ${t('jobs.pill.expand')}`}>
          {body}
        </button>
      ) : openPage ? (
        <button type="button" onClick={openPage} className={`${box} cursor-pointer hover:border-sky-500/70`} title={t('jobs.pill.open')} aria-label={`${main.title}. ${main.step}. ${t('jobs.pill.open')}`}>
          {body}
        </button>
      ) : (
        <div className={box}>{body}</div>
      )}
    </div>
  );
};
