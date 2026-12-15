import React from 'react';
import { useTranslation } from 'react-i18next';
import { Stethoscope } from 'lucide-react';
import { AppWin } from '../../utils/windows';
import { winMeta, winMinimise, winNavigate } from '../../services/windows';
import { useViewerHost } from '../windows/viewerHost';
import { BeforeInstallDiagnosis } from './BeforeInstallDiagnosis';
import { InstalledDiagnosis } from './InstalledDiagnosis';
import { parseTarget, targetKey } from './modDiagnosis';

/** One mod's diagnosis in a window: an installed mod's, or a Workshop item's before installing it. */
export const DiagnosisViewer: React.FC<{ win: AppWin }> = ({ win }) => {
  const { t } = useTranslation();
  const h = useViewerHost();
  const target = parseTarget(win.target);
  const leave = () => winMinimise(win.id);
  const go = (modId: string, name: string) => winNavigate(win.id, { kind: 'diagnosis', target: targetKey({ kind: 'mod', id: modId }), title: name });

  let body: React.ReactNode;
  if (!target) body = null;
  else if (target.kind === 'mod') {
    const mod = h.mods.find((m) => m.mod_id === target.id);
    body = mod ? <InstalledDiagnosis key={mod.mod_id} mod={mod} leave={leave} /> : <p className="pz-quiet text-xs text-slate-400">{t('modDiagnosis.gone', { id: target.id })}</p>;
  } else {
    // A Workshop item: its mods when it is installed, else what can be said before installing.
    const ids = h.catalog.filter((c) => c.source.kind === 'workshop' && c.source.workshop_id === target.id).map((c) => c.id);
    const mods = ids.map((id) => h.mods.find((m) => m.mod_id === id)).filter((m): m is NonNullable<typeof m> => !!m);
    body = mods.length === 0 ? (
      <BeforeInstallDiagnosis workshopId={target.id} onTitle={(title) => winMeta(win.id, { title })} />
    ) : (
      <>
        {mods.length > 1 && (
          <div className="pz-quiet flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400 pb-2">
            {t('modDiagnosis.itemMods', { count: mods.length })}
            {mods.map((m) => (
              <button key={m.mod_id} type="button" onClick={() => go(m.mod_id, m.name)} className="px-1.5 py-0.5 rounded border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer">
                {m.name}
              </button>
            ))}
          </div>
        )}
        <InstalledDiagnosis key={mods[0].mod_id} mod={mods[0]} leave={leave} />
      </>
    );
  }

  return (
    <div className="px-4 py-3">
      <div className="flex items-center gap-2 pb-1">
        <Stethoscope className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
        <h2 className="pz-section-title text-sm font-bold text-slate-100 truncate">{win.title}</h2>
      </div>
      {body}
    </div>
  );
};
