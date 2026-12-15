import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../theme/ui';
import type { StudioPathsUI } from '../../settings/SettingsModule';
import { BuildsApi, errText } from '../../builds/buildsApi';
import { GameBuildsView, LAUNCHED_EVENT, openGameBuilds, problemText } from '../../builds/gameBuilds';
import { CycleApi, CycleStep, CycleView } from './cycleApi';
import { KeepBatch } from './KeepBatch';
import { CopyExplainer } from '../../copies/CopyExplainer';
import type { CopyKind } from '../../../utils/copies';

/** The steps that make a copy, and which. */
const STEP_COPY: Record<string, CopyKind> = { freeze: 'frozen', keep: 'versions', data: 'prerelease' };

const when = (secs: number, lang: string) => new Date(secs * 1000).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' });

/** What one step of "getting ready for the pre-release" shows, and its one button. */
export const PrepareStep: React.FC<{ step: CycleStep; view: CycleView; builds: GameBuildsView | null; paths: StudioPathsUI; nameOf: (id: string) => string; onChanged: () => void }> = ({ step, view, builds, paths, nameOf, onChanged }) => {
  const { t, i18n } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const r = view.readiness;

  const check = async () => {
    setBusy(true);
    setNote(null);
    try {
      await CycleApi.readiness(paths);
      onChanged();
    } catch (e) {
      setNote(problemText(errText(e), t));
    } finally {
      setBusy(false);
    }
  };

  const play = async () => {
    const choice = builds?.choices.find((c) => c.data === 'prerelease' && !c.problem);
    if (!choice) return setNote(t('whatsNew.cycle.play.none'));
    setBusy(true);
    try {
      await BuildsApi.launch(paths, choice.key, 'NORMAL');
      window.dispatchEvent(new Event(LAUNCHED_EVENT));
      setNote(t('whatsNew.cycle.play.started'));
      onChanged();
    } catch (e) {
      setNote(problemText(errText(e), t));
    } finally {
      setBusy(false);
    }
  };

  const reason = step.reason ? <p className="text-amber-300">{t(`whatsNew.cycle.reason.${step.reason}`)}</p> : null;
  const done = step.state === 'done';
  return (
    <div className="pz-body flex flex-col gap-2 text-[11px] text-slate-300">
      <p className="text-slate-400">{t(`whatsNew.cycle.why.${step.id}`)}</p>
      {reason}
      {step.id === 'freeze' && step.state !== 'blocked' && (
        <div><Button size="sm" kind={done ? 'pill' : 'primary'} onClick={() => openGameBuilds('freeze')}>{t('whatsNew.cycle.action.freeze')}</Button></div>
      )}
      {step.id === 'ready' && (
        <>
          {r && (
            <div className="flex flex-col gap-0.5">
              <p className="text-slate-200">
                {r.before != null ? t('whatsNew.cycle.ready.delta', { before: r.before, now: r.now, total: r.total, target: r.target, when: when(r.before_at ?? r.checked_at, i18n.language) }) : t('whatsNew.cycle.ready.first', { now: r.now, total: r.total, target: r.target })}
              </p>
              {r.newly.length > 0 && <p className="text-emerald-300">{t('whatsNew.cycle.ready.newly', { list: r.newly.map(nameOf).join(', ') })}</p>}
              {r.lost.length > 0 && <p className="text-amber-300">{t('whatsNew.cycle.ready.lost', { list: r.lost.map(nameOf).join(', ') })}</p>}
              <p className="text-slate-500">{t('whatsNew.cycle.ready.checked', { when: when(r.checked_at, i18n.language) })}</p>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" kind={done ? 'pill' : 'primary'} onClick={() => void check()} disabled={busy}>{busy ? t('whatsNew.cycle.reading') : r ? t('whatsNew.cycle.action.readyAgain') : t('whatsNew.cycle.action.ready')}</Button>
            {r && <Button size="sm" kind="quiet" onClick={() => openGameBuilds('ready')}>{t('whatsNew.cycle.action.readyDetails')}</Button>}
          </div>
        </>
      )}
      {step.id === 'keep' && <KeepBatch paths={paths} onDone={onChanged} />}
      {step.id === 'switch' && (
        <div><Button size="sm" kind={done ? 'pill' : 'primary'} onClick={() => openGameBuilds('switch')}>{t('whatsNew.cycle.action.switch')}</Button></div>
      )}
      {step.id === 'data' && (
        <div><Button size="sm" kind={done ? 'pill' : 'primary'} onClick={() => openGameBuilds('data')}>{t('whatsNew.cycle.action.data')}</Button></div>
      )}
      {step.id === 'play' && (
        <div className="flex flex-wrap gap-2">
          {!view.facts.data_ready && <Button size="sm" onClick={() => openGameBuilds('data')}>{t('whatsNew.cycle.action.data')}</Button>}
          <Button size="sm" kind={done ? 'pill' : 'primary'} onClick={() => void play()} disabled={busy || view.game_running || !view.facts.data_ready}>{t('whatsNew.cycle.action.play')}</Button>
        </div>
      )}
      {STEP_COPY[step.id] && <CopyExplainer paths={paths} kind={STEP_COPY[step.id]} />}
      {note && <p className="text-slate-200">{note}</p>}
    </div>
  );
};
