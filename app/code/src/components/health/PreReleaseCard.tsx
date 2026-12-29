import React from 'react';
import { useTranslation } from 'react-i18next';
import { FlaskConical } from 'lucide-react';
import type { PreReleaseCall } from '../../utils/diagNext';
import { STATE_STYLE } from '../../utils/issueState';
import { STATE_TONE } from '../../theme/ui-browse';
import { Button } from '../../theme/ui';

export const PreReleaseCard: React.FC<{ recheck?: React.ReactNode; call: PreReleaseCall; onOpenSteps: () => void }> = ({ call, onOpenSteps, recheck }) => {
  const { t } = useTranslation();
  const style = STATE_STYLE.recommended;
  const ready = call.notReady == null ? t('diag.call.pre.unknown') : call.notReady === 0 ? t('diag.call.pre.allReady') : t('diag.call.pre.notReady', { count: call.notReady });
  return (
    <div data-object="pre-release-call" data-state="optional" className={`pz-card pz-card-s ${STATE_TONE.recommended} flex items-start gap-3 p-3 border ${style.card}`}>
      <FlaskConical className={`w-4 h-4 mt-0.5 shrink-0 ${style.iconColor}`} aria-hidden="true" />
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <span className={`pz-label pz-stamp-s self-start text-[10px] font-bold uppercase tracking-wide ${style.label}`}>{t('health.state.recommended.word')}</span>
        <div className="pz-body text-[13px] font-bold text-ink-1">{t('diag.call.pre.title', { version: call.cycle.version ?? '?' })}</div>
        <div className="pz-body text-xs text-ink-3 leading-relaxed">{ready}</div>
        <div className="pz-body text-xs text-ink-3 leading-relaxed">{t('diag.call.pre.yours')}</div>
        <div className="mt-1">
          <Button size="sm" onClick={onOpenSteps}>{t('diag.next.openSteps')}</Button>
        </div>
      </div>
      {recheck}
    </div>
  );
};
