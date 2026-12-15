import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { HealthIssue } from '../../types';
import { issueText } from '../../i18n/backendText';
import { runsBy } from '../../utils/foldGroups';
import { FoldGroup, useFolds } from '../common/FoldGroup';

const DOT: Record<string, string> = { error: 'bg-red-400', warning: 'bg-amber-400' };

const Row: React.FC<{ issue: HealthIssue; name: string; label: string }> = ({ issue, name, label }) => {
  const [open, setOpen] = useState(false);
  const text = issueText(issue);
  return (
    <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} title={open ? undefined : text} className="w-full text-left px-3 py-1.5 flex items-start gap-2 text-[11px] leading-relaxed hover:bg-white/5 cursor-pointer">
      <span className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${DOT[issue.severity] ?? 'bg-slate-500'}`} aria-hidden="true" />
      <span className="flex-1 min-w-0 flex flex-col">
        <span className="flex items-baseline gap-2 min-w-0">
          {name && <span className="pz-row-name font-bold text-[12px] text-slate-100 truncate">{name}</span>}
          <span className="pz-row-problem font-semibold text-amber-200 truncate">{label}</span>
        </span>
        {open && <span className="text-slate-300">{text}</span>}
      </span>
    </button>
  );
};

export const IssueRuns: React.FC<{ issues: HealthIssue[]; nameOf: (id: string) => string }> = ({ issues, nameOf }) => {
  const { t } = useTranslation();
  const folds = useFolds('pz_servers_issue_folds');
  const label = (code: string) => t(`modList.health.labels.${code}`, { defaultValue: code.replace(/_/g, ' ') });
  const row = (i: HealthIssue, n: number) => <Row key={`${i.code}-${i.mod_id}-${n}`} issue={i} name={i.mod_id ? nameOf(i.mod_id) : ''} label={label(i.code)} />;
  return (
    <div className="divide-y divide-slate-800 max-h-72 overflow-y-auto">
      {runsBy(issues, (i) => i.code).map((run, idx) =>
        run.kind === 'one' ? (
          row(run.item, idx)
        ) : (
          <FoldGroup
            key={run.key}
            title={label(run.key)}
            count={run.items.length}
            names={run.items.flatMap((i) => (i.mod_id ? [nameOf(i.mod_id)] : [])).slice(0, 6)}
            folded={folds.folded(run.key, true)}
            onToggle={() => folds.toggle(run.key, true)}
            className="py-1.5 px-1.5 gap-1"
          >
            <div className="divide-y divide-slate-800/70">{run.items.map((i, n) => row(i, idx * 1000 + n))}</div>
          </FoldGroup>
        ),
      )}
    </div>
  );
};
