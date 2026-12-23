import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '@tauri-apps/api/core';
import { Button } from '../../../theme/ui';
import type { StudioPathsUI } from '../../settings/SettingsModule';
import { BuildsApi, errText } from '../../builds/buildsApi';
import { problemText } from '../../builds/gameBuilds';
import { formatBytes } from '../../../utils/bytes';
import { CleanupItem, CycleApi } from './cycleApi';
import { ask } from '../../common/ask';

const WHAT: [string, string][] = [
  ['kept', 'whatsNew.cycle.clean.keptWhat'],
  ['frozen', 'whatsNew.cycle.clean.frozenWhat'],
];

/** What the update left that may go, each with the space it frees; each asks before it goes. */
export const CleanupPanel: React.FC<{ paths: StudioPathsUI; cycleKey: string; done: boolean; gameRunning: boolean; onChanged: () => void }> = ({ paths, cycleKey, done, gameRunning, onChanged }) => {
  const { t } = useTranslation();
  const [items, setItems] = useState<CleanupItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const look = async () => {
    setBusy(true);
    setNote(null);
    try {
      setItems(await CycleApi.cleanup(paths));
    } catch (e) {
      setNote(problemText(errText(e), t));
    } finally {
      setBusy(false);
    }
  };

  const label = (i: CleanupItem) =>
    i.kind === 'frozen' ? t('whatsNew.cycle.clean.frozen', { label: i.label }) : i.kind === 'data_folder' ? t('whatsNew.cycle.clean.data', { saves: i.saves }) : t('whatsNew.cycle.clean.kept', { label: i.label });
  const bytes = (i: CleanupItem) => (i.shared ? t('whatsNew.cycle.clean.upTo', { size: formatBytes(i.bytes) }) : formatBytes(i.bytes));

  const remove = async (i: CleanupItem) => {
    const key = i.kind === 'frozen' ? 'frozenConfirm' : i.kind === 'data_folder' ? 'dataConfirm' : 'keptConfirm';
    if (!(await ask({ body: t(`whatsNew.cycle.clean.${key}`, { label: i.label, size: bytes(i), saves: i.saves }), danger: true }))) return;
    try {
      if (i.kind === 'frozen') await BuildsApi.remove(paths, i.id);
      else if (i.kind === 'data_folder') await CycleApi.removeDataFolder(paths);
      else await invoke('delete_kept_version_cmd', { paths, path: i.id });
      setItems((list) => (list ?? []).filter((x) => x.id !== i.id));
      setNote(t('whatsNew.cycle.clean.gone'));
      onChanged();
    } catch (e) {
      setNote(problemText(errText(e), t));
    }
  };

  const finish = async () => {
    await CycleApi.mark(paths, cycleKey, 'clean').catch((e) => setNote(errText(e)));
    onChanged();
  };

  return (
    <div className="flex flex-col gap-1.5">
      {items === null ? (
        <div><Button size="sm" kind={done ? 'pill' : 'primary'} onClick={() => void look()} disabled={busy}>{busy ? t('whatsNew.cycle.clean.reading') : t('whatsNew.cycle.action.clean')}</Button></div>
      ) : items.length === 0 ? (
        <p className="text-emerald-300">{t('whatsNew.cycle.clean.none')}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {WHAT.filter(([kind]) => items.some((i) => i.kind === kind)).map(([kind, key]) => (
            <li key={kind} className="text-slate-400">{t(key)}</li>
          ))}
          {items.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-2">
              <span className="text-slate-200">{label(i)}</span>
              <span className="text-slate-400">{bytes(i)}</span>
              <Button size="sm" kind="quiet" onClick={() => void remove(i)} disabled={gameRunning && i.kind !== 'kept'}>{t('whatsNew.cycle.clean.remove')}</Button>
            </li>
          ))}
        </ul>
      )}
      {items !== null && !done && <div><Button size="sm" onClick={() => void finish()}>{t('whatsNew.cycle.clean.done')}</Button></div>}
      {note && <p className="text-slate-200">{note}</p>}
    </div>
  );
};
