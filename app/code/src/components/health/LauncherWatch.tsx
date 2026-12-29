import { useCallback, useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useTranslation } from 'react-i18next';
import { RefreshCw } from 'lucide-react';
import { launchLabels } from './launchLabels';

type Result = { enabled: boolean; changes: [string, string][]; stamp: string; missing: boolean; backup: string | null; install: string };
type Action = 'remember' | 'forget' | 'restore';

export function LauncherWatch({ settings, revision }: { settings: boolean; revision: string }) {
  const { i18n } = useTranslation();
  const [title, changed, review, restore, cancel, warning, saved, busy, failed, again, absent, enable, disable, explain, clean, missing, confirm] = launchLabels(i18n.language);
  const [data, setData] = useState<Result | null>(null);
  const [pending, setPending] = useState<Action | null>(null);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const [receipt, setReceipt] = useState('');
  const seq = useRef(0);
  const saving = useRef(false);
  const run = useCallback(async (action: Action | 'check', stamp = '') => {
    if (saving.current) return;
    saving.current = action !== 'check';
    const id = ++seq.current;
    setWorking(true);
    setPending(null);
    setError('');
    try {
      const value = await invoke<Result | null>('launcher_review_cmd', { action, expected: stamp, confirmed: action !== 'check' });
      if (id !== seq.current) return;
      setData(value);
      if (action !== 'check') setReceipt(value?.backup ?? '');
    } catch (e) {
      if (id === seq.current) {
        setData(null);
        setError(String(e) === 'busy' ? busy : failed);
      }
    } finally {
      saving.current = false;
      if (id === seq.current) setWorking(false);
    }
  }, [busy, failed]);
  useEffect(() => {
    setReceipt('');
    void run('check');
    const focus = () => { if (!saving.current) void run('check'); };
    window.addEventListener('focus', focus);
    return () => { window.removeEventListener('focus', focus); };
  }, [revision, run]);
  const drift = !!data?.changes.length;
  if (!error && !receipt && (!data || (!settings && !drift && !data.missing))) return null;
  const button = 'pz-btn pz-pill-s px-3 py-1 text-xs disabled:opacity-50';
  return <section className="rounded-lg border border-line-top p-3 space-y-2 text-xs" aria-label={title}>
    <div className="flex flex-wrap items-center gap-2">
      <strong className="text-ink">{title}</strong>
      <button type="button" data-tone="go" className={button} disabled={working} onClick={() => void run('check')} title={again} aria-label={again}>
        <RefreshCw size={14} className={working ? 'animate-spin' : ''} />
      </button>
      {data?.enabled && !drift && !data.missing && <span className="text-ink-3">{clean}</span>}
    </div>
    {error && <p role="alert">{error}</p>}
    {receipt && <p role="status" className="break-all">{saved} <code>{receipt}</code></p>}
    {data && <>
      {drift && <p>{changed}</p>}
      {data.missing && <p role="alert">{absent}</p>}
      {drift && <ul>{data.changes.map(([a,b]) => <li key={b} className="break-all"><code>{a || missing}</code> → <strong>{b}</strong></li>)}</ul>}
      {pending ? <div className="space-y-2">
        <p>{pending === 'restore' ? warning : pending === 'remember' ? explain : disable + '?'}</p>
        <code className="block break-all">{data.install}</code>
        <div className="flex flex-wrap gap-2">
          <button type="button" data-tone="neutral" className={button} onClick={() => setPending(null)}>{cancel}</button>
          <button type="button" data-tone="go" className="pz-btn pz-btn-primary px-3 py-1" disabled={working} onClick={() => void run(pending, data.stamp)}>{pending === 'restore' ? restore : confirm}</button>
        </div>
      </div> : <div className="flex flex-wrap gap-2">
        {drift && !data.missing && <button type="button" data-tone="go" disabled={working} className={button} onClick={() => setPending('restore')}>{review}</button>}
        {settings && <button type="button" data-tone="neutral" disabled={working} className={button} onClick={() => setPending(data.enabled ? 'forget' : 'remember')}>{data.enabled ? disable : enable}</button>}
      </div>}
    </>}
  </section>;
}
