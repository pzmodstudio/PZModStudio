import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '@tauri-apps/api/core';
import { ChevronDown, RefreshCw, Shield } from 'lucide-react';
import { Button } from '../../theme/ui';
import { guardianWords } from './GuardianWords';
import { GuardianShare } from './GuardianShare';
import { GuardianTrial } from './GuardianTrial';

export type GuardianRow = {
  id: string; name: string; file: string; chain: string[];
  kind: 'jar' | 'native' | 'loader' | 'missing';
  state: 'initial' | 'new' | 'changed' | 'same' | 'removed' | 'unreadable';
  hash: string | null; previous: string | null;
};

export type GuardianReview = {
  trialExcluded?: string[] | null;
  profile_id: string; fingerprint: string; baseline: number | null; complete: boolean; rows: GuardianRow[];
};

type Props = {
  trial?: boolean;
  userZomboidDir: string; profileId: string; mods: string[]; revision?: string;
  onReviewJava?: () => void; onResult?: (review: GuardianReview) => void; initial?: GuardianReview;
};

const priority = { unreadable: 0, new: 1, changed: 1, removed: 2, initial: 3, same: 4 };
const forgetWords: Record<string, string[]> = {
  en: ['Forget reference','Remove this profile’s reference and stop comparing at normal launch? Mods and permissions stay unchanged.','Reference removed.','Could not remove the reference.'],
  es: ['Olvidar referencia','¿Borrar la referencia de este perfil y dejar de comparar al iniciar normalmente? Los mods y permisos se conservan.','Referencia eliminada.','No se pudo quitar la referencia.'],
  pt: ['Esquecer referência','Remover a referência deste perfil e parar de comparar na inicialização normal? Os mods e as permissões serão mantidos.','Referência removida.','Não foi possível remover a referência.'],
  fr: ['Oublier la référence','Supprimer la référence de ce profil et arrêter la comparaison au lancement normal ? Les mods et autorisations restent inchangés.','Référence supprimée.','Impossible de supprimer la référence.'],
  de: ['Referenz entfernen','Referenz dieses Profils löschen und den Vergleich beim normalen Start beenden? Mods und Berechtigungen bleiben erhalten.','Referenz entfernt.','Referenz konnte nicht entfernt werden.'],
  ru: ['Удалить эталон','Удалить эталон профиля и отключить сравнение при обычном запуске? Моды и разрешения сохранятся.','Эталон удалён.','Не удалось удалить эталон.'],
  zh: ['移除基准','移除此配置的基准并在正常启动时停止比较？模组和权限保持不变。','基准已移除。','无法移除基准。'],
};
export function guardianSummary(result: GuardianReview) {
  const rows = [...result.rows].sort((a, b) => priority[a.state] - priority[b.state]);
  const count = rows.filter(row => ['new', 'changed', 'removed'].includes(row.state)).length;
  const complete = result.complete && !rows.some(row => row.state === 'unreadable');
  const canSave = complete && !!result.fingerprint && (result.baseline == null || count > 0);
  return { rows, count, complete, canSave };
}

export function GuardianPanel(props: Props) {
  const { userZomboidDir, profileId, mods, revision } = props;
  if (!userZomboidDir || !profileId) return null;
  return <Inventory key={JSON.stringify([userZomboidDir, profileId, mods, revision])} {...props} />;
}

