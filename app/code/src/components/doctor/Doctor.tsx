import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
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
import { DoctorFollowThrough, followLabels } from './DoctorFollowThrough';
import { openStep, readSuggestion, receipts, saveSuggestion, scopedChecks, ticket } from '../../services/doctorFollowThrough';
import { DoctorHandlers } from './useDoctorCtx';

type Symptom = 'crash' | 'mod' | 'slow' | 'other';

const SYMPTOMS: Symptom[] = ['crash', 'mod', 'slow', 'other'];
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
  onSwitchOffMod: (modName: string) => Promise<boolean>;
  onGoMonitor: () => void;
  onGoPerformance: (target?: 'memory' | 'performance') => void;
  onGoAudit: () => void;
  onRecheck: () => void;
  mods?: ModInfo[];
  handlers?: DoctorHandlers;
}> = ({ paths, issues, cards, nameOf, onClose: onCloseWindow, embedded = false, onGoIssue, onSwitchOffMod, onGoMonitor, onGoPerformance, onGoAudit, onRecheck, mods = [], handlers }) => {
  const { t, i18n } = useTranslation();
  const scope = handlers?.scope;
  const profile = scope?.id;
  const text = followLabels(i18n.language);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  // Simple has one name for the page it sits on (Diagnostics): the guide goes by its question.
  const title = useUiMode()[0] === 'simple' ? t('simple.doctorTitle') : t('doctor.title');
  const shows = useContext(NextStepShows);
  const [resume] = useState(() => readSuggestion(scope));
  const [symptom, setSymptom] = useState<Symptom | null>(resume ? 'crash' : null);
  const [tried, setTried] = useState<string[]>(resume ?? []);
  const [waiting, setWaiting] = useState(false);
  const [open, setOpen] = useState<Check | null>(null);
  const [asked, setAsked] = useState(!!resume);
  useEffect(() => {
    let live = true;
    void DidItWork.list(paths).then((list) => {
      const c = openStep(scopedChecks(list, profile, receipts(scope)));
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
  }, [paths, profile, scope]);
  const answer = async (a: 'yes' | 'no' | 'unsure') => {
    if (!open || saving) return;
    setSaving(true);
    const ok = await DoctorMemory.answer(paths, open.target, a);
    setSaving(false);
    setFailed(!ok);
    if (!ok) return;
    if (a === 'yes') onCloseWindow?.();
  };
  const startOver = useCallback(() => {
    saveSuggestion(scope, null);
    setOpen(null);
    setFailed(false);
    setSymptom(null);
    setTried([]);
    setWaiting(false);
    setAsked(false);
  }, [scope]);
  /** After a step that leads elsewhere: the window closes; on the page, nothing (the step stays). */
  const onClose = () => onCloseWindow?.();
  const [memory, setMemory] = useState<GameMemory | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setMemory(null);
    void TauriService.gameMemory(paths).then(data => { if (live) setMemory(data); });
    return () => { live = false; };
  }, [paths]);

  const step: DoctorStep = useMemo(
    () => doctorStep({ issues, cards, outOfMemory: memory?.out_of_memory.length ?? 0, windowsLow: memory?.windows_low_memory.length ?? 0, tried }),
    [issues, cards, memory, tried]
  );

  const checks = useChecks(paths, profile);
  const openNow = open ? checks.find((c) => c.id === open.id) : undefined;
  const answeredInList = !!openNow?.answer;
  useEffect(() => {
    if (open?.target.extra?.receipt && receipts(scope).some(r => r.undone && ticket(r) === open.target.extra?.receipt)) {
      setOpen(null);
      startOver();
    }
  }, [checks, open, scope, startOver]);
  const askedThere = embedded && !!openNow && askedInList(openNow);
  useEffect(() => {
    if (!answeredInList || !openNow) return;
    setFailed(false);
    setOpen(null);
    const after = afterStepAnswer(openNow.answer);
    if (after === 'startOver') startOver();
    else if (after === 'nextStep') {
      if (openNow.answer === 'no') onRecheck();
      setWaiting(false);
    }
  }, [answeredInList, openNow, onRecheck, startOver]);
  const outOfIdeas = embedded && symptom === 'crash' && !waiting && step.kind === 'unknown' && tried.length > 0;
  useEffect(() => shows.onOutOfIdeas(outOfIdeas), [outOfIdeas, shows]);
  const visit = (go: () => void) => {
    if (symptom === 'crash' && !waiting && step.kind !== 'unknown') saveSuggestion(scope, tried);
    go();
    onClose();
  };
  const showNext = () => void goTo({ target: () => document.querySelector<HTMLElement>('[data-object="next-step"]'), quiet: true });

  /** Did what this step says, now play and come back. */
  const done = async (s: DoctorStep, receipt?: string) => {
    if (saving) return;
    const nowTried = [...tried, s.id];
    const target = {
      kind: 'step' as const, code: s.id, key: JSON.stringify([profile, receipt, Date.now()]),
      title: s.kind === 'health' ? issueText(s.issue) : s.kind === 'blamed' ? s.mod : t('doctor.goPerformance'),
      mod_id: s.kind === 'blamed' ? s.mod : s.kind === 'health' ? s.issue.mod_id ?? '' : '',
      extra: { ...(profile ? { profile } : {}), ...(receipt ? { receipt } : {}), symptom: symptom ?? 'crash', tried: nowTried.join(','), fix_at: String(Math.floor(Date.now() / 1000)) }
    };
    setSaving(true);
    const list = await DidItWork.add(paths, target, true);
    setSaving(false);
    const saved = scopedChecks(list, profile, receipts(scope)).find(c => c.target.kind === 'step' && c.target.key === target.key);
    setFailed(!saved);
    if (!saved) return;
    saveSuggestion(scope, null);
    setOpen(saved);
    setTried(nowTried);
    setWaiting(true);
    setNote(null);
  };

  const follow = <>
    {symptom === 'crash' && asked && (waiting || step.kind !== 'unknown') && <p role="status" className="text-xs font-bold">{waiting ? text.awaiting : text.suggested}{waiting && open?.target.title ? ' · ' + open.target.title : ''}</p>}
    {failed && <p role="alert">{text.error}</p>}
    {scope && <DoctorFollowThrough scope={scope} paths={paths} checks={checks} />}
  </>;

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
      disabled={saving}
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
        {!embedded && <p className="pz-body text-sm text-slate-200">{t('doctor.ask')}</p>}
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
        <div className="flex flex-wrap gap-2">{button(t('health.tabs.performance'), () => visit(() => onGoPerformance('performance')), true)}</div>
      </>
    );
  } else if (symptom === 'mod') {
    body = (
      <>
        <p className="pz-body text-sm text-slate-200">{t('doctor.mod')}</p>
        {mods.length > 0 && <WhichModStep paths={paths} mods={mods} handlers={handlers} />}
        <div className="flex flex-wrap gap-2">
          {button(t('doctor.goAudit'), () => { onGoAudit(); onClose(); }, true)}
          {button(t('doctor.goMonitor'), () => visit(onGoMonitor))}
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
          {button(t('doctor.itWorks'), () => void answer('yes'), true)}
          {button(t('doctor.stillBroken'), () => void answer('no'))}
          {button(t('pilot.unsure'), () => void answer('unsure'))}
        </div>
      </>
    );
  } else if (step.kind === 'health' && pointsToNextStep(step, embedded, shows.act)) {
    body = (
      <>
        <p className="pz-body text-sm text-ink-2">{t('doctor.healthInNext', { count: step.count })}</p>
        <div className="flex flex-wrap gap-2">
          {button(t('doctor.showNext'), () => visit(showNext), true)}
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
          {button(t('doctor.goFix'), () => visit(() => onGoIssue(step.issue)), true)}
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
          {canOff && button(t('doctor.switchOffTry', { mod: step.mod }), async () => { const previous = receipts(scope)[0];
            if (await onSwitchOffMod(step.mod)) {
              const current = receipts(scope)[0];
              await done(step, current && current !== previous ? ticket(current) : undefined);
            } }, true)}
          {button(t('doctor.goMonitor'), () => visit(onGoMonitor), !canOff)}
          {button(t('doctor.skip'), () => setTried((p) => [...p, step.id]))}
        </div>
      </>
    );
  } else if (step.kind === 'memory') {
    body = (
      <>
        <p className="pz-body text-sm text-slate-200">{t('doctor.memory', { oom: step.outOfMemory, low: step.windowsLow })}</p>
        <div className="flex flex-wrap gap-2">
          {button(t('health.tabs.memory'), () => visit(() => onGoPerformance('memory')), true)}
          {button(t('doctor.alreadyDone'), () => done(step))}
          {button(t('doctor.skip'), () => setTried((p) => [...p, step.id]))}
        </div>
      </>
    );
  } else if (outOfIdeas && shows.hunt) {
    body = (
      <>
        <p className="pz-body text-sm text-ink-2">{t('doctor.huntInNext')}</p>
        <div className="flex flex-wrap gap-2">
          {button(t('doctor.showNext'), () => visit(showNext), true)}
          {button(t('doctor.copy'), () => void copyWhatIKnow())}
        </div>
      </>
    );
  } else {
    body = (
      <>
        <p className="pz-body text-sm text-slate-200">{t('doctor.unknown')}</p>
        <div className="flex flex-wrap gap-2">
          {button(t('doctor.hunt'), () => visit(onGoMonitor), true)}
          {button(t('doctor.copy'), () => void copyWhatIKnow())}
        </div>
      </>
    );
  }

  if (embedded) {
    return (
      <div data-object="doctor" className="flex flex-col gap-3">
        {follow}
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
        {follow}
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
