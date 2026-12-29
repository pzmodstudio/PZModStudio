import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { protectionWords } from '../builds/protection';
import { FolderSync, X } from 'lucide-react';
import { StudioHomeAdoptReport, StudioHomeService } from '../../services/studioHome';
import type { StudioPathsUI } from '../settings/SettingsModule';

export const StudioHomeAdopt: React.FC<{ paths: StudioPathsUI }> = ({ paths }) => {
  const { t, i18n } = useTranslation();
  const [report, setReport] = useState<StudioHomeAdoptReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const latest = useRef(paths);
  latest.current = paths;
  const { is_valid, user_zomboid_dir } = paths;

  const read = useCallback(() => {
    if (!is_valid || !user_zomboid_dir) return;
    void StudioHomeService.adopt(latest.current).then(
      (r) => setReport((prev) => ({ adopted: [...(prev?.adopted ?? []), ...r.adopted], ambiguous: r.ambiguous })),
      () => undefined,
    );
  }, [is_valid, user_zomboid_dir]);

  useEffect(read, [read]);

  const pick = async (zomboid: string, key: string) => {
    setBusy(true);
    setError('');
    try {
      const a = await StudioHomeService.adoptPick(paths, zomboid, key);
      setReport((prev) => ({ adopted: [...(prev?.adopted ?? []), a], ambiguous: (prev?.ambiguous ?? []).filter((x) => x.zomboid !== zomboid) }));
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  if (!report || (report.adopted.length === 0 && report.ambiguous.length === 0)) return null;
  const row = 'flex flex-wrap items-center gap-3 px-4 py-2 bg-emerald-950/50 border-b border-emerald-800/60 text-xs text-emerald-50';

  return (
    <>
      {report.adopted.map((a) => (
        <div key={a.zomboid + a.to} role="status" className={row}>
          <FolderSync className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
          <span className="flex-1 min-w-[260px]">{t('studioHome.adopted_body', { folder: a.to })}</span>
          <button
            type="button"
            onClick={() => setReport((r) => r && { ...r, adopted: r.adopted.filter((x) => x !== a) })}
            title={t('studioHome.later_hide')}
            aria-label={t('studioHome.later_hide')}
            className="p-1 rounded-md text-emerald-200 hover:bg-emerald-900/60 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
      {report.ambiguous.map((m) => (
        <div key={m.zomboid} role="status" className={row}>
          <FolderSync className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
          <div className="flex-1 min-w-[260px] space-y-1">
            <div>{protectionWords(i18n.language).confirm} <b>{m.zomboid}</b></div>
            {m.candidates.map((c) => (
              <div key={c.key} className="flex items-center gap-2">
                <span className="font-mono">{c.key}</span>
                <span className="text-emerald-100/70">{c.was || t('studioHome.ambiguous_unknown')}</span>
                <button data-tone="go" type="button" disabled={busy} onClick={() => void pick(m.zomboid, c.key)} className="pz-btn pz-btn-primary pz-go-s px-2 py-0.5 rounded-md font-bold bg-emerald-700 hover:bg-emerald-600 text-white cursor-pointer disabled:opacity-60">
                  {t('studioHome.ambiguous_pick')}
                </button>
              </div>
            ))}
            {error && <div className="text-red-300">{error}</div>}
          </div>
        </div>
      ))}
    </>
  );
};
