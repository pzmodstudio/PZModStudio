import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageCircleQuestion } from 'lucide-react';
import type { StudioPathsUI } from '../settings/SettingsModule';
import type { HealthFix } from '../../types';
import { Answer, DoctorMemory } from '../../services/doctorMemory';
import { Check } from '../../services/didItWork';
import { askedInList } from '../../utils/huntAfterNo';
import { doing } from '../../utils/doctorMemory';
import { day } from '../../utils/brain';
import { NextIdea, fixUndo, clock } from '../../utils/fixCheck';

const ANSWERS: Answer[] = ['yes', 'no', 'unsure'];

export const checkQuestion = (c: Check, nameOf: (id: string) => string, t: (k: string, o?: Record<string, unknown>) => string): string =>
  c.target.kind === 'fix'
    ? t('doctorMemory.followUp.ask', { doing: doing(c.target.extra?.action ?? '', nameOf(c.target.mod_id), t as never), when: day(c.at) })
    : t('diag.check.askStep');

export const CheckAsk: React.FC<{
  paths: StudioPathsUI;
  check: Check;
  nameOf: (id: string) => string;
  onUndo?: (fix: HealthFix) => void;
  onNextIdea?: (check: Check) => void;
  onLater?: () => void;
  noOtherFix?: boolean;
}> = ({ paths, check, nameOf, onUndo, onNextIdea, onLater, noOtherFix }) => {
  const { t } = useTranslation();
  const [said, setSaid] = useState<Answer | ''>('');
  const [undone, setUndone] = useState(false);
  const undo = fixUndo(check);
  const reply = async (a: Answer) => {
    if (await DoctorMemory.answer(paths, check.target, a)) setSaid(a);
  };
  const btn = 'pz-btn pz-pill-s px-2.5 py-1 rounded text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 cursor-pointer';
  return (
    <div data-object="did-it-work" data-said={said || undefined} className="pz-body flex flex-col gap-1.5 text-[12px] text-slate-200">
      <div className="flex items-start gap-2">
        <MessageCircleQuestion className="w-3.5 h-3.5 mt-0.5 shrink-0 text-sky-300" aria-hidden="true" />
        <span className="flex-1 min-w-0">{checkQuestion(check, nameOf, t)}</span>
      </div>
      {check.target.code === 'workshop_copy_stale' && check.target.extra?.action === 'recopy_workshop' &&
        <p className="pl-5 text-xs text-ink-3">{t('pilot.copy')}</p>}
      {check.checked_at > 0 && (check.recheck === 'fixed' || check.recheck === 'still') &&
        <p className="pl-5 text-xs font-bold">{day(check.checked_at)} · {t('diag.check.' + check.recheck, { time: clock(check.checked_at) })}</p>}
      {!said ? (
        <div className="flex flex-wrap items-center gap-1.5 pl-5">
          {ANSWERS.map((a) => (
            <button key={a} type="button" data-tone="neutral" onClick={() => void reply(a)} className={btn}>
              {t(`pilot.${a}`)}
            </button>
          ))}
          {onLater && (
            <button type="button" data-tone="neutral" onClick={onLater} className="pz-btn pz-btn-quiet text-[11px] text-sky-300 hover:text-sky-200 underline cursor-pointer">
              {t('doctorMemory.followUp.later')}
            </button>
          )}
        </div>
      ) : said === 'no' ? (
        <div className="flex flex-wrap items-center gap-1.5 pl-5">
          <span className="pz-quiet text-[11px] text-slate-400">{t('diag.check.noNext')}</span>
          {undo && onUndo && !undone && (
            <button type="button" data-tone="neutral" onClick={() => { onUndo(undo); setUndone(true); }} className={btn}>
              {t('diag.check.undo')}
            </button>
          )}
          {undone && <span className="pz-quiet text-[11px] text-emerald-300">{t('diag.check.undone')}</span>}
          {noOtherFix ? (
            <span className="pz-quiet text-[11px]">{t('diag.check.noOtherFix')}</span>
          ) : onNextIdea && (
            <button type="button" data-tone="go" onClick={() => onNextIdea(check)} className="pz-btn pz-go-s px-2.5 py-1 rounded text-[11px] font-bold bg-sky-700 hover:bg-sky-600 text-white cursor-pointer">
              {t('diag.check.nextIdea')}
            </button>
          )}
        </div>
      ) : (
        <div className="pz-quiet pl-5 text-[11px] text-emerald-300">{t(said === 'yes' ? 'doctorMemory.followUp.thanks' : 'diag.check.unsure')}</div>
      )}
    </div>
  );
};

export const DidItWork: React.FC<{
  paths: StudioPathsUI;
  checks: Check[];
  nameOf: (id: string) => string;
  onUndo?: (fix: HealthFix) => void;
  onNextIdea?: (check: Check) => void;
  nextIdeaOf?: (check: Check) => NextIdea;
  limit?: number;
  ruleIds?: boolean;
}> = ({ paths, checks, nameOf, onUndo, onNextIdea, nextIdeaOf, limit, ruleIds = false }) => {
  const { t } = useTranslation();
  const [shown] = useState(() => new Set<string>());
  const open = checks.filter((c) => askedInList(c) || shown.has(c.id)).sort((a, b) => b.at - a.at).slice(0, limit ?? 5);
  open.forEach((c) => shown.add(c.id));
  if (open.length === 0) return null;
  return (
    <section data-object="did-it-work-list" aria-label={t('diag.check.title')} className="pz-card pz-card-s flex flex-col gap-2.5 rounded-xl border border-sky-900/60 bg-slate-900/60 px-4 py-3">
      <h2 className="pz-section-title text-[11px] font-bold uppercase tracking-wide text-sky-300">{t('diag.check.title')}</h2>
      {open.map((c) => (
        <React.Fragment key={c.id}>
          <CheckAsk paths={paths} check={c} nameOf={nameOf} onUndo={onUndo} onNextIdea={c.target.kind === 'fix' ? onNextIdea : undefined} noOtherFix={c.target.kind === 'fix' && nextIdeaOf?.(c) === 'none_known'} />
          {ruleIds && <details><summary className="cursor-pointer text-xs text-ink-3">{t('pilot.details')}</summary><span className="pz-mono pl-5 -mt-1.5 font-mono text-[10px] text-ink-5">{c.target.code}{c.target.extra?.action ? ` · ${c.target.extra.action}` : ''}</span></details>}
        </React.Fragment>
      ))}
    </section>
  );
};
