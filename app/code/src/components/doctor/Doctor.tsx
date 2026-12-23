import React, { useContext, useEffect, useMemo, useState } from 'react';
import { Stethoscope, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { GameMemory, HealthIssue, ModInfo, TranslatedErrorCard } from '../../types';
import { StudioPathsUI } from '../settings/SettingsModule';
import { TauriService } from '../../services/tauri';
import { DoctorStep, afterStepAnswer, doctorStep, pointsToNextStep } from '../../utils/doctor';
import { NextStepShows } from '../health/nextStepShown';
import { askedInList } from '../../utils/huntAfterNo';
import { goTo } from '../common/goTo';
import { switchOffOffered } from '../../utils/healthFix';
import { issueText } from '../../i18n/backendText';
import { useUiMode } from '../../hooks/useUiMode';
import { MoreDetails } from '../common/MoreDetails';
import { Check, DidItWork, useChecks } from '../../services/didItWork';
import { DoctorMemory } from '../../services/doctorMemory';
import { WhenStep, WhichModStep } from './DoctorFollowUp';
import { DoctorHandlers } from './useDoctorCtx';

type Symptom = 'crash' | 'mod' | 'slow' | 'other';

const SYMPTOMS: Symptom[] = ['crash', 'mod', 'slow', 'other'];
const openStep = (list: Check[]): Check | undefined => list.filter((c) => c.target.kind === 'step' && !c.answer).sort((a, b) => b.at - a.at)[0];

/**
 * A guided way through a problem, for a player who does not know where to look: what is wrong
 * (buttons, not free text), then one step at a time from what the Studio knows (utils/doctor),
 * each with what to do and a way to do it; after a step, play and come back, and it looks again.
 * When nothing explains it, it says so and hands over what it knows.
 */
export const Doctor: React.FC<{
  paths: StudioPathsUI;
  issues: HealthIssue[];
  cards: TranslatedErrorCard[];
  nameOf: (id: string) => string;
  /** The window closes; on Diagnóstico's front page (embedded) there is nothing to close. */
  onClose?: () => void;
  /** Shown inside a page (Diagnóstico's front page) rather than as a window over the app. */
  embedded?: boolean;
  onGoIssue: (issue: HealthIssue) => void;
  onSwitchOffMod: (modName: string) => void;
  onGoMonitor: () => void;
  onGoPerformance: () => void;
  onGoAudit: () => void;
  onRecheck: () => void;
  mods?: ModInfo[];
  handlers?: DoctorHandlers;
}> = ({ paths, issues, cards, nameOf, onClose: onCloseWindow, embedded = false, onGoIssue, onSwitchOffMod, onGoMonitor, onGoPerformance, onGoAudit, onRecheck, mods = [], handlers }) => {
  const { t } = useTranslation();
  // Simple has one name for the page it sits on (Diagnostics): the guide goes by its question.
  const title = useUiMode()[0] === 'simple' ? t('simple.doctorTitle') : t('doctor.title');
  const shows = useContext(NextStepShows);
  const [symptom, setSymptom] = useState<Symptom | null>(null);
  const [tried, setTried] = useState<string[]>([]);
  const [waiting, setWaiting] = useState(false);
  const [open, setOpen] = useState<Check | null>(null);
  const [asked, setAsked] = useState(false);
  useEffect(() => {
    let live = true;
    void DidItWork.list(paths).then((list) => {
      const c = openStep(list);
      if (!live || !c) return;
      const s = c.target.extra?.symptom as Symptom | undefined;
      setOpen(c);
      setSymptom(s && SYMPTOMS.includes(s) ? s : 'crash');
      setTried((c.target.extra?.tried ?? '').split(',').filter(Boolean));
      setAsked(true);
      setWaiting(true);
    });
    return () => {
      live = false;
    };
  }, [paths]);
  const answer = (a: 'yes' | 'no') => {
    if (open) void DoctorMemory.answer(paths, open.target, a);
    setOpen(null);
  };
  const startOver = () => {
    setSymptom(null);
    setTried([]);
    setWaiting(false);
    setAsked(false);
  };
  /** After a step that leads elsewhere: the window closes; on the page, nothing (the step stays). */
  const onClose = () => onCloseWindow?.();
  const [memory, setMemory] = useState<GameMemory | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    void TauriService.gameMemory(paths).then(setMemory);
  }, [paths]);

  const step: DoctorStep = useMemo(
    () => doctorStep({ issues, cards, outOfMemory: memory?.out_of_memory.length ?? 0, windowsLow: memory?.windows_low_memory.length ?? 0, tried }),
    [issues, cards, memory, tried]
  );

  const checks = useChecks(paths);
  const openNow = open ? checks.find((c) => c.id === open.id) : undefined;
  const answeredInList = embedded && !!openNow?.answer;
  const askedThere = embedded && !!openNow && askedInList(openNow);
  useEffect(() => {
    if (!answeredInList || !openNow) return;
    setOpen(null);
    const after = afterStepAnswer(openNow.answer);
    if (after === 'startOver') startOver();
    else if (after === 'nextStep') {
      if (openNow.answer === 'no') onRecheck();
      setWaiting(false);
    }
  }, [answeredInList, openNow, onRecheck]);
  const outOfIdeas = embedded && symptom === 'crash' && !waiting && step.kind === 'unknown' && tried.length > 0;
  useEffect(() => shows.onOutOfIdeas(outOfIdeas), [outOfIdeas, shows]);
  const showNext = () => void goTo({ target: () => document.querySelector<HTMLElement>('[data-object="next-step"]'), quiet: true });

  /** Did what this step says, now play and come back. */
  const done = (s: DoctorStep) => {
    const nowTried = [...tried, s.id];
    const target = { kind: 'step' as const, code: s.id, mod_id: s.kind === 'blamed' ? s.mod : '', extra: { symptom: symptom ?? 'crash', tried: nowTried.join(','), fix_at: String(Math.floor(Date.now() / 1000)) } };
    void DidItWork.add(paths, target, true).then((list) => setOpen(openStep(list) ?? null));
    setTried(nowTried);
    setWaiting(true);
    setNote(null);
  };

  const copyWhatIKnow = async () => {
    const lines = [
      t('doctor.report.head'),
      ...issues.filter((i) => i.state === 'act').slice(0, 10).map((i) => `- ${issueText(i)}`),
      ...cards.filter((c) => c.severity === 'EXCEPTION').slice(0, 10).map((c) => `- ${c.mod_name ?? '?'}: ${c.raw_error}`),
      memory ? t('doctor.report.memory', { oom: memory.out_of_memory.length, low: memory.windows_low_memory.length }) : '',
    ].filter(Boolean);
    await navigator.clipboard.writeText(lines.join('\n'));
    setNote(t('doctor.copied'));
  };

  const button = (label: string, onClick: () => void, primary = false) => (
    <button data-tone="neutral"
      type="button"
      onClick={onClick}
      className={`pz-btn px-3 py-1.5 text-xs font-bold cursor-pointer ${primary ? 'bg-sky-700 hover:bg-sky-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700'}`}
    >
      {label}
    </button>
  );

  let body: React.ReactNode;
  if (!symptom) {
    body = (
      <>
        <p className="pz-body text-sm text-slate-200">{t('doctor.ask')}</p>
        <div className="grid sm:grid-cols-2 gap-2">
          {(['crash', 'mod', 'slow', 'other'] as Symptom[]).map((s) => (
            <button data-tone="neutral" key={s} type="button" onClick={() => setSymptom(s)} className="pz-btn text-left border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-2 cursor-pointer">
              <div className="text-xs font-bold text-slate-100">{t(`doctor.symptom.${s}.title`)}</div>
              <div className="pz-quiet text-[11px] text-slate-400">{t(`doctor.symptom.${s}.text`)}</div>
            </button>
          ))}
        </div>
      </>
    );
  } else if ((symptom === 'slow' || symptom === 'crash') && !asked && !waiting) {
    body = <WhenStep paths={paths} mods={mods} handlers={handlers} onNext={() => setAsked(true)} />;
  } else if (symptom === 'slow') {
    body = (
      <>
        <p className="pz-body text-sm text-slate-200">{t('doctor.slow')}</p>
        <div className="flex flex-wrap gap-2">{button(t('doctor.goPerformance'), () => { onGoPerformance(); onClose(); }, true)}</div>
      </>
    );
  } else if (symptom === 'mod') {
    body = (
      <>
        <p className="pz-body text-sm text-slate-200">{t('doctor.mod')}</p>
        {mods.length > 0 && <WhichModStep paths={paths} mods={mods} handlers={handlers} />}
        <div className="flex flex-wrap gap-2">
          {button(t('doctor.goAudit'), () => { onGoAudit(); onClose(); }, true)}
          {button(t('doctor.goMonitor'), () => { onGoMonitor(); onClose(); })}
        </div>
      </>
    );
  } else if (symptom === 'other') {
    body = (
      <>
        <p className="pz-body text-sm text-slate-200">{t('doctor.other')}</p>
        <div className="flex flex-wrap gap-2">{button(t('doctor.copy'), () => void copyWhatIKnow(), true)}</div>
      </>
    );
  } else if (waiting && askedThere) {
    body = (
      <>
        <p className="pz-body text-sm text-ink-2">{t('doctor.answerInList')}</p>
        <div className="flex flex-wrap gap-2">
          {button(t('doctor.showAsk'), () => void goTo({ target: () => document.querySelector<HTMLElement>('[data-object="did-it-work-list"]'), quiet: true }), true)}
        </div>
      </>
    );
  } else if (waiting) {
    body = (
      <>
        <p className="pz-body text-sm text-slate-200">{t('doctor.playAndComeBack')}</p>
        <div className="flex flex-wrap gap-2">
          {button(t('doctor.itWorks'), () => { answer('yes'); startOver(); onCloseWindow?.(); }, true)}
          {button(t('doctor.stillBroken'), () => { answer('no'); onRecheck(); setWaiting(false); })}
        </div>
      </>
    );
  } else if (step.kind === 'health' && pointsToNextStep(step, embedded, shows.act)) {
    body = (
      <>
        <p className="pz-body text-sm text-ink-2">{t('doctor.healthInNext', { count: step.count })}</p>
        <div className="flex flex-wrap gap-2">
          {button(t('doctor.showNext'), showNext, true)}
          {button(t('doctor.alreadyDone'), () => done(step))}
        </div>
      </>
    );
  } else if (step.kind === 'health') {
    body = (
      <>
        <p className="pz-body text-sm text-slate-200">{t('doctor.health', { count: step.count })}</p>
        <div className="pz-body rounded border border-red-800/60 bg-red-950/20 px-3 py-2 text-[11.5px] text-slate-200">
          {step.issue.mod_id && <b>{nameOf(step.issue.mod_id)}: </b>}
          {issueText(step.issue)}
        </div>
        <div className="flex flex-wrap gap-2">
          {button(t('doctor.goFix'), () => { onGoIssue(step.issue); done(step); onClose(); }, true)}
          {button(t('doctor.alreadyDone'), () => done(step))}
        </div>
      </>
    );
  } else if (step.kind === 'blamed') {
    const canOff = switchOffOffered(step.card, mods.find((m) => m.name === step.mod || m.mod_id === step.mod), mods);
    body = (
      <>
        <p className="pz-body text-sm text-slate-200">{t(canOff ? 'doctor.blamedTry' : 'doctor.blamedKept', { mod: step.mod })}</p>
        <MoreDetails label={t('monitor.cards.logSnippet')}>{step.card.raw_error}</MoreDetails>
        <div className="flex flex-wrap gap-2">
          {canOff && button(t('doctor.switchOffTry', { mod: step.mod }), () => { onSwitchOffMod(step.mod); done(step); }, true)}
          {button(t('doctor.goMonitor'), () => { onGoMonitor(); onClose(); }, !canOff)}
          {button(t('doctor.skip'), () => setTried((p) => [...p, step.id]))}
        </div>
      </>
    );
  } else if (step.kind === 'memory') {
    body = (
      <>
        <p className="pz-body text-sm text-slate-200">{t('doctor.memory', { oom: step.outOfMemory, low: step.windowsLow })}</p>
        <div className="flex flex-wrap gap-2">
          {button(t('doctor.goPerformance'), () => { onGoPerformance(); done(step); onClose(); }, true)}
          {button(t('doctor.skip'), () => setTried((p) => [...p, step.id]))}
        </div>
      </>
    );
  } else if (outOfIdeas && shows.hunt) {
    body = (
      <>
        <p className="pz-body text-sm text-ink-2">{t('doctor.huntInNext')}</p>
        <div className="flex flex-wrap gap-2">
          {button(t('doctor.showNext'), showNext, true)}
          {button(t('doctor.copy'), () => void copyWhatIKnow())}
        </div>
      </>
    );
  } else {
    body = (
      <>
        <p className="pz-body text-sm text-slate-200">{t('doctor.unknown')}</p>
        <div className="flex flex-wrap gap-2">
          {button(t('doctor.hunt'), () => { onGoMonitor(); onClose(); }, true)}
          {button(t('doctor.copy'), () => void copyWhatIKnow())}
        </div>
      </>
    );
  }

  if (embedded) {
    return (
      <div data-object="doctor" className="pz-card rounded-xl border border-sky-900/60 bg-slate-900/60 p-5 flex flex-col gap-3">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
          <Stethoscope className="w-4 h-4 text-sky-300" aria-hidden="true" /> {title}
        </div>
        {body}
        {note && <div className="text-[11px] text-emerald-300">{note}</div>}
        {symptom && (
          <button type="button" onClick={startOver} className="self-start text-[11px] text-slate-500 hover:text-slate-300 cursor-pointer">
            {t('doctor.startOver')}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm flex items-center justify-center p-6" onClick={onCloseWindow}>
      <div role="dialog" aria-modal="true" className="pz-card w-full max-w-xl rounded-2xl border border-slate-700 bg-slate-950 p-5 flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <Stethoscope className="w-4 h-4 text-sky-300" aria-hidden="true" /> {title}
          </div>
          <button type="button" onClick={onCloseWindow} aria-label={t('doctor.close')} className="text-slate-500 hover:text-slate-200 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        {body}
        {note && <div className="text-[11px] text-emerald-300">{note}</div>}
        {symptom && (
          <button type="button" onClick={startOver} className="self-start text-[11px] text-slate-500 hover:text-slate-300 cursor-pointer">
            {t('doctor.startOver')}
          </button>
        )}
      </div>
    </div>
  );
};
