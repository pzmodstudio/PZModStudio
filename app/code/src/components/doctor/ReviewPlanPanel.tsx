import { applyDoctor, doctorUndo, type Scope } from './doctorActions';
import { fixLabel } from '../health/healthFixes';
import { previewSteps } from './planExecution';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BrainOverview, HealthIssue, HealthReport, ModInfo } from '../../types';
import { issueText } from '../../i18n/backendText';
import { Button } from '../../theme/ui';
import { openWikiPage } from '../../wiki/wikiEvents';
import { planFor, type PlanGroup } from './doctorPlan';
import { evidenceOf } from './causalPlan';
import { causalWords } from './causalWords';

export interface Planning {
  execution?: Scope & {
    done: (steps: ReturnType<typeof previewSteps>) => Promise<void>;
  };
  inspect?: (issue: HealthIssue) => void;
  monitor?: () => void;
  checking?: boolean;
  recheck?: () => void;
}

export function DoctorPlan({ report, mods, memory, selected, inspect, monitor, checking, recheck, execution }: Planning & {
  report?: HealthReport | null; mods: ModInfo[]; memory: BrainOverview | null; selected?: ModInfo;
}) {
  const { t, i18n } = useTranslation();
  const words = causalWords(i18n.language);
  const evidence = (issue: HealthIssue) => {
    const source = evidenceOf(issue);
    return source === 'unknown' ? words.unknown : t(`health.certainty.${source}.word`);
  };
  const [open, setOpen] = useState(false);
  const plan = useMemo(() => open && !checking ? planFor(report, mods, memory, selected?.mod_id) : null, [open, checking, report, mods, memory, selected]);
  const first = plan?.[0];
  const [approvedPlan, selectPlan] = useState<typeof plan>(null);
  const automatic = !!plan && approvedPlan === plan;
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState('');
  useEffect(() => doctorUndo.subscribe(undo => {
    if (undo) setReceipt('');
  }), []);
  const [error, setError] = useState('');
  const steps = useMemo(() => previewSteps(plan ?? [], mods, automatic), [plan, mods, automatic]);
  const live = useRef<typeof steps | null>(null);
  useEffect(() => {
    live.current = steps;
    return () => { live.current = null; };
  }, [steps]);
  const apply = async () => {
    if (busy || !execution || !steps.fixes.length) return;
    setBusy(true);
    setError('');
    try {
      const { fixes, current, expected } = steps;
      const labels = fixes.map(fixLabel);
      const folder = await applyDoctor(t, execution, labels.join(' · '), labels, 'apply_doctor_plan_cmd',
        { fixes, current, expected }, () => execution.done(steps), () => live.current === steps);
      if (!folder) return;
      setReceipt(folder);
      selectPlan(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const names = (id: string) => mods.find(m => m.mod_id === id)?.name ?? id;
  const explanation = ({ reasoning }: PlanGroup) => reasoning && <>
    {reasoning.chain.length > 1 && <p>{reasoning.chain.map(names).join(' → ')}</p>}
    {reasoning.related && <p>{words.other} · {evidence(reasoning.related)} · {issueText(reasoning.related)}</p>}
    <p>{words[reasoning.test]}</p>
  </>;
  const verify = first?.reviewOnly || first?.reason === 'cycle' || first?.previous;
  const check = recheck && <Button type="button" size="sm" disabled={checking || busy} onClick={recheck}>{t(checking ? 'health.checking.button' : 'health.checkAgain')}</Button>;
  return <div className="flex flex-col gap-2 items-start">
    <Button type="button" size="sm" tone="neutral" disabled={busy} aria-expanded={open} onClick={() => { selectPlan(null); setOpen(!open); }}>
      {t('doctorPlan.title')} · {selected?.name ?? t('doctorPlan.profile')}
    </Button>
    {open && <section className="w-full rounded border border-line-soft p-3 text-sm space-y-2" aria-live="polite">
      {receipt && <p className="break-all" role="status">{t('execution.saved')} {receipt}</p>}
      {error && <p className="break-all" role="alert">{error}</p>}
      {!plan ? <>{t('doctorPlan.wait')} {check}</> : !first ? <>{t('doctorPlan.empty')} {check}</> : <>
        <strong>{t('doctorPlan.first')} · {first.mod ? names(first.mod) : first.issues[0].code} ({first.issues.length})</strong>
        <p>{t('doctorPlan.' + first.reason)}</p>
        <ul className="max-h-36 overflow-auto space-y-1">{first.issues.map((issue, i) => <li key={i}>
          <strong>{evidence(issue)}</strong> · {issueText(issue)} {inspect && <Button type="button" size="sm" kind="quiet" onClick={() => inspect(issue)}>{t('doctorGraph.review')} ↗</Button>}
        </li>)}</ul>
        {first.reasoning && <div className="rounded border border-line-soft p-2 space-y-1 break-words">
          <strong>{words.title}</strong>
          {explanation(first)}
        </div>}
        {first.affected.length > 0 && <details>
          <summary className="cursor-pointer">{t('doctorPlan.affected')} ({first.affected.length})</summary>
          <p className="max-h-28 overflow-auto">{first.affected.map(names).join(' · ')}</p>
        </details>}
        {first.previous && <p>{t('doctorPlan.previous')}</p>}
        {execution && <div className="rounded border border-line-soft p-2 space-y-2">
          <label className="flex gap-2 items-center">
            <input type="checkbox" checked={automatic} disabled={busy || !steps.fixes.length} onChange={e => selectPlan(e.target.checked ? plan : null)} />
            {t('execution.auto')}
          </label>
          {steps.fixes.length ? <>
            <p>{t('execution.scope')}</p>
            <ol className="list-decimal pl-5 max-h-40 overflow-auto">{steps.fixes.map((f, i) => <li key={i}>{fixLabel(f)}</li>)}</ol>
            <Button type="button" size="sm" disabled={busy} onClick={() => void apply()}>
              {t(busy ? 'execution.busy' : 'execution.confirm')} ({steps.fixes.length})
            </Button>
          </> : <p>{t('execution.manual')}</p>}
        </div>}
        {(!execution || !steps.fixes.length) && <p>{t(verify ? 'doctorPlan.compare' : 'doctorPlan.change')}
          {verify && monitor && <Button type="button" kind="quiet" size="sm" onClick={monitor}>Monitor Center ↗</Button>}
          {!verify && <Button type="button" kind="quiet" size="sm" onClick={() => openWikiPage('backups')}>Wiki ↗</Button>}
        </p>}
        <p>{t('doctorPlan.reassess')} {check}</p>
        {plan.length > 1 && <details>
          <summary className="cursor-pointer">{t('doctorPlan.later')} ({plan.length - 1})</summary>
          <ol className="list-decimal pl-5 max-h-40 overflow-auto">{plan.slice(1).map((g, i) =>
            <li key={i}>{g.mod && names(g.mod) + ' · '}{evidence(g.issues[0])} · {issueText(g.issues[0])} ({g.issues.length})
              {g.reasoning && <details><summary className="cursor-pointer">{words.title}</summary>
                {explanation(g)}
              </details>}
            </li>)}</ol>
        </details>}
      </>}
    </section>}
  </div>;
}
