import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Stethoscope } from 'lucide-react';
import { sharedBrainOverview } from '../../services/brainShared';
import type { BrainSessionBrief, StudioPathsUI } from '../../types';
import { SYMPTOM_STEPS, SymptomId } from '../../utils/symptoms';
import './symptomCard.css';

const TAG_TONE = { act: 'is-act', optional: 'is-optional', nothing: 'is-nothing' } as const;

export const crashText = (s: BrainSessionBrief, t: TFunction): string | null => {
  if (s.crash === 'fatal') return s.crash_cause ? t(`brain.crashCause.${s.crash_cause}`) : t('symptom.crash.causeUnknown', { reason: s.crash_reason || '?' });
  if (s.crash === 'out_of_memory' || s.oom) return t('brain.session.crashMemory');
  if (s.windows_memory) return t('brain.session.windowsMemory');
  return null;
};

export const lastCrash = (recent: BrainSessionBrief[], t: TFunction): string | null => {
  const crashed = recent.filter((s) => !s.live && crashText(s, t)).sort((a, b) => b.ended - a.ended)[0];
  return crashed ? crashText(crashed, t) : null;
};

export const SymptomCard: React.FC<{ id: SymptomId; paths: StudioPathsUI; onOpen: () => void }> = ({ id, paths, onOpen }) => {
  const { t } = useTranslation();
  const [cause, setCause] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    if (id !== 'crash' || !paths.is_valid) return;
    let live = true;
    void sharedBrainOverview(paths)
      .then((o) => live && setCause(o ? lastCrash(o.recent, t) : null))
      .catch(() => live && setCause(null));
    return () => {
      live = false;
    };
  }, [id, paths, t]);

  return (
    <section className="pz-qs-symptom" aria-label={t(`symptom.${id}.title`)}>
      <div className="pz-qs-symptom-head">
        <Stethoscope className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span className="pz-qs-label">{t(`symptom.${id}.title`)}</span>
      </div>
      {id === 'crash' && cause !== undefined && <p className="pz-qs-sub">{cause ? t('symptom.crash.cause', { cause }) : t('symptom.crash.noCause')}</p>}
      <ol className="pz-qs-symptom-steps">
        {SYMPTOM_STEPS[id].map((tag, n) => (
          <li key={n}>
            <span className={`pz-qs-tag ${TAG_TONE[tag]}`}>{t(`symptom.tag.${tag}`)}</span> {t(`symptom.${id}.s${n + 1}`)}
          </li>
        ))}
      </ol>
      <button type="button" className="pz-qs-symptom-go" onClick={onOpen}>
        {t(id === 'crash' ? 'symptom.openCrash' : 'symptom.open')}
      </button>
    </section>
  );
};
