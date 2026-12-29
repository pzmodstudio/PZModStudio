import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ClipboardCheck, FolderSearch } from 'lucide-react';
import { TauriService } from '../../services/tauri';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { Button } from '../../theme/ui';

type Reports = Awaited<ReturnType<typeof TauriService.checkMaps>>;

export function MapValidator({ paths }: { paths: StudioPathsUI }) {
  const { t } = useTranslation();
  const [reports, setReports] = useState<Reports>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const run = async (picked: boolean) => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const rows = await TauriService.checkMaps(paths, picked);
      if (rows) setReports(rows.sort((a, b) => b.errors - a.errors || b.warnings - a.warnings || a.folder.localeCompare(b.folder)));
    } catch {
      setReports(null);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return <section className="pz-workhead pz-card pz-card-s shrink-0 space-y-2 rounded-lg border border-line p-3 text-xs" aria-busy={busy}>
    <div className="pz-actions flex flex-wrap items-center gap-2">
      <Button size="sm" disabled={busy} onClick={() => void run(false)}><ClipboardCheck className="h-4 w-4" aria-hidden="true" />{t('mapCheck.all')}</Button>
      <Button size="sm" disabled={busy} onClick={() => void run(true)}><FolderSearch className="h-4 w-4" aria-hidden="true" />{t('mapCheck.pick')}</Button>
      <span className="pz-quiet flex-[1_1_15rem]">{t('mapCheck.hint')}</span>
    </div>
    <div role="status">{busy ? t('mapCheck.busy') : failed ? t('mapCheck.failed') : reports && (reports.length ? t('mapCheck.total', { n: reports.length, e: reports.reduce((n,r)=>n+r.errors,0), w: reports.reduce((n,r)=>n+r.warnings,0) }) : t('mapCheck.none'))}</div>
    {!busy && !!reports?.length && <div className="max-h-64 grid grid-cols-[repeat(auto-fit,minmax(min(100%,25rem),1fr))] items-start overflow-auto gap-2">
      {reports.map((r,i) => <details className="pz-card-flat border border-line-soft px-2 py-1 [overflow-wrap:anywhere]" key={JSON.stringify([r.id,r.folder,r.errors,r.warnings])} open={i===0 && !!r.issues.length}>
        <summary className="cursor-pointer break-words py-1 font-semibold">{[r.id, r.folder].filter(Boolean).join(' / ')} · {t('mapCheck.row',{n:r.cells,e:r.errors,w:r.warnings})}</summary>
        {r.issues.map(([error,code,detail],j) => <div className="break-words py-1 pl-4" key={j}>
          <strong className={error ? 'text-bad' : 'text-warn'}>{t(error?'mapCheck.error':'mapCheck.warning')}</strong> · {t(`mapCheck.${code}`)} · <code>{detail}</code>
        </div>)}
        {r.errors+r.warnings>r.issues.length && <p>{t('mapCheck.limit')}</p>}
      </details>)}
    </div>}
  </section>;
}
