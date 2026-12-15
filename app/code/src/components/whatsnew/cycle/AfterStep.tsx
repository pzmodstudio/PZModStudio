import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../theme/ui';
import type { StudioPathsUI } from '../../settings/SettingsModule';
import { BuildsApi, errText } from '../../builds/buildsApi';
import { GameBuildsView, openGameBuilds, problemText } from '../../builds/gameBuilds';
import { Cycle, CycleApi, CycleStep, CycleView } from './cycleApi';
import { adviceFor, notReadyFor } from './cycle';
import { CleanupPanel } from './CleanupPanel';
import { DoctorProgress, useDoctorJob } from './DoctorProgress';
import { MoreDetails } from '../../common/MoreDetails';

const list = (ids: string[], nameOf: (id: string) => string) => ids.map(nameOf).join(', ');

/** What one step after an update shows: the advice, the Doctor, the summary, the clean-up. */
export const AfterStep: React.FC<{ cycle: Cycle; step: CycleStep; view: CycleView; builds: GameBuildsView | null; paths: StudioPathsUI; nameOf: (id: string) => string; onChanged: () => void }> = ({ cycle, step, view, builds, paths, nameOf, onChanged }) => {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const version = cycle.version ?? view.facts.installed_version ?? '?';
  const d = view.doctor;
  const a = view.after;
  const done = step.state === 'done';
  const job = useDoctorJob();
  const ran = useRef(!!job);
  useEffect(() => {
    if (job) ran.current = true;
    else if (ran.current) {
      ran.current = false;
      onChanged();
    }
  }, [job, onChanged]);

  const runDoctor = async () => {
    setBusy(true);
    setNote(null);
    try {
      await CycleApi.doctor(paths);
      onChanged();
    } catch (e) {
      const text = errText(e);
      setNote(text === 'cancelled' ? t('whatsNew.cycle.doctor.stopped') : problemText(text, t));
    } finally {
      setBusy(false);
    }
  };

  const advice = adviceFor(view, cycle);
  return (
    <div className="pz-body flex flex-col gap-2 text-[11px] text-slate-300">
      <p className="text-slate-400">{t(`whatsNew.cycle.why.${step.id}`)}</p>
      {step.reason && <p className="text-amber-300">{t(`whatsNew.cycle.reason.${step.reason}`)}</p>}
      {step.id === 'update' && (
        <>
          <p className="text-slate-200">{t(`whatsNew.cycle.advice.${advice}`, { version, count: notReadyFor(view.readiness, cycle.version) ?? 0 })}</p>
          <div className="flex flex-wrap gap-2">
            {advice === 'freeze_now' && <Button size="sm" kind="primary" onClick={() => openGameBuilds('freeze')}>{t('whatsNew.cycle.action.freeze')}</Button>}
            {builds?.steam_exe && !done && <Button size="sm" kind={advice === 'freeze_now' ? 'pill' : 'primary'} onClick={() => void BuildsApi.openSteam()}>{t('whatsNew.cycle.action.openSteam')}</Button>}
          </div>
        </>
      )}
      {step.id === 'doctor' && (
        <>
          {d && d.to === (version.match(/^\d+\.\d+/)?.[0] ?? '') && (
            <div className="flex flex-col gap-1">
              {d.code ? (
                <p>{t('whatsNew.cycle.doctor.code', { from: d.code.from, to: d.code.to, changed: d.code.counts.files_changed, added: d.code.counts.files_added, removed: d.code.counts.files_removed, fRemoved: d.code.counts.functions_removed, fChanged: d.code.counts.functions_changed })}</p>
              ) : (
                <p className="text-slate-400">{t('whatsNew.cycle.doctor.noFrom')}</p>
              )}
              {d.code && d.code.counts.functions_removed > 0 && (
                <MoreDetails label={t('whatsNew.cycle.doctor.removedFns')}>{d.code.files_changed.flatMap((f) => f.removed).slice(0, 30).join(', ')}</MoreDetails>
              )}
              {d.mod_copies.length > 0 && (
                <div>
                  <p className="text-amber-300">{t('whatsNew.cycle.doctor.copies', { count: new Set(d.mod_copies.map((c) => c.mod_id)).size })} {list([...new Set(d.mod_copies.map((c) => c.mod_id))], nameOf)}</p>
                  <MoreDetails>
                    {d.mod_copies.slice(0, 12).map((c) => t('whatsNew.cycle.doctor.copy', { mod: nameOf(c.mod_id), file: c.file, change: t(`whatsNew.cycle.doctor.change.${c.change}`) })).join('\n')}
                  </MoreDetails>
                </div>
              )}
              {d.api_error ? (
                <div>
                  <p className="text-red-300">{t('whatsNew.cycle.doctor.apiError')}</p>
                  <MoreDetails>{d.api_error}</MoreDetails>
                </div>
              ) : Object.keys(d.api).length > 0 ? (
                <p className="text-amber-300">{t('whatsNew.cycle.doctor.api', { count: Object.keys(d.api).length })} {list(Object.keys(d.api), nameOf)}</p>
              ) : (
                <p className="text-emerald-300">{t('whatsNew.cycle.doctor.apiNone')}</p>
              )}
              {d.rules_stopped.length > 0 && <p>{t('whatsNew.cycle.doctor.rules', { count: d.rules_stopped.length })}</p>}
              <p className="text-slate-400">{t('whatsNew.cycle.doctor.learned', { to: d.to, count: d.sessions_new })}</p>
            </div>
          )}
          {job ? (
            <DoctorProgress job={job} />
          ) : (
            <div><Button size="sm" kind={done ? 'pill' : 'primary'} onClick={() => void runDoctor()} disabled={busy || step.state === 'waiting'}>{busy ? t('whatsNew.cycle.doctor.running') : t('whatsNew.cycle.action.doctor')}</Button></div>
          )}
        </>
      )}
      {step.id === 'summary' && a && a.sessions_after > 0 && (
        <div className="flex flex-col gap-0.5">
          <p>{t('whatsNew.cycle.after.sessions', { after: a.sessions_after, before: a.sessions_before, to: a.to, from: a.from })}</p>
          {a.broke.length > 0 && <p className="text-red-300">{t('whatsNew.cycle.after.broke', { list: list(a.broke, nameOf) })}</p>}
          {a.fixed.length > 0 && <p className="text-emerald-300">{t('whatsNew.cycle.after.fixed', { list: list(a.fixed, nameOf) })}</p>}
          {a.still.length > 0 && <p className="text-amber-300">{t('whatsNew.cycle.after.still', { list: list(a.still, nameOf) })}</p>}
          <p className="text-slate-400">{t('whatsNew.cycle.after.quiet', { count: a.quiet })} {a.not_played > 0 ? t('whatsNew.cycle.after.notPlayed', { count: a.not_played, to: a.to }) : ''}</p>
        </div>
      )}
      {step.id === 'clean' && <CleanupPanel paths={paths} cycleKey={cycle.key} done={done} gameRunning={view.game_running} onChanged={onChanged} />}
      {note && <p className="text-slate-200">{note}</p>}
    </div>
  );
};
