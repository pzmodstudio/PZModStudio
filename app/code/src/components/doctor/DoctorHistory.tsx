import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Undo2 } from 'lucide-react';
import { Button } from '../../theme/ui';
import { doctorUndo, undoLast, type Scope } from './doctorActions';

export function DoctorHistory({ scope, refresh }: { scope: Scope; refresh: () => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const last = useSyncExternalStore(doctorUndo.watch, () => doctorUndo.last(scope));
  useEffect(() => doctorUndo.subscribe(() => setNotice('')), []);
  useEffect(() => {
    let live = true;
    void doctorUndo.load(scope).catch(() => { if (live) setNotice(t('execution.unavailable', { folder: 'DoctorPlans' })); });
    return () => { live = false; };
  }, [scope, t]);
  const restore = async () => {
    if (busy || !last) return;
    setBusy(true);
    setNotice('');
    try {
      const folder = await undoLast(t, scope, refresh);
      if (folder) setNotice(t('doctorAsk.undone', { what: last.label }) + ' · ' + t('execution.saved') + ' ' + folder);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  if (!last && !notice && !busy) return null;
  return <div className="flex flex-col items-start gap-1 break-all text-sm" role="status">
    {notice && <p>{notice}</p>}
    {last && <>
      <Button type="button" size="sm" tone="neutral" disabled={busy} onClick={() => void restore()}>
        <Undo2 className="w-3 h-3" aria-hidden /> {t('doctorAsk.undo', { what: last.label })}
      </Button>
      <details><summary className="cursor-pointer">{t('execution.saved')}</summary>{last.folder}</details>
    </>}
  </div>;
}