function Inventory({ userZomboidDir, profileId, mods, initial, onReviewJava, onResult, trial }: Props) {
  const { i18n } = useTranslation();
  const w = guardianWords(i18n.language);
  const forget = forgetWords[i18n.language.split('-')[0]] ?? forgetWords.en;
  const [removing, setRemoving] = useState(false);
  const [seed] = useState(() => initial?.profile_id === profileId ? initial : undefined);
  const [data, setData] = useState(seed);
  const [open, setOpen] = useState(!!seed);
  const [saving, setSaving] = useState<string | null>(null);
  const [busy, setBusy] = useState<'review' | 'remember' | null>(seed ? null : 'review');
  const [message, setMessage] = useState<'error' | 'failed' | 'stale' | 'saved' | 'locked' | 'removedRef' | 'removeFailed' | null>(null);
  const detail = useId();
  const [scope] = useState(() => ({ userZomboidDir, profileId, mods: [...mods] }));
  const alive = useRef(false);
  const lock = useRef(false);
  const notify = useRef(onResult);
  useEffect(() => { notify.current = onResult; }, [onResult]);
  const run = useCallback(async (expected: string | null = null, remove = false) => {
    if (lock.current) return;
    lock.current = true;
    const action = expected === null ? 'review' : 'remember';
    setBusy(action);
    setSaving(null);
    setMessage(null);
    try {
      const next = await invoke<GuardianReview>('guardian_review_cmd', { ...scope, action: remove ? 'forget' : action, expected });
      if (!alive.current) return;
      if (next.profile_id !== scope.profileId) throw Error('profile');
      setData(next);
      if (action === 'remember') setMessage(remove ? 'removedRef' : 'saved');
      notify.current?.(next);
    } catch (error) {
      if (!alive.current) return;
      setData(undefined);
      setMessage(String(error) === 'busy' ? 'locked' : String(error) === 'changed' ? 'stale' : action === 'review' ? 'error' : remove ? 'removeFailed' : 'failed');
    } finally {
      lock.current = false;
      if (alive.current) setBusy(null);
    }
  }, [scope]);
  useEffect(() => {
    alive.current = true;
    const timer = seed ? undefined : window.setTimeout(() => void run(), 140);
    return () => { alive.current = false; window.clearTimeout(timer); };
  }, [run, seed]);
  const summary = data && guardianSummary(data);
  const stamp = data?.baseline != null ? new Date(data.baseline * 1000) : null;
  const toggle = () => { setOpen(!open); setSaving(null); };
  return <section data-object="guardian" aria-label="Studio Guardian" className="min-w-0 rounded-lg border border-line-top bg-surface-base/50 p-3 text-xs text-ink-2">
    <div className="flex flex-wrap items-center gap-2">
      <Button tone="neutral" size="sm" aria-controls={detail} aria-expanded={open} onClick={toggle} className="inline-flex items-center gap-2 font-semibold">
        <Shield size={15} aria-hidden="true" /> Studio Guardian <ChevronDown size={13} aria-hidden="true" className={open ? 'rotate-180' : ''} />
      </Button>
      <div role="status" className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-1 basis-56">
        {busy ? (busy === 'review' ? w.busy : w.saving) : summary && <>
          {summary.count > 0 && <strong className="text-warn-300">{w.differences} · {summary.count}</strong>}
          {summary.complete && !summary.count && <span>{stamp ? w.none : w.first}</span>}
          <span className="text-ink-3">{w.total} · {summary.rows.length}</span>
          {stamp && <span className="text-ink-3">{w.baseline} <time dateTime={stamp.toISOString()}>{stamp.toLocaleString(i18n.language,{dateStyle:'short',timeStyle:'short'})}</time></span>}
          {message === 'saved' && <span>{w.saved}</span>}
        </>}
      </div>
      <Button tone="neutral" size="sm" className="inline-flex items-center gap-1.5" disabled={!!busy} onClick={() => void run()}>
        <RefreshCw size={13} aria-hidden="true" className={busy === 'review' ? 'motion-safe:animate-spin' : ''}/>{w.recheck}
      </Button>
    </div>
    {message === 'removedRef' ? <p role="status">{forget[2]}</p> : message && message !== 'saved' && <p role="alert" className="mt-2 text-warn-300">{message === 'removeFailed' ? forget[3] : w[message]}</p>}
    {summary && !summary.complete && <p role="status" className="mt-2 text-warn-300">{w.partial}</p>}
    <div hidden={!open} id={detail}>
      <p className="mt-2 leading-relaxed">{w.help} {w.scope}</p>
      {data && summary && <>
        {!!summary.rows.length && <ul aria-label={w.total} tabIndex={0} className="mt-2 max-h-[29vh] overflow-auto divide-y divide-line-soft rounded border border-line-soft">
          {summary.rows.map((row, index) => <li key={JSON.stringify([row.id,row.file,index,row.hash,row.previous])} className="px-3 py-2 break-all">
            <details>
              <summary className="cursor-pointer">
                <strong className={priority[row.state] < 2 ? 'text-warn-300' : 'text-ink-2'}>{w[row.state]}</strong>
                {' · '}<bdi>{row.name || row.id}</bdi>{row.file && <> · <bdi className="font-mono">{row.file}</bdi></>}
              </summary>
              <div className="mt-1 space-y-1 text-ink-3">
                <div>{w[row.kind]} · <bdi>{row.id}</bdi></div>
                {row.chain.length > 1 && <div>{w.chain} · <bdi>{row.chain.join(' → ')}</bdi></div>}
                {row.previous && <div>{w.before} · SHA-256 <code>{row.previous}</code></div>}
                {row.hash && <div>{w.now} · SHA-256 <code>{row.hash}</code></div>}
              </div>
            </details>
          </li>)}
        </ul>}
        {saving && <p role="status" className="mt-3">{removing ? forget[1] : w.prompt}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          {saving ? <>
            <Button tone="neutral" size="sm" onClick={() => setSaving(null)}>{w.cancel}</Button>
            <Button kind="primary" tone="go" size="sm" disabled={!!busy || saving !== data.fingerprint || (!removing && !summary.canSave)} onClick={() => void run(saving, removing)}>{removing ? forget[0] : w.confirm}</Button>
          </> : <>
            {summary.canSave && <Button tone="neutral" size="sm" disabled={!!busy} onClick={() => {setRemoving(false); setSaving(data.fingerprint);}}>{w.reference}</Button>}
            {stamp && !seed && <Button tone="neutral" size="sm" disabled={!!busy} onClick={() => {setRemoving(true); setSaving(data.fingerprint);}}>{forget[0]}</Button>}
            {onReviewJava && <Button tone="go" size="sm" disabled={!!busy} onClick={onReviewJava}>{w.java}</Button>}
          </>}
        </div>
        {open && !initial && !saving && !busy && <GuardianShare key={data.fingerprint} review={data} />}
        {trial && !initial && !saving && !busy && summary.complete && !!data.trialExcluded?.length &&
          <GuardianTrial key={data.fingerprint} review={data} scope={scope} />}
      </>}
    </div>
  </section>;
}
