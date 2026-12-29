import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { HealthIssue, HealthReport, ModInfo } from '../../types';
import { issueText } from '../../i18n/backendText';
import { Button } from '../../theme/ui';
import { openWikiPage } from '../../wiki/wikiEvents';
import { wikiPage } from '../../wiki/wikiPages';
import { goalBook, goalCheck, restoreGoal, type Progress } from './goalProgress';

interface Props {
  simple?: boolean;
  storage: string;
  mods: ModInfo[];
  report: HealthReport | null;
  checked: number | null;
  busy: boolean;
  recheck: () => void;
  inspect: (issue: HealthIssue) => void;
  open?: (page: string) => void;
}

export function GuidedGoals({ simple, storage, mods, report, checked, busy, recheck, inspect, open }: Props) {
  const { i18n, t } = useTranslation();
  const { title, labels, goals } = goalBook(i18n.language);
  const [choose, confirmed, check, review, done, reset, waiting, visit, stable, changed, lost] = labels;
  const key = 'doctor.goals.1.' + storage;
  const [failed, fail] = useState(false);
  const [p, update] = useState<Progress | null>(() => {
    try { return restoreGoal(localStorage.getItem(key)); } catch { return null; }
  });
  const save = (next: Progress | null) => {
    update(next);
    try {
      if (next) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
      fail(false);
    } catch { fail(true); }
  };
  const goal = p && goals[p.goal];
  const state = p && goalCheck(p, mods, report, checked, busy);
  const destination = p && goal && state && (state.step === 2 ? ['saves', 'profiles', 'monitor', 'monitor', 'saves', 'whats-new', 'monitor'][p.goal] : goal.link);
  const page = destination && wikiPage(destination, i18n.language);
  const helpOnly = simple && (destination === 'servers' || destination === 'monitor');
  return <details data-object="doctor-goals" className="rounded border border-line-soft p-2 text-sm">
    <summary className="cursor-pointer font-bold">{title}{goal && state && <> · {goal.name} ({Math.min(3, state.step + 1)}/3)</>}</summary>
    <div className="flex flex-wrap items-center gap-2 py-2">
      <select aria-label={choose} className="pz-input max-w-full" value={p?.goal ?? ''} onChange={e => save(e.target.value === '' ? null : { goal: Number(e.target.value), step: 0, signature: '', after: Date.now() })}>
        <option value="">{choose}</option>
        {goals.map((g, i) => <option key={i} value={i}>{g.name}</option>)}
      </select>
      <Button tone="neutral" kind="quiet" size="sm" onClick={() => openWikiPage('doctor-guides', p?.goal)}>Wiki ↗</Button>
      {p && <Button tone="neutral" kind="quiet" size="sm" onClick={() => save(null)}>{reset}</Button>}
    </div>
    {p && goal && state && <div aria-live="polite" className="flex flex-wrap items-center gap-2">
      <p className="w-full">{state.step === 3 ? done : goal.steps[state.step]}</p>
      {page && open && state.step !== 3 && <Button size="sm" tone="neutral" onClick={() => helpOnly ? openWikiPage(page.id) : open(page.id)}>{helpOnly ? 'Wiki' : visit} · {page.title} ↗</Button>}
      {state.step === 1 ? <>
        {!state.stable ? <span>{stable}</span> : state.changed ? <span>{changed}</span> : !state.fresh && <span>{waiting}</span>}
        {!!state.blockers.length && <details className="w-full">
          <summary className="cursor-pointer">{review} ({state.blockers.length})</summary>
          <ol className="max-h-48 overflow-auto space-y-1">
            {state.blockers.map((issue, i) => <li key={i}><Button tone="neutral" size="sm" onClick={() => inspect(issue)}>{i+1} · {issue.mod_id || review} · {issueText(issue)} ↗</Button></li>)}
          </ol>
        </details>}
        <Button tone="neutral" size="sm" disabled={busy} onClick={() => {
          save({ ...p, step: 1, after: Math.max(checked ?? 0, Date.now()), signature: state.signature });
          recheck();
        }}>{busy ? t('health.checking.button') : check}</Button>
      </> : null}
      {state.step < 3 && <Button tone="neutral" size="sm" disabled={busy || (state.step > 0 && !state.ready)} onClick={() => {
        if (state.step === 0) {
          save({ ...p, step: 1, signature: state.signature, after: Math.max(checked ?? 0, Date.now()) });
          recheck();
        } else save({ ...p, step: state.step + 1 });
      }}>{confirmed}</Button>}
    </div>}
    {failed && <p role="alert">{lost}</p>}
  </details>;
}
