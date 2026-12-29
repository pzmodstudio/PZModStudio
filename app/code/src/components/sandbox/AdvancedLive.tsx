import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameLive } from '../../hooks/useGameLive';
import { openCompanion } from '../windows/open';
import { readPresentMon } from './presentMon';

export function AdvancedLive() {
  const {snap} = useGameLive();
  const {t} = useTranslation();
  if (!snap?.running || !snap.pid) return <p className="p-4">{t('perf.start')}</p>;
  const j = snap.jvm_metrics;
  const d = snap.display_metrics;
  const val = (n?: number|null, suffix='') => n == null ? '—' : n.toLocaleString(undefined,{maximumFractionDigits:1}) + suffix;
  const row = (label:string, value:string) => <div className="flex flex-wrap justify-between gap-1"><dt>{label}</dt><dd className="font-mono text-ink-1">{value}</dd></div>;
  return <div className="h-full overflow-auto p-4 space-y-4 text-xs text-ink-2">
    <div className="flex items-center justify-between">
      <button type="button" className="pz-btn" data-tone="neutral" onClick={openCompanion}>{t('doctorChat.title')}</button>
      <span>PID {snap.pid}</span>
    </div>
    <div><strong>{t('perf.guide')}</strong><p>{t('perf.missing')}</p></div>
    <section className="pz-panel p-3 space-y-2"><strong>GPU</strong>
      <dl>{row(t('perf.engine'),val(d?.gpu_3d_pct,'%'))}
        {row(t('perf.memory'),val(d?.dedicated_mb)+' / '+val(d?.shared_mb)+' MiB')}</dl>
      <p>{t('perf.gpuTip')}</p>
    </section>
    <section className="pz-panel p-3 space-y-2"><strong>Java · {j?.collector || '—'}</strong>
      <dl>{row(t('perf.threads'),val(j?.threads)+' / '+val(j?.peak_threads))}
        {row(t('perf.delta'),val(j?.gc_delta_ms,' ms'))}
        {row(t('perf.total'),val(j?.gc_ms,' ms'))}</dl>
      <p>{t('perf.gcTip')}</p>
    </section>
    <DisplayImport key={snap.pid} pid={snap.pid}/>
  </div>;
}

function DisplayImport({pid}:{pid:number}) {
  const {t} = useTranslation();
  const [stats,setStats] = useState<ReturnType<typeof readPresentMon>>();
  const request = useRef(0);
  async function read(file:File) {
    const id=++request.current;
    setStats(undefined);
    try {
      const result=file.size <= 8388608 ? readPresentMon(await file.text(),pid) : null;
      if (id === request.current) setStats(result);
    } catch {
      if (id === request.current) setStats(null);
    }
  }
  return <section className="pz-panel p-3 space-y-2">
    <strong>{t('perf.screen')}</strong>
    <p>{t('perf.hint')}</p>
    <label data-tone="neutral" className="pz-btn cursor-pointer focus-within:ring-2">{t('perf.csv')}
      <input className="sr-only" type="file" accept=".csv" onChange={e=>{
        const file=e.target.files?.[0];
        e.target.value='';
        if(file) void read(file);
      }}/>
    </label>
    <div role="status">{stats === null ? t('perf.bad') : stats &&
      <p>{t('perf.file')} · {stats.fps.toFixed(1)} FPS · p95 {stats.p95.toFixed(1)} ms · {t('perf.intervals')} {stats.count}</p>}</div>
  </section>;
}
