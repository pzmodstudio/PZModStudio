import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { BrainOverview, ModInfo, ModMeta } from '../../types';
import { TauriService } from '../../services/tauri';
import { sharedBrainOverview } from '../../services/brainShared';
import { doctorUndo } from './doctorActions';
import { DoctorCard, DoctorCtx } from './doctorCard';

export interface DoctorHandlers {
  scope?: DoctorCtx['scope'];
  onShowInModList?: (modId: string) => void;
  onToggleMod?: (modId: string) => void;
  onOpenSection?: (section: 'mods' | 'game' | 'server') => void;
  onModsChanged?: () => void;
}

export const useDoctorCtx = (paths: StudioPathsUI, mods: ModInfo[], handlers: DoctorHandlers, firstCard: DoctorCard | null = null) => {
  const { t } = useTranslation();
  const [overview, setOverview] = useState<BrainOverview | null>(null);
  const [meta, setMeta] = useState<ModMeta | null>(null);
  const [card, setCard] = useState<DoctorCard | null>(firstCard);
  const [loaded, setLoaded] = useState(false);
  const modsRef = useRef(mods);
  modsRef.current = mods;

  useEffect(() => {
    let live = true;
    const active = modsRef.current.filter((m) => m.enabled).map((m) => m.mod_id);
    void Promise.all([sharedBrainOverview(paths, active).catch(() => null), TauriService.modMeta(paths).catch(() => null)]).then(([o, mm]) => {
      if (!live) return;
      setOverview(o);
      setMeta(mm);
      setLoaded(true);
    });
    return () => {
      live = false;
    };
  }, [paths]);

  useEffect(() => {
    let live = true;
    const off = doctorUndo.subscribe((undo) => {
      void TauriService.modMeta(paths).then(value => { if (live) setMeta(value); }).catch(() => {});
      if (undo) setCard(null);
    });
    return () => { live = false; off(); };
  }, [paths]);

  const ctx: DoctorCtx = useMemo(() => {
    const names = new Map(mods.map((m) => [m.mod_id, m.name]));
    return {
      paths,
      mods,
      modsNow: () => modsRef.current,
      overview,
      meta,
      nameOf: (id: string) => names.get(id) ?? overview?.names[id] ?? id,
      t,
      refreshMeta: async () => setMeta(await TauriService.modMeta(paths).catch(() => null)),
      show: setCard,
      ...handlers,
    };
  }, [paths, mods, overview, meta, t, handlers]);

  return { ctx, card, setCard, loaded };
};
