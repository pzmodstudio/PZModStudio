import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { HealthReport, ModGroup, ModInfo } from '../../types';
import { issueText } from '../../i18n/backendText';
import { TauriService } from '../../services/tauri';
import { Button } from '../../theme/ui';
import { certaintyOf } from '../../utils/certainty';
import type { SuggestedGroup } from '../../utils/doctorPick';
import { issueStateOf, STATE_ORDER } from '../../utils/issueState';
import { annotation, type DoctorCtx } from './doctorCard';
import { doctorReviewWords } from './doctorReviewWords';

export function modFindings(report: HealthReport, id: string) {
  return report.issues.filter((issue) => issue.mod_id === id || issue.related.includes(id))
    .sort((a, b) => STATE_ORDER.indexOf(issueStateOf(a)) - STATE_ORDER.indexOf(issueStateOf(b)));
}

export function ModFindings({ report, id }: { report: HealthReport; id: string }) {
  const { t, i18n } = useTranslation();
  const words = doctorReviewWords(i18n.language);
  const list = modFindings(report, id);
  const partial = report.partial || !!report.incomplete?.length;
  return (
    <section className="mt-2 border-l-2 border-line-soft pl-3 space-y-1 text-ink-2" data-object="mod-current-findings">
      <strong>{words.current} · {report.game_version} · {list.length}</strong>
      {partial && <p className="text-warn-300">{words.partial}</p>}
      {!partial && !list.length && <p>{words.none}</p>}
      {!!list.length && (
        <ul className="max-h-48 overflow-y-auto space-y-2">
          {list.map((finding, n) => (
            <li key={n}>
              <div className="text-[11px] text-ink-3">
                {t(`health.state.${issueStateOf(finding)}.title`)} · {t(`health.certainty.${certaintyOf(finding)}.word`)}
              </div>
              {issueText(finding)}
            </li>
          ))}
        </ul>
      )}
      {list.some((f) => issueStateOf(f) === 'act') && <p className="text-warn-300">{words.next}</p>}
    </section>
  );
}

export function groupCheck(name: string, ids: string[], groups: ModGroup[], mods: ModInfo[]) {
  const normalized = name.trim().normalize().toLowerCase();
  if (!normalized || !ids.length) return 'empty';
  if (normalized === 'pz mod studio' || groups.some((g) => g.name.trim().normalize().toLowerCase() === normalized)) return 'exists';
  const available = new Set(mods.filter((m) => m.enabled && !m.not_installed).map((m) => m.mod_id));
  if (ids.some((id) => !available.has(id) || groups.some((g) => g.mods.includes(id)))) return 'stale';
  return null;
}

export async function createSuggestion(ctx: DoctorCtx, name: string, ids: string[]) {
  const group = name.trim();
  const meta = await TauriService.modMeta(ctx.paths);
  const blocked = groupCheck(group, ids, meta.groups, ctx.modsNow());
  if (blocked) return blocked;
  const folder = await annotation(ctx, group, ids.map(id => ctx.nameOf(id) + ' [' + id + ']'), { kind: 'group', name: group, ids });
  if (!folder) return '';
  return 'done';
}

export function SuggestedGroups({ ctx, suggestions }: { ctx: DoctorCtx; suggestions: SuggestedGroup[] }) {
  const { t, i18n } = useTranslation();
  const words = doctorReviewWords(i18n.language);
  const [drafts, setDrafts] = useState(() => suggestions.map((g) => ({ name: g.group, ids: g.mods.map((m) => m.mod_id), status: '' })));
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const update = (index: number, patch: Partial<typeof drafts[number]>) => {
    setDrafts((previous) => previous.map((draft, n) => n === index ? { ...draft, status: '', ...patch } : draft));
  };
  const save = async (n: number) => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      update(n, { status: await createSuggestion(ctx, drafts[n].name, drafts[n].ids) });
    } catch {
      update(n, { status: 'failed' });
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  return (
    <div data-object="doctor-group-preview" className="mt-2 space-y-3">
      {suggestions.map((s, n) => {
        const { name, ids, status } = drafts[n];
        if (status === 'cancelled') return null;
        if (status === 'done') return <p key={n} role="status" className="text-good-300">{name.trim()} · {t('doctorChat.done')} ({ids.length})</p>;
        const problem = status || groupCheck(name, ids, ctx.meta?.groups ?? [], ctx.mods);
        const selected = new Set(ids);
        const all = ids.length === s.mods.length;
        return (
          <fieldset key={n} disabled={busy} className="space-y-2 rounded border border-line-soft bg-surface-base p-3">
            <legend className="px-1 font-bold text-ink-2">{words[s.reason]} · {s.group}</legend>
            <label className="flex flex-wrap items-center gap-2">
              {words.name}
              <input className="pz-input pz-input-s flex-1 min-w-0 border border-line-soft bg-surface-up text-ink-1 px-2 py-1"
                value={name} onChange={(e) => update(n, { name: e.target.value })} />
            </label>
            <div className="flex gap-2 items-center">
              <Button size="sm" kind="quiet" tone="neutral" onClick={() => update(n, { ids: all ? [] : s.mods.map((m) => m.mod_id) })}>{all ? words.clear : words.all}</Button>
              <span className="text-ink-3">{ids.length} / {s.mods.length}</span>
            </div>
            <div className="max-h-56 overflow-y-auto">
              {s.mods.map((m) => (
                <label key={m.mod_id} className="flex items-center gap-2 py-1 cursor-pointer hover:bg-surface-up">
                  <input type="checkbox" checked={selected.has(m.mod_id)} onChange={(e) => update(n, { ids: e.target.checked ? [...ids, m.mod_id] : ids.filter((id) => id !== m.mod_id) })} />
                  <span className="break-all">{m.name} <span className="text-ink-3">({m.mod_id})</span></span>
                </label>
              ))}
            </div>
            {(problem === 'exists' || problem === 'stale' || problem === 'failed') && <p role="alert" className="text-warn-300">{words[problem]}</p>}
            <div className="flex flex-wrap gap-2">
              <Button kind="primary" tone="go" size="sm" disabled={busy || (!!problem && problem !== 'failed')} onClick={() => void save(n)}>{words.apply} ({ids.length})</Button>
              <Button kind="quiet" tone="neutral" size="sm" disabled={busy} onClick={() => update(n, { status: 'cancelled' })}>{t('doctorChat.cancel')}</Button>
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
