import React, { useEffect } from 'react';
import type { StudioPathsUI } from '../settings/SettingsModule';
import type { ModInfo } from '../../types';
import { AnswerCard } from '../doctor/AnswerCard';
import { huntOffer } from '../doctor/doctorHunt';
import { DoctorHandlers, useDoctorCtx } from '../doctor/useDoctorCtx';
import { huntKept } from './huntKept';

export const HuntLive: React.FC<{ paths: StudioPathsUI; mods: ModInfo[]; handlers: DoctorHandlers; cardKey: string }> = ({ paths, mods, handlers, cardKey }) => {
  const { ctx, card } = useDoctorCtx(paths, mods, handlers, huntKept.card(cardKey));
  useEffect(() => {
    if (!card) void huntOffer(ctx).run();
  }, [card, ctx]);
  useEffect(() => {
    huntKept.setCard(cardKey, card);
  }, [cardKey, card]);
  return card ? <AnswerCard paths={paths} card={card} /> : null;
};
