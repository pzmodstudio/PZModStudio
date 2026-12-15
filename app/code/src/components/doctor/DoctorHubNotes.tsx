import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Stethoscope, X } from 'lucide-react';
import type { StudioPathsUI } from '../settings/SettingsModule';
import type { ModInfo } from '../../types';
import { AwayLine, DoctorMemory } from '../../services/doctorMemory';
import { awayIsReal, awayText } from '../../utils/doctorMemory';
import { isWaiting, useChecks } from '../../services/didItWork';
import { CheckAsk } from '../health/DidItWork';
import { goTo } from '../common/goTo';
import { cardText } from '../../i18n/backendText';

let awayOnce: Promise<AwayLine | null> | null = null;
const later = new Set<string>();

export const DoctorHubNotes: React.FC<{ paths: StudioPathsUI; mods: ModInfo[] }> = ({ paths, mods }) => {
  const { t } = useTranslation();
  const [away, setAway] = useState<AwayLine | null>(null);
  const [awayOpen, setAwayOpen] = useState(true);
  const checks = useChecks(paths);
  const [hidden, setHidden] = useState(0);
  const [asked] = useState(() => new Set<string>());
  const nameOf = (id: string) => mods.find((m) => m.mod_id === id)?.name ?? id;
  const title = (l: { code: string; params: Record<string, string>; title: string }) =>
    cardText({ code: l.code, params: l.params, title: l.title, explanation: '', recommended_action: '' }, 'title');

  useEffect(() => {
    let live = true;
    awayOnce ??= DoctorMemory.away(paths);
    void awayOnce.then((a) => live && setAway(awayIsReal(a) ? a : null));
    return () => {
      live = false;
    };
  }, [paths]);

  const ask = checks.find((c) => c.target.kind === 'fix' && (asked.has(c.id) || (isWaiting(c) && !later.has(c.id))));
  if (ask) asked.add(ask.id);

  if (!(away && awayOpen) && !ask) return null;
  return (
    <div data-object="doctor-hub-notes" className="flex flex-col gap-2">
      {away && awayOpen && (
        <div className="pz-card flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-[12px] text-slate-300">
          <Stethoscope className="w-3.5 h-3.5 mt-0.5 shrink-0 text-sky-300" aria-hidden="true" />
          <span className="flex-1 min-w-0">{awayText(away, nameOf, title, t)}</span>
          <button type="button" aria-label={t('doctorMemory.close')} onClick={() => setAwayOpen(false)} className="text-slate-500 hover:text-slate-200 cursor-pointer"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}
      {ask && (
        <div key={hidden} className="pz-card rounded-lg border border-sky-900/60 bg-slate-900/60 px-3 py-2">
          <CheckAsk paths={paths} check={ask} nameOf={nameOf} onNextIdea={() => void goTo({ screen: 'HEALTH' })} onLater={() => { later.add(ask.id); asked.delete(ask.id); setHidden((n) => n + 1); }} />
        </div>
      )}
    </div>
  );
};
