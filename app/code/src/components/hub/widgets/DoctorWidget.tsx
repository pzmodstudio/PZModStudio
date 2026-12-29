import React from 'react';
import { useTranslation } from 'react-i18next';
import type { BrainOverview } from '../../../types';
import { doctorBrief } from '../../../utils/brain';
import { Stethoscope } from 'lucide-react';
import { openCompanion } from '../../windows/open';
import { Button } from '../../../theme/ui';
import { GoTo, Muted } from './common';
import { Span, isWide, itemsFor } from '../hubReflow';

/** What the Doctor learned from this PC's sessions, in a line or two, and a way to ask it. */
export const DoctorWidget: React.FC<{ overview: BrainOverview | null; activeIds: string[]; nameOf: (id: string) => string; span: Span; go: GoTo | null }> = ({ overview, activeIds, nameOf, span, go }) => {
  const { t } = useTranslation();
  if (!overview) return <Muted>{t('hub.doctor.reading')}</Muted>;
  const lines = doctorBrief(overview, activeIds, nameOf, t).slice(0, itemsFor(2, span));
  return (
    <div className="flex flex-col gap-3">
      <div className={isWide(span) ? 'hub-flow hub-flow-gap' : 'flex flex-col gap-3'}>
      {lines.map(([kind, text]) => (
        <p key={text} className={`text-[13px] leading-relaxed ${kind === 'warn' ? 'text-amber-300' : 'text-slate-200'}`}>
          {text}
        </p>
      ))}
      </div>
      {go && (
        <div>
          <Button size="sm" onClick={openCompanion}>
            <Stethoscope className="w-3.5 h-3.5" aria-hidden="true" />
            {t('hub.doctor.ask')}
          </Button>
        </div>
      )}
    </div>
  );
};
