import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2 } from 'lucide-react';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { ModInfo } from '../../types';
import { Button } from '../../theme/ui';
import { WhenChoice, sinceOf } from '../../utils/doctorPick';
import { AnswerCard } from './AnswerCard';
import { ModPicker } from './ModPicker';
import { changedSince } from './doctorReports';
import { modCard } from './doctorModCard';
import { DoctorCard } from './doctorCard';
import { DoctorHandlers, useDoctorCtx } from './useDoctorCtx';

const WHEN: WhenChoice[] = ['today', 'update', 'always'];

type Props = { paths: StudioPathsUI; mods: ModInfo[]; handlers?: DoctorHandlers };

const useCardLoad = (paths: StudioPathsUI, mods: ModInfo[], handlers: DoctorHandlers = {}) => {
  const doctor = useDoctorCtx(paths, mods, handlers);
  const [busy, setBusy] = useState(false);
  const load = async (make: () => Promise<DoctorCard>) => {
    setBusy(true);
    try {
      doctor.setCard(await make());
    } catch (err) {
      doctor.setCard({ text: doctor.ctx.t('doctorChat.failed', { reason: String(err) }) });
    } finally {
      setBusy(false);
    }
  };
  return { ...doctor, busy, load };
};

export const WhenStep: React.FC<Props & { onNext: () => void }> = ({ paths, mods, handlers, onNext }) => {
  const { t } = useTranslation();
  const { ctx, card, busy, load, loaded } = useCardLoad(paths, mods, handlers);
  const updateAt = () => {
    const i = ctx.overview?.insights.find((x) => x.code === 'game_update');
    return i?.params.since ? Number(i.params.since) : null;
  };
  const choose = (w: WhenChoice) => {
    if (w === 'always') return onNext();
    const since = sinceOf(w, updateAt());
    void load(async () => (since == null ? { text: t('doctorAsk.when.noUpdate') } : changedSince(ctx, since)));
  };
  return (
    <>
      <p className="pz-body text-sm text-slate-200">{t('doctorAsk.when.ask')}</p>
      <div className="flex flex-wrap gap-2" role="group" data-menu-subject="choice">
        {WHEN.map((w) => (
          <Button key={w} size="sm" tone="neutral" disabled={!loaded || busy} onClick={() => choose(w)}>
            {t(`doctorAsk.when.${w}`)}
          </Button>
        ))}
        {busy && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400 self-center" aria-hidden="true" />}
      </div>
      {card && (
        <>
          <AnswerCard paths={paths} card={card} />
          <Button kind="primary" size="sm" tone="go" className="self-start" onClick={onNext}>
            {t('doctorAsk.next')}
          </Button>
        </>
      )}
    </>
  );
};

export const WhichModStep: React.FC<Props> = ({ paths, mods, handlers }) => {
  const { t } = useTranslation();
  const { ctx, card, busy, load } = useCardLoad(paths, mods, handlers);
  return (
    <>
      <ModPicker mods={mods} label={t('doctorAsk.whichMod')} onPick={(m) => void load(() => modCard(ctx, m))} />
      {busy && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" aria-hidden="true" />}
      {card && <AnswerCard paths={paths} card={card} />}
    </>
  );
};
