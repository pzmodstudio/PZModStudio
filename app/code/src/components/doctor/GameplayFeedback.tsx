import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { impact, type Evidence } from './gameplayMemory';
import { Answer, DoctorMemory, FeedbackTarget, targetId } from '../../services/doctorMemory';

const ANSWERS: Answer[] = ['yes', 'no', 'unsure'];

export function GameplayFeedback({ paths, base, data }: { paths: StudioPathsUI; base: FeedbackTarget | null; data: Evidence | null }) {
  const { t, i18n } = useTranslation();
  if (!base) return null;
  const info = data && impact(data, base);
  const target = info?.current ?? base;
  const x = target.extra;
  return <div>
    {info?.previous && <p className="mt-2 text-xs font-semibold">{t('doctorMemory.learning.changed', { mod: base.mod_id, before: info.previous, after: x?.version })}</p>}
    <Observation key={targetId(target)} paths={paths} target={target} />
    {!data && <p className="text-xs text-ink-3">{t('doctorMemory.learning.unlinked')}</p>}
    {info && info.history.length > 0 && <details className="mt-1 text-xs text-ink-3">
      <summary className="cursor-pointer">{t('doctorMemory.learning.' + (info.rank > 0 ? 'higher' : info.rank < 0 ? 'lower' : 'same'))} · {t('doctorMemory.learning.counts', { yes: info.yes, no: info.no })}</summary>
      <p>{t('doctorMemory.learning.scope')}</p>
      <ul className="max-h-40 overflow-auto">{info.history.map(f => <li key={targetId(f.target)}>
        {new Date(f.at * 1000).toLocaleString(i18n.language)} · {f.target.extra?.build} · {f.target.mod_id} {f.target.extra?.version} {f.target.mod_id !== 'Viewpoint' && f.target.extra?.viewpoint && ('· Viewpoint ' + f.target.extra.viewpoint)} · {t('doctorMemory.judge.' + f.answer)}
      </li>)}</ul>
    </details>}
  </div>;
}

function Observation({ paths, target }: { paths: StudioPathsUI; target: FeedbackTarget }) {
  const { t, i18n } = useTranslation();
  const id = targetId(target);
  const [answer, setAnswer] = useState<Answer | ''>('');
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    const read = () => void DoctorMemory.feedback(paths).then((m) => {
      if (!live) return;
      const saved = m.get(id);
      setAnswer(saved?.answer ?? '');
      setAt(saved?.at ?? 0);
    });
    read();
    const off = DoctorMemory.subscribe(read);
    return () => { live = false; off(); };
  }, [paths, id]);

  const choose = async (next: Answer | '') => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      setFailed(!await DoctorMemory.answer(paths, target, next));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const question = t('doctorMemory.judge.questions.' + target.code);
  return (
    <div data-object="gameplay-feedback" role="group" aria-label={question} aria-busy={busy} className="mt-2 flex flex-wrap items-center gap-2 text-xs pz-body" onClick={(e) => e.stopPropagation()}>
      <span>{question}</span>
      <div className="flex flex-wrap items-center gap-1">
        {ANSWERS.map((a) => (
          <button key={a} type="button" disabled={busy} aria-pressed={answer === a} onClick={() => void choose(a)}
            className={answer === a ? 'pz-button pz-btn-primary' : 'pz-button pz-btn-quiet'}>
            {t('doctorMemory.judge.' + a)}
          </button>
        ))}
      </div>
      <span role="status" className="text-xs">
        {failed ? t('doctorMemory.judge.failed') : answer && t('doctorMemory.judge.saved', { date: new Date(at * 1000).toLocaleString(i18n.language) })}
      </span>
      {answer && <button type="button" disabled={busy} className="pz-btn-quiet underline" onClick={() => void choose('')}>{t('doctorMemory.judge.undo')}</button>}
    </div>
  );
}
