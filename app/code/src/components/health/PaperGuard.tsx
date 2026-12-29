import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useTranslation } from 'react-i18next';
import { ask } from '../common/ask';

export function PaperGuard({ profile, changed }: {profile: string; changed: () => void}) {
  const { t } = useTranslation();
  const [state, setState] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let live = true;
    void invoke<string>('paper_guard_cmd', {profile, action: 'check'}).then(value => {
      if (live) setState(value);
    }).catch(() => { if (live) setState('failed'); });
    return () => { live = false; };
  }, [profile, refresh]);
  const action = state === 'ready' ? 'install' : ['installed', 'stale'].includes(state) ? 'undo' : '';
  const run = async () => {
    if (!action || busy || !await ask({title: t('paperGuard.title'), body: t('paperGuard.' + action + 'Ask'), confirm: t('paperGuard.' + action)})) return;
    setBusy(true);
    setError('');
    try {
      const next = await invoke<string>('paper_guard_cmd', {profile, action});
      setState(next);
      changed();
    } catch (err) {
      setError(err === 'running' ? 'running' : 'failed');
    } finally { setBusy(false); }
  };
  return <section className="pz-card space-y-2 rounded-lg border border-line-hi p-4 text-sm" aria-busy={busy}>
    <strong>{t('paperGuard.title')}</strong>
    {state && <p role="status">{t('paperGuard.' + state)}</p>}
    {error && <p role="alert">{t('paperGuard.' + error)}</p>}
    <div className="flex flex-wrap gap-2">
      {action && <button type="button" className="rounded bg-info-800 px-3 py-2 font-bold" disabled={busy} onClick={() => void run()}>{t('paperGuard.' + action)}</button>}
      <button type="button" className="rounded border border-line-top px-3 py-2" disabled={busy} onClick={() => { setError(''); setRefresh(n => n+1); }}>{t('javaReview.retry')}</button>
    </div>
  </section>;
}
