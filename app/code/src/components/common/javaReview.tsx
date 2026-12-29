import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { invoke } from '@tauri-apps/api/core';
import { useTranslation } from 'react-i18next';
import { ShieldCheck } from 'lucide-react';
import type { StudioPathsUI } from '../settings/SettingsModule';
import type { BuildChoice } from '../builds/gameBuilds';
import { openWikiPage } from '../../wiki/wikiEvents';
import { GuardianPanel, guardianSummary, type GuardianReview } from '../health/GuardianPanel';
import { guardianWords } from '../health/GuardianWords';

type Row = { id: string; name: string; jar: string; state: 'approved' | 'changed' | 'unknown' | 'denied' | 'unreadable'; affected: string[] };
type Options = { paths: StudioPathsUI; ids?: string[]; server?: string; build?: BuildChoice | null; manual?: boolean; useApproved?: (only: boolean) => void; profileId?: string; guardianOnly?: boolean };

function Review({ options, finish }: { options: Options; finish: (go: boolean) => void }) {
  const { t, i18n } = useTranslation();
  const [inventory, setInventory] = useState<GuardianReview | null>(null);
  const [guardianError, setGuardianError] = useState(false);
  const { profileId, guardianOnly } = options;
  const ref = useRef<HTMLDialogElement>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [receipt, setReceipt] = useState('');
  const [repairError, setRepairError] = useState(false);
  const [all, setAll] = useState(false);
  const repair = async () => {
    setSaving(true);
    setRepairError(false);
    try {
      setReceipt(await invoke<string>('repair_zb_launcher_cmd', { confirmed: true }));
      setBusy(true);
      setAttempt(a => a + 1);
    } catch { setRepairError(true); }
    finally { setSaving(false); setConfirming(false); }
  };
  const [attempt, setAttempt] = useState(0);
  const { paths, ids, server, build, manual } = options;
  useEffect(() => {
    let live = true;
    const show = () => { if (live && !ref.current?.open) ref.current?.showModal(); };
    const timer = window.setTimeout(show, manual ? 0 : 500);
    const check = async () => {
        let alert = false;
        if (profileId && ids) {
          try {
            const current = await invoke<GuardianReview | null>('guardian_review_cmd', {userZomboidDir: paths.user_zomboid_dir, profileId, mods: ids, action: 'preflight', expected: null});
            if (!live) return;
            if (current && current.profile_id !== profileId) throw Error('profile');
            const summary = current && guardianSummary(current);
            alert = !!summary && (!summary.complete || summary.count > 0);
            setInventory(alert ? current : null);
            setGuardianError(false);
          } catch {
            if (!live) return;
            setInventory(null);
            setGuardianError(true);
            alert = true;
          }
        }
        const result = guardianOnly ? { rows: [], warning: null } : await invoke<{ rows: Row[]; warning: string | null }>('java_review_cmd', { mainInstall: build ? build.kind === 'steam' : !paths.workshop_dir.endsWith('/no-workshop'), paths, ids, server, prerelease: build?.data === 'prerelease', version: build?.version ?? null });
        if (!live) return;
        if (!manual && !attempt && !alert && !result.warning && result.rows.every(row => row.state === 'approved')) return finish(true);
        setWarning(result.warning);
        setRows(result.rows);
        show();
    };
    void check()
      .catch(() => { if (live) { setFailed(true); show(); } })
      .finally(() => { if (live) setBusy(false); window.clearTimeout(timer); });
    return () => { live = false; window.clearTimeout(timer); };
  }, [attempt, build, finish, ids, manual, paths, server, profileId, guardianOnly]);
  const pending = rows.filter(r => r.state !== 'approved').length;
  const missing = !busy && !failed && warning === 'loaderOption';
  const canChoose = missing && !!options.useApproved;
  const visible = pending && !all ? rows.filter(row => row.state !== 'approved') : rows;
  return <dialog ref={ref} aria-labelledby="java-review-title" onCancel={e => { e.preventDefault(); if (confirming) setConfirming(false); else if (!saving) finish(false); }}
    className="m-auto w-[42rem] max-w-[94vw] rounded-xl border border-line-hi bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/65">
    <div className="flex max-h-[90vh] overflow-y-auto flex-col gap-3 p-5 text-sm">
      <h2 id="java-review-title" className="flex items-center gap-2 font-bold text-lg"><ShieldCheck size={20}/>{guardianOnly ? 'Studio Guardian' : t('javaReview.title')}</h2>
      {confirming || saving ? <>
        <strong>{t('javaReview.repair')}</strong>
        <p>{t('javaReview.confirm')}</p>
        <div className="flex flex-wrap gap-2">
          <button disabled={saving} className="rounded border border-line-top px-3 py-2" onClick={() => setConfirming(false)}>{t('javaReview.cancel')}</button>
          <button disabled={saving} className="rounded bg-info-800 px-3 py-2" onClick={() => void repair()}>{t('javaReview.repair')}</button>
        </div>
      </> : <>
      <p className="text-info break-words">{server || (build?.data === 'prerelease' ? t('javaReview.preview') : t('javaReview.profile'))} {build?.version}</p>
      {guardianError && <p role="alert" className="text-warn-300">Studio Guardian · {guardianWords(i18n.language).error}</p>}
      {inventory && profileId && ids && <GuardianPanel key={attempt} initial={inventory} profileId={profileId} mods={ids} userZomboidDir={paths.user_zomboid_dir}/>}
      {!busy && !failed && warning && <p role="alert" className="rounded border border-line-hi p-3 text-warn-300">{t('javaReview.' + warning)}</p>}
      {receipt && <p role="status" className="text-good break-all">{t('javaReview.saved')} {receipt}</p>}
      {repairError && <p role="alert" className="text-warn-300">{t('javaReview.repairError')}</p>}
      {missing && <button className="self-start rounded border border-line-top px-3 py-2" onClick={() => setConfirming(true)}>{t('javaReview.repair')}</button>}
      <div className="flex flex-wrap items-center justify-between gap-2">
      <div role="status">{busy ? t('javaReview.busy') : failed ? t('javaReview.failed') : guardianOnly ? (!inventory && !guardianError && guardianWords(i18n.language).none) : rows.length ? t('javaReview.summary', { total: rows.length, pending }) : t('javaReview.empty')}</div>
      {!busy && !failed && pending > 0 && pending < rows.length && <button className="text-info underline" onClick={() => setAll(v => !v)}>{t(all ? 'javaReview.pendingOnly' : 'javaReview.showAll')}</button>}
      </div>
      {!busy && !failed && rows.length > 0 && <>
        <p className="text-ink-3">{t(server ? 'javaReview.host' : 'javaReview.client')}</p>
        <div className="min-h-24 max-h-[32vh] overflow-auto rounded border border-line-strong divide-y divide-line-strong" tabIndex={0}>
          {visible.map((r, i) => <div key={i} className="p-3 break-words">
            <div className="flex flex-wrap justify-between gap-1"><strong>{r.name}</strong><span className={r.state === 'approved' ? 'text-good' : 'text-warn'}>{t('javaReview.' + r.state)}</span></div>
            <div className="font-mono text-xs text-ink-3">{r.id} · {r.jar}</div>
            {r.affected.length > 0 && <details className="mt-1 text-xs"><summary className="cursor-pointer text-info">{t('javaReview.affected', { total: r.affected.length })}</summary>{r.affected.join(', ')}</details>}
          </div>)}
        </div>
        <p className="text-xs text-ink-3">{t('javaReview.safety')}</p>
      </>}
      <div className="flex flex-wrap gap-2">
        <button className="rounded border border-line-top px-3 py-2" onClick={() => finish(false)}>{t('javaReview.close')}</button>
        <button className="px-2 text-info" onClick={() => { finish(false); openWikiPage('java-permissions'); }}>{t('javaReview.guide')}</button>
        <button disabled={busy} className="px-2 disabled:opacity-40" onClick={() => { setFailed(false); setBusy(true); setAttempt(a => a + 1); }}>{t('javaReview.retry')}</button>
      </div>
      {!manual && <div className="flex flex-wrap justify-end gap-2 border-t border-line-strong pt-3">
        {canChoose && <button className="px-2 text-ink-3 underline" onClick={() => finish(true)}>{t('javaReview.continue')}</button>}
        {canChoose && <button className="rounded border border-line-top px-3 py-2" onClick={() => { options.useApproved?.(false); finish(true); }}>{t('javaReview.prompt')}</button>}
        {canChoose ? <button className="rounded bg-info-800 px-3 py-2 font-bold" onClick={() => { options.useApproved?.(true); finish(true); }}>{t('javaReview.once')}</button>
          : <button disabled={busy} className="rounded bg-info-800 px-3 py-2" onClick={() => finish(true)}>{t(!warning && !failed && !server && pending && options.useApproved ? 'javaReview.prompt' : 'javaReview.continue')}</button>}
      </div>}
      </>}
    </div>
  </dialog>;
}

let reviewing = false;
export function reviewJava(options: Options): Promise<boolean> {
  if (reviewing) return Promise.resolve(false);
  reviewing = true;
  return new Promise(resolve => {
    const host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    let done = false;
    const finish = (go: boolean) => {
      if (done) return;
      done = true;
      root.unmount();
      host.remove();
      reviewing = false;
      resolve(go);
    };
    root.render(<Review options={options} finish={finish}/>);
  });
}
