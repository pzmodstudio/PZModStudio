import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../theme/ui';
import type { StepState } from './cycleApi';
import { canSkip } from './cycle';

/**
 * "Skip this step" under any step that is not done; once skipped, what that means in one line and
 * "Undo". No confirmation: it is undone as easily as it is done.
 */
export const SkipLine: React.FC<{ state: StepState; meaning: string; onSet: (skip: boolean) => Promise<unknown> }> = ({ state, meaning, onSet }) => {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const set = async (skip: boolean) => {
    setBusy(true);
    try {
      await onSet(skip);
    } finally {
      setBusy(false);
    }
  };
  if (state === 'skipped') {
    return (
      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <span className="text-slate-400">{meaning}</span>
        <Button size="sm" kind="quiet" onClick={() => void set(false)} disabled={busy}>{t('whatsNew.cycle.skip.undo')}</Button>
      </div>
    );
  }
  if (!canSkip({ state })) return null;
  return (
    <div>
      <Button size="sm" kind="quiet" onClick={() => void set(true)} disabled={busy} title={meaning}>{t('whatsNew.cycle.skip.action')}</Button>
    </div>
  );
};
