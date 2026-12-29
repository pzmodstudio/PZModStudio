import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '@tauri-apps/api/core';
import type { AppInstance, StudioPathsUI } from '../../types';
import { TauriService } from '../../services/tauri';

interface Props {
  paths: StudioPathsUI;
  instances: AppInstance[];
  source?: AppInstance;
  target?: AppInstance;
  onClose: () => void;
  onDone: (profile: AppInstance) => void;
}

export function ProfileCopy({ paths, instances, source, target, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const [id, setId] = useState(source?.id ?? (target ? 'shared' : ''));
  const [name, setName] = useState('');
  const [settings, setSettings] = useState(!target);
  const [selected, setSelected] = useState<string[]>([]);
  const [list, setList] = useState<{ id: string; items: string[] } | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const src = instances.find(p => p.id === id);
  const sameName = !!name.trim() && instances.some(p => p.name.trim().toLowerCase() === name.trim().toLowerCase());
  const title = target ? t('profiles.independence.copy') + ' → ' + target.name : t('profiles.independence.duplicate');
  useEffect(() => {
    let live = true;
    setError(false);
    setSelected([]);
    setList(null);
    if (id) void TauriService.profileSaves(paths, src?.own_saves ? id : 'shared')
      .then(items => { if (live) setList({ id, items }); })
      .catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [id, paths, src?.own_saves]);
  const copy = async () => {
    if (busy || !id || list?.id !== id) return;
    setBusy(true);
    setError(false);
    try {
      const made = await invoke<AppInstance>('copy_profile_data', {
        userZomboidDir: paths.user_zomboid_dir, sourceId: id, targetId: target?.id ?? null,
        name: target ? null : name.trim(), settings, worlds: selected, confirmed: true,
      });
      onDone(made);
    } catch {
      setError(true);
      setBusy(false);
    }
  };
  return <div className="pz-dialog-backdrop fixed inset-0 flex items-center justify-center p-4 z-50">
    <section role="dialog" aria-modal="true" aria-label={title} className="pz-dialog pz-dialog-s p-5 max-w-lg w-full max-h-full overflow-y-auto space-y-3 text-xs">
      <h3 className="pz-dialog-title text-sm font-bold break-words">{title}</h3>
      <fieldset disabled={busy} className="space-y-3 min-w-0">
        <label className="grid gap-1">{t('profiles.independence.source')}
          <select className="pz-input p-2 w-full bg-surface-deep" value={id} onChange={e => setId(e.target.value)}>
            {target ? <option value="shared">{t('profiles.independence.shared')}</option> : <option value="">{t('profiles.independence.choose')}</option>}
            {instances.filter(p => p.id !== target?.id && (!target || p.own_saves)).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        {!target && <>
          <label className="grid gap-1">{t('profiles.name')}<input className="pz-input p-2" value={name} onChange={e => setName(e.target.value)} /></label>
          {sameName && <p role="alert">{t('profiles.independence.rename')}</p>}
          <p>{t('profiles.independence.inherited')}</p>
        </>}
        {target && <>
          <label className="flex gap-2"><input type="checkbox" checked={settings} onChange={e => setSettings(e.target.checked)} />{t('profiles.independence.settings')}</label>
          <p>{settings ? t('profiles.independence.replace') : t('profiles.independence.keep')}</p>
        </>}
        {list?.id === id && <>
          <p>{t('profiles.independence.saves')}</p>
          <div className="max-h-44 overflow-auto space-y-1">
            {!list.items.length && <span>0</span>}
            {list.items.map(w => <label key={w} className="flex items-center gap-2 py-1 break-all">
              <input type="checkbox" checked={selected.includes(w)} onChange={e => setSelected(e.target.checked ? [...selected, w] : selected.filter(x => x !== w))} />{w}
            </label>)}
          </div>
        </>}
      </fieldset>
      {error && <p role="alert">{t('profiles.independence.error')}</p>}
      <div className="flex flex-wrap gap-2 justify-end">
        <button type="button" data-tone="neutral" className="pz-btn pz-btn-quiet px-3 py-2" disabled={busy} onClick={onClose}>{t('profiles.ownSaves.cancel')}</button>
        <button type="button" data-tone="go" className="pz-btn pz-btn-primary px-3 py-2" disabled={busy || !id || list?.id !== id || (target ? !settings && !selected.length : !name.trim() || sameName)} onClick={() => void copy()}>
          {busy ? t('profiles.independence.working') : target ? t('profiles.independence.apply') : t('profiles.independence.duplicate')}
        </button>
      </div>
    </section>
  </div>;
}
