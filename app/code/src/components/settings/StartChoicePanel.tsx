import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Layers } from 'lucide-react';
import type { ActiveTab, AppProfile } from '../../types';
import { TauriService } from '../../services/tauri';
import { useUiMode } from '../../hooks/useUiMode';
import { useDevChoice } from '../../hooks/useDeveloper';
import { HUB, OLD_START_KEY, START_KEY, START_MODULES, StartChoice, moduleKey, moduleShown, readStart, saveStart } from '../../utils/startScreen';

const card = (on: boolean) =>
  `p-3.5 rounded-xl border transition cursor-pointer flex items-start gap-3 ${
    on ? 'bg-emerald-950/40 border-emerald-500 text-slate-100 ring-1 ring-emerald-500/50' : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
  }`;
type ModuleChoice = Extract<StartChoice, { kind: 'module' }>;
const select = 'w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200 focus-visible:outline-2 focus-visible:outline-emerald-400';

/** Settings > App: the Hub (default) or one module of one profile when the Studio starts. */
export const StartChoicePanel: React.FC<{ userZomboidDir: string }> = ({ userZomboidDir }) => {
  const { t } = useTranslation();
  const [mode] = useUiMode();
  const developer = useDevChoice();
  const [choice, setChoice] = useState<StartChoice>(() => readStart(localStorage.getItem(START_KEY), localStorage.getItem(OLD_START_KEY)));
  const [profiles, setProfiles] = useState<AppProfile[]>([]);
  useEffect(() => {
    if (userZomboidDir) TauriService.listInstances(userZomboidDir).then(setProfiles).catch(() => setProfiles([]));
  }, [userZomboidDir]);

  const save = (next: StartChoice) => {
    setChoice(next);
    saveStart(next);
  };
  const mod: ModuleChoice = choice.kind === 'module' ? choice : { kind: 'module', module: 'MOD_LIST', profile: 'active' };
  const named = mod.profile !== 'active' ? profiles.find((p) => p.id === mod.profile) : undefined;
  const gone = mod.profile !== 'active' && profiles.length > 0 && !named;
  const pickProfile = (id: string) => {
    const p = profiles.find((x) => x.id === id);
    save({ kind: 'module', module: mod.module, profile: p ? p.id : 'active', ...(p ? { profileName: p.name } : {}) });
  };
  const profileLabel = mod.profile === 'active' ? t('settings.startAt.activeOne') : named?.name ?? mod.profileName ?? mod.profile;

  return (
    <>
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
          <Layers className="w-4 h-4 text-emerald-400" />
          {t('settings.startup')}
        </label>
        <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded bg-slate-950 text-emerald-300 border border-slate-800">
          {choice.kind === 'hub' ? t('settings.startAt.hubChip') : `${t(moduleKey(mod.module))} · ${profileLabel}`}
        </span>
      </div>
      <p className="pz-quiet text-[11px] text-slate-400">{t('settings.startupQuestion')}</p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
        <div onClick={() => save(HUB)} className={card(choice.kind === 'hub')}>
          <input type="radio" name="startAt" checked={choice.kind === 'hub'} onChange={() => save(HUB)} className="mt-1 cursor-pointer" />
          <div className="space-y-1 text-left">
            <div className="text-xs font-bold text-slate-200">{t('settings.startAt.hub')}</div>
            <p className="pz-quiet text-[11px] text-slate-400 leading-relaxed">{t('settings.startAt.hubBlurb')}</p>
          </div>
        </div>

        <div onClick={() => choice.kind === 'hub' && save(mod)} className={card(choice.kind === 'module')}>
          <input type="radio" name="startAt" checked={choice.kind === 'module'} onChange={() => save(mod)} className="mt-1 cursor-pointer" />
          <div className="space-y-2 text-left flex-1 min-w-0">
            <div className="text-xs font-bold text-slate-200">{t('settings.startAt.module')}</div>
            <p className="pz-quiet text-[11px] text-slate-400 leading-relaxed">{t('settings.startAt.moduleBlurb')}</p>
            <div className="grid grid-cols-2 gap-2">
              <label className="pz-quiet space-y-1 text-[11px] text-slate-400">
                <span>{t('settings.startAt.profile')}</span>
                <select className={select} value={gone ? '' : mod.profile} onChange={(e) => pickProfile(e.target.value)}>
                  {gone && <option value="">{t('settings.startAt.gone', { name: profileLabel })}</option>}
                  <option value="active">{t('settings.startAt.activeOne')}</option>
                  {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
              <label className="pz-quiet space-y-1 text-[11px] text-slate-400">
                <span>{t('settings.startAt.moduleLabel')}</span>
                <select className={select} value={mod.module} onChange={(e) => save({ ...mod, module: e.target.value as ActiveTab })}>
                  {START_MODULES.map(([id, key]) => (
                    <option key={id} value={id}>
                      {moduleShown(id, mode, developer) ? t(key) : t('settings.startAt.hiddenNote', { module: t(key) })}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {choice.kind === 'module' && !moduleShown(mod.module, mode, developer) && (
              <p className="text-[11px] text-amber-300">{t('settings.startAt.hiddenWarn')}</p>
            )}
            {choice.kind === 'module' && mod.profile !== 'active' && (
              <p className="text-[11px] text-amber-200 leading-relaxed">{t('settings.startAt.switchWarn', { name: profileLabel })}</p>
            )}
          </div>
        </div>
      </div>
    </>
  );
};
