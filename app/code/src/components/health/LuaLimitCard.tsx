import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useTranslation } from 'react-i18next';
import { RefreshCw } from 'lucide-react';
import { ask } from '../common/ask';
import { DraftPreview, type Draft } from './DraftPreview';

type Runtime = { square: boolean; container: boolean; panels?: boolean; files: string[]; living: boolean; fish: boolean; weather: string[]; owned: boolean; present: boolean };

export function LuaLimitCard({ profile, active, only, stamp, changed }: {
  profile: string | null; active: boolean; only: boolean; stamp: unknown; changed: () => void;
}) {
  const { t } = useTranslation();
  const [onlyStatus, setOnlyStatus] = useState('');
  const [status, setStatus] = useState('');
  const [current, setRuntime] = useState<Runtime | null>(null);
  const [saved, setSaved] = useState<(Runtime & { name: string }) | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [readError, setReadError] = useState(false);
  const runtime = saved ?? current;
  const [failed, setFailed] = useState(false);
  const files = current?.files ?? [];
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState(0);
  useEffect(() => {
    let live = true;
    setBusy(true);
    const read = active && profile ? invoke<string>('vio_check_cmd', { profile, apply: false }).catch(() => 'failed') : Promise.resolve('');
    const readOnly = only && profile ? invoke<string>('vio_check_cmd', { profile, apply: false, only: true }).catch(() => 'failed') : Promise.resolve('');
    void Promise.all([read, readOnly, invoke<Runtime>('lua_limits_cmd').catch(() => null)]).then(([next, second, log]) => {
      if (live) { setStatus(next); setOnlyStatus(second); setRuntime(log); setBusy(false); }
    });
    return () => { live = false; };
  }, [profile, active, only, stamp, check]);
  const apply = async (forOnly = false) => {
    const update = forOnly ? setOnlyStatus : setStatus;
    if (!profile || busy || (forOnly ? onlyStatus : status) !== 'ready') return;
    if (!(await ask({ title: forOnly ? 'Viewpoint - Interaction Only' : t('vio.title'), body: t('vio.confirm'), confirm: t('vio.action') }))) return;
    setBusy(true);
    try {
      const result = await invoke<string>('vio_check_cmd', { profile, apply: true, only: forOnly });
      update(result || 'unknown');
      if (result === 'covered' || result === 'exists') changed();
    } catch { update('failed'); }
    finally { setBusy(false); }
  };
  const toggle = async (skip: boolean) => {
    if (!await ask({ title: 'LivingProps', body: t('viewRuntime.confirm'), confirm: t(skip ? 'viewRuntime.off' : 'viewRuntime.on') })) return;
    setBusy(true);
    setFailed(false);
    try { await invoke('living_switch_cmd', { skip }); setCheck(v => v + 1); }
    catch { setFailed(true); setBusy(false); }
  };
  const openLog = async () => {
    setReadError(false);
    try {
      const result = await invoke<typeof saved>('lua_limits_cmd', { saved: true });
      if (result) setSaved(result);
    } catch { setReadError(true); }
  };
  const row = (key: 'living' | 'fish' | 'weather' | 'square' | 'container', name: string, evidence: string) => {
    const message = [name, evidence, t('viewRuntime.' + key + 'Note')].join('\n\n');
    return <div className="flex flex-wrap items-center gap-2 border-t border-line-hi pt-2">
      <p className="flex-1 min-w-[min(100%,18rem)] break-words">{t('viewRuntime.' + key, { files: evidence })}</p>
      <button type="button" className="pz-btn pz-pill-s text-xs px-3 py-2" data-tone="neutral" aria-label={t('health.authorNote.button') + ' · ' + name}
        onClick={() => setDraft({ kind: 'author', localized: true, load: async () => message })}>{t('health.authorNote.button')} · {name}</button>
    </div>;
  };
  const square = !!runtime?.square && (!!saved || active);
  const container = !!runtime?.container && (!!saved || only);
  const overlap = !saved && active && only && current?.panels;
  return <>
  {draft && <DraftPreview draft={draft} onClose={() => setDraft(null)} />}
  <button type="button" className="pz-btn pz-pill-s text-xs px-3 py-2" data-tone="neutral" onClick={() => void openLog()}>{t('viewRuntime.open')}</button>
  {readError && <p role="alert">{t('viewRuntime.readError')}</p>}
  {runtime && (saved || square || container || overlap || runtime.owned || runtime.living || runtime.fish || runtime.weather.length > 0) && <section className="pz-card space-y-2 rounded-lg border border-line-hi p-4 text-sm" aria-busy={busy}>
    <div className="flex items-center justify-between">
      <strong className="break-all">{saved ? t('viewRuntime.saved') + ' · ' + saved.name : t('viewRuntime.title')}</strong>
      {saved ? <button type="button" data-tone="neutral" className="pz-btn pz-pill-s px-3 py-2" onClick={() => setSaved(null)}>{t('dialogs.keep.close')}</button> :
      <button type="button" disabled={busy} aria-label={t('javaReview.retry')} title={t('javaReview.retry')} onClick={() => setCheck(v => v + 1)}><RefreshCw size={15} className={busy ? 'animate-spin' : ''}/></button>}
    </div>
    {saved && !square && !container && !runtime.living && !runtime.fish && !runtime.weather.length && <p>{t('viewRuntime.none')}</p>}
    {overlap && <p role="status" className="border-t border-line-hi pt-2">{t('viewRuntime.overlap')}</p>}
    {square && row('square','Viewpoint Interaction Overhaul','VIO_Panel.lua:494 · nearTarget · getX of non-table: null')}
    {container && row('container','Viewpoint - Interaction Only','Main.lua:150 · ItemContainer.getCustomName · getParent() == null')}
    {runtime.living && row('living','LivingProps','Mannequins: java.lang.IncompatibleClassChangeError: Found interface java.util.List, but class was expected')}
    {!saved && (runtime.owned || (runtime.living && !runtime.present)) && <button type="button" disabled={busy} className="rounded border border-line-top px-3 py-2" onClick={() => void toggle(!runtime.owned)}>{t(runtime.owned ? 'viewRuntime.on' : 'viewRuntime.off')}</button>}
    {failed && <p role="alert">{t('viewRuntime.failed')}</p>}
    {runtime.fish && row('fish','FishingView','wider fish spots switched off: java.lang.NoSuchFieldException: fboRenderChunk')}
    {runtime.weather.length > 0 && row('weather','TrueWeathers',runtime.weather.join(', '))}
  </section>}
  {only && onlyStatus && <section className="pz-card space-y-2 rounded-lg border border-line-hi p-4 text-sm" aria-busy={busy}>
    <div className="flex items-center justify-between gap-3">
      <strong>Viewpoint - Interaction Only</strong>
      <button type="button" disabled={busy} aria-label={t('javaReview.retry')} title={t('javaReview.retry')} onClick={() => setCheck(v => v + 1)}><RefreshCw size={15} className={busy ? 'animate-spin' : ''}/></button>
    </div>
    <p role="status">{t(onlyStatus === 'ready' ? 'viewRuntime.onlyReady' : onlyStatus === 'covered' ? 'viewRuntime.onlyCovered' : 'vio.' + onlyStatus)}</p>
    {onlyStatus === 'ready' && <button type="button" className="rounded bg-info-800 px-3 py-2 font-bold" disabled={busy} onClick={() => void apply(true)}>{t('vio.action')}</button>}
  </section>}
  {(status || files.length > 0) && <section className="pz-card space-y-2 rounded-lg border border-line-hi p-4 text-sm" aria-busy={busy}>
    <div className="flex items-center justify-between gap-3">
      <strong>{status ? t('vio.title') : t('vio.limit')}</strong>
      <button type="button" className="rounded border border-line-top p-2" title={t('javaReview.retry')} aria-label={t('javaReview.retry')} disabled={busy} onClick={() => setCheck(v => v + 1)}><RefreshCw size={15} className={busy ? 'animate-spin' : ''}/></button>
    </div>
    {status && <p role="status">{t('vio.' + status)}</p>}
    {files.length > 0 && <p className="text-ink-3 break-words">{t('vio.log', { files: files.join(', ') })}</p>}
    {status === 'ready' && <button type="button" className="rounded bg-info-800 px-3 py-2 font-bold" disabled={busy} onClick={() => void apply()}>{t('vio.action')}</button>}
  </section>}
  </>;
}
