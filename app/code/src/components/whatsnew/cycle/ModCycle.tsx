import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '@tauri-apps/api/core';
import { Button } from '../../../theme/ui';
import type { StudioPathsUI } from '../../settings/SettingsModule';
import type { BrainInsight, KeptVersion, UpdatedItem } from '../../../types';
import { errText } from '../../builds/buildsApi';
import { earlierKept, keptToClean, modStages } from './cycle';
import { Stepper } from './Stepper';
import { SkipLine } from './SkipLine';
import { ask } from '../../common/ask';

/** One mod update through the cycle's stages, with the one thing to do now when there is one. */
export const ModCycle: React.FC<{
  item: UpdatedItem;
  kept: KeptVersion[];
  seen: boolean;
  lastPlayed: number | null;
  insights: BrainInsight[];
  paths: StudioPathsUI;
  gameRunning: boolean;
  onChanged: () => void;
  /** Steps the player skipped for this update, and how to skip or bring one back. */
  skipped?: string[];
  onSkip?: (step: string, skip: boolean) => Promise<unknown>;
}> = ({ item, kept, seen, lastPlayed, insights, paths, gameRunning, onChanged, skipped = [], onSkip }) => {
  const { t } = useTranslation();
  const [note, setNote] = useState<string | null>(null);
  const [removed, setRemoved] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const steps = modStages(item, kept, seen, lastPlayed, insights, skipped);
  // "Skip this step" for the step picked in the row, else the one to do now (never "New").
  const focus = steps.find((s) => s.id === picked) ?? steps.find((s) => s.state === 'current') ?? null;
  const before = earlierKept(item, kept);
  const inUse = before.find((k) => k.in_use);
  const extra = keptToClean(item, kept);
  const decide = steps.find((s) => s.id === 'decide');
  const learn = steps.find((s) => s.id === 'learn');

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setNote(null);
    setRemoved(null);
    try {
      await fn();
    } catch (e) {
      setNote(errText(e));
    } finally {
      await onChanged();
      setBusy(false);
    }
  };
  const back = () => act(() => invoke('restore_kept_version_cmd', { paths, path: before[0].path }));
  const toNew = () => act(() => invoke('back_to_workshop_version_cmd', { paths, modId: inUse!.mod_id }));
  const clean = async () => {
    if (!(await ask({ body: t('whatsNew.cycle.mod.action.cleanConfirm', { count: extra.length, name: item.title }), danger: true }))) return;
    void act(async () => {
      setRemoved(0);
      for (const k of extra) {
        await invoke('delete_kept_version_cmd', { paths, path: k.path });
        setRemoved(n => (n ?? 0) + 1);
      }
    });
  };

  const reasons = steps.filter((s) => (s.reason && s.state !== 'done') || s.reason === 'went_back').map((s) => t(`whatsNew.cycle.mod.reason.${s.reason}`));
  return (
    <div className="mt-3 flex flex-col gap-1.5">
      <Stepper small steps={steps.map((s) => ({ id: s.id, state: s.state, label: t(`whatsNew.cycle.mod.step.${s.id}`), title: s.reason ? t(`whatsNew.cycle.mod.reason.${s.reason}`) : undefined }))} onPick={setPicked} picked={focus?.id ?? null} />
      {focus && <p className="text-xs text-ink-2">{t('flow.' + focus.id)}</p>}
      {removed !== null && <p role="status" className="text-xs text-ink-2">{t(busy ? 'flow.removing' : 'flow.removed', { number: removed })}</p>}
      {reasons.length > 0 && <p className={`text-[11px] ${learn?.reason === 'error_began' ? 'text-red-300' : 'text-slate-400'}`}>{reasons.join(' · ')}</p>}
      <div className="flex flex-wrap gap-2">
        {!item.pending && before.length > 0 && !inUse && (decide?.state !== 'done' || learn?.reason === 'error_began') && (
          <Button size="sm" onClick={() => void back()} disabled={busy || gameRunning}>{t('whatsNew.cycle.mod.action.back', { when: before[0].kept_at })}</Button>
        )}
        {inUse && <Button size="sm" onClick={() => void toNew()} disabled={busy || gameRunning}>{t('whatsNew.cycle.mod.action.toNew')}</Button>}
        {extra.length > 0 && <Button size="sm" kind="quiet" onClick={clean} disabled={busy}>{t('whatsNew.cycle.mod.action.clean', { count: extra.length })}</Button>}
      </div>
      {onSkip && focus && focus.id !== 'new' && (
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="text-slate-400">{t(`whatsNew.cycle.mod.step.${focus.id}`)}:</span>
          <SkipLine state={focus.state} meaning={t(`whatsNew.cycle.mod.skipped.${focus.id}`)} onSet={(on) => onSkip(focus.id, on)} />
        </div>
      )}
      {note && <p className="text-[11px] text-red-300">{note}</p>}
    </div>
  );
};
