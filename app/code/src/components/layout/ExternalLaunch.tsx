import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Loader2, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { goTo } from '../common/goTo';
import { readLive, useGuardianLive } from '../guardianLive/live';
import { liveWords } from '../guardianLive/liveWords';
import { launchError, launcherRequest, launcherReview, type LauncherReport } from './launcherReview';

const button = 'pz-btn pz-button px-3 py-1.5 text-xs disabled:opacity-50';
type Saved = { path: string; trusted: boolean };

export function ExternalLaunch({ onClose, onLaunching }: { onClose: () => void; onLaunching: (busy: boolean) => void }) {
  const { t, i18n } = useTranslation();
  const live = useGuardianLive();
  const [saved, setSaved] = useState<Saved | null>(null);
  const [path, setPath] = useState('');
  const [report, setReport] = useState<LauncherReport | null>(null);
  const [defender, setDefender] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState<ReturnType<typeof launchError> | null>(null);
  const [busy, setBusy] = useState<'init' | 'pick' | 'check' | 'forget' | 'start' | null>('init');
  const [started, setStarted] = useState<number | null>(null);
  const lock = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    let here = true;
    void invoke<Saved | null>('launcher_status').then(value => {
      if (!here) return;
      setSaved(value);
      setPath(value?.path ?? '');
    }).catch(e => { if (here) setError(launchError(e)); })
      .finally(() => { if (here) setBusy(null); });
    return () => { here = false; mounted.current = false; };
  }, []);

  function clearReview() {
    setReport(null);
    setConfirmed(false);
    setRemember(false);
    setError(null);
  }

  async function run(action: 'pick' | 'check' | 'forget' | 'start') {
    if (lock.current || busy || started != null) return;
    lock.current = true;
    setBusy(action);
    setError(null);
    try {
      if (action === 'start') {
        const current = readLive();
        const args = launcherRequest(report, path, confirmed, remember, defender, current.enabled ? current.scope : null);
        if (!args) return;
        onLaunching(true);
        setStarted(await invoke<number>('launcher_start', args));
      } else if (action === 'forget') {
        await invoke('launcher_forget');
        clearReview();
        if (path === saved?.path) setPath('');
        setSaved(null);
      } else {
        const selected = action === 'pick' ? await invoke<string | null>('launcher_pick') : path;
        if (!selected || !mounted.current) return;
        clearReview();
        setPath(selected);
        setBusy('check');
        const next = await invoke<LauncherReport>('launcher_inspect', { path: selected, defender });
        setPath(next.path);
        setReport(next);
        setRemember(launcherReview(next, defender).recognised);
      }
    } catch (e) {
      clearReview();
      setError(launchError(e));
    } finally {
      if (action === 'start') onLaunching(false);
      setBusy(null);
      lock.current = false;
    }
  }

  const review = report && launcherReview(report, defender);
  const showGuardian = () => {
    onClose();
    void goTo({ screen: 'MONITOR', sub: 'guardianLive', quiet: true });
  };
  return <div className="min-h-0 overflow-y-auto px-4 py-3 space-y-3 text-xs leading-relaxed">
    <div className="pz-panel p-3 flex flex-wrap gap-2 items-center">
      <span className="flex items-center gap-1.5 font-semibold"><ShieldCheck size={16} aria-hidden="true" />Guardian Live · {liveWords(i18n.language || 'en').status[live.status]}</span>
      <button type="button" className={button + ' ml-auto'} data-tone="neutral" disabled={!!busy} onClick={showGuardian}>{t('externalLaunch.monitor')} ↗</button>
    </div>

    {started != null ? <p role="status">{t('externalLaunch.started')} · PID {started}</p> : <>
      <p>{t('externalLaunch.scope')}</p>
      <fieldset disabled={!!busy} className="flex flex-col gap-2 min-w-0">
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={defender} onChange={e => { clearReview(); setDefender(e.target.checked); }} />
          {t('externalLaunch.defenderScan')}
        </label>
        <p className="text-ink-3">{t('externalLaunch.privacy')}</p>
        {path && <div className="break-all select-text"><strong>{t('externalLaunch.file')}</strong> · {path}</div>}
        <div className="flex flex-wrap gap-2">
          <button type="button" data-tone="neutral" className={button} onClick={() => void run('pick')}>{t('externalLaunch.choose')}</button>
          {path && <button type="button" data-tone="go" className={button} onClick={() => void run('check')}>{t(report ? 'externalLaunch.inspect' : 'externalLaunch.review')}</button>}
          {saved && path === saved.path && <button type="button" data-tone="neutral" className={button} onClick={() => void run('forget')}>{t('externalLaunch.forget')}</button>}
        </div>
      </fieldset>

      {busy && <div role="status" className="flex gap-2 items-center"><Loader2 className="animate-spin" size={14} aria-hidden="true" />{busy === 'check' && t('externalLaunch.checking')}</div>}
      {error && <div role="alert" className="text-warn-300">{t('externalLaunch.error.' + error)}</div>}

      {report && review && <section aria-label="Guardian" className="pz-panel p-3 space-y-2">
        {report.changed && <p role="alert" className="text-warn-300">{t('externalLaunch.changed')}</p>}
        {review.recognised && <p>{t('externalLaunch.trusted')}</p>}
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
          <dt>{t('externalLaunch.signature')}</dt>
          <dd className="break-words">{t('externalLaunch.' + (report.signature === 'invalid' ? 'invalidSig' : report.signature))}{report.publisher && <> · {report.publisher}</>}</dd>
          <dt>{t('externalLaunch.defender')}</dt><dd>{t('externalLaunch.' + report.defender)}</dd>
          <dt>{t('externalLaunch.adjacent')}</dt><dd>{report.jars} JAR · {report.dlls} DLL</dd>
        </dl>
        {report.partial && <p className="text-warn-300">{t('externalLaunch.partial')}</p>}
        {report.flags.length > 0 && <details>
          <summary className="cursor-pointer font-semibold">{t('externalLaunch.flagCount', { count: report.flags.length })}</summary>
          <p>{t('externalLaunch.jarFlags')}</p>
          <ul className="list-disc pl-5">{report.flags.map(flag => <li key={flag}>{t('backendText.fragments.' + flag)}</li>)}</ul>
        </details>}
        <details>
          <summary className="cursor-pointer">{t('externalLaunch.details')}</summary>
          <p className="font-mono break-all select-text">SHA-256 · {report.sha256}</p>
        </details>
        {!review.allowed && <p role="alert" className="text-warn-300">{t('externalLaunch.error.blocked')}</p>}
      </section>}

      {review?.allowed && <fieldset disabled={!!busy} className="space-y-2">
        <p>{t('externalLaunch.limits')}</p>
        {review.mayRemember && <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} />
          {t('externalLaunch.remember')}
        </label>}
        <label className="flex items-center gap-2 cursor-pointer font-bold">
          <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
          {t('externalLaunch.acknowledge')}
        </label>
        <button type="button" data-tone="go" className={button + ' pz-btn-primary'} disabled={!confirmed || !!busy} onClick={() => void run('start')}>{t('externalLaunch.start')}</button>
      </fieldset>}
    </>}
  </div>;
}
