import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { Answer, DoctorMemory, FeedbackTarget, targetId } from '../../services/doctorMemory';

const ANSWERS: Answer[] = ['yes', 'no', 'unsure'];

export const WasItRight: React.FC<{ paths: StudioPathsUI; target: FeedbackTarget; className?: string }> = ({ paths, target, className = '' }) => {
  const { t } = useTranslation();
  const id = targetId(target);
  const [answer, setAnswer] = useState<Answer | ''>('');
  const [before, setBefore] = useState<Answer | '' | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    const read = () => void DoctorMemory.feedback(paths).then((m) => live && setAnswer(m.get(id)?.answer ?? ''));
    read();
    const off = DoctorMemory.subscribe(read);
    return () => {
      live = false;
      off();
    };
  }, [paths, id]);

  const choose = async (next: Answer | '') => {
    if (busy) return;
    setBusy(true);
    const prev = answer;
    if (await DoctorMemory.answer(paths, target, next)) {
      setBefore(next === '' ? null : prev);
      setAnswer(next);
    }
    setBusy(false);
  };

  const undo = () => {
    const prev = before ?? '';
    setBefore(null);
    void choose(prev).then(() => setBefore(null));
  };

  return (
    <div data-object="was-it-right" className={`pz-quiet flex flex-wrap items-center gap-1.5 text-[10.5px] text-slate-500 ${className}`} onClick={(e) => e.stopPropagation()}>
      {answer ? (
        <>
          <span>{t(`doctorMemory.judge.said.${answer}`)}</span>
          <button type="button" disabled={busy} onClick={undo} className="underline hover:text-slate-300 cursor-pointer">
            {t('doctorMemory.judge.undo')}
          </button>
        </>
      ) : (
        <>
          <span>{t('doctorMemory.judge.ask')}</span>
          {ANSWERS.map((a) => (
            <button key={a} type="button" disabled={busy} onClick={() => void choose(a)} className="px-1.5 py-px rounded border border-slate-700/70 hover:bg-slate-800/60 hover:text-slate-200 cursor-pointer">
              {t(`doctorMemory.judge.${a}`)}
            </button>
          ))}
        </>
      )}
    </div>
  );
};
