import React, { useMemo } from 'react';
import { Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useModLists } from '../../services/modLists';
import { StarMod, StarredEntry, atHand, starItemOf, starredEntries } from '../../utils/starred';

/** A star on an installed mod, wherever it shows: click to put it in Favorites or take it out. */
export const ModStar: React.FC<{ userZomboidDir: string; mod: { mod_id: string; name: string; workshop_id?: string | null }; className?: string }> = ({ userZomboidDir, mod, className = '' }) => {
  const { t } = useTranslation();
  const lists = useModLists(userZomboidDir);
  const item = starItemOf(mod);
  const on = lists.isFavorite(item);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        void lists.toggleFavorite(item);
      }}
      aria-pressed={on}
      title={on ? t('dialogs.keep.starOn') : t('starred.starOff')}
      aria-label={on ? t('dialogs.keep.starOn') : t('starred.starOff')}
      className={`shrink-0 p-0.5 rounded cursor-pointer transition ${on ? 'text-amber-400' : 'text-slate-500 hover:text-amber-300'} ${className}`}
    >
      <Star className={`w-3.5 h-3.5 ${on ? 'fill-amber-400' : ''}`} aria-hidden="true" />
    </button>
  );
};

/** Every starred mod with its state in the active profile (`members`: its mods; null with none). */
export function useStarredEntries(userZomboidDir: string, mods: StarMod[], members: string[] | null): StarredEntry[] {
  const { favorites } = useModLists(userZomboidDir);
  return useMemo(() => starredEntries(favorites?.items ?? [], mods, members), [favorites, mods, members]);
}

const DOT = { on: 'bg-emerald-400', off: 'bg-slate-500' } as const;

/**
 * Favorites at hand: the starred mods of the active profile, as chips over the Mod List or a column
 * in the sidebar; a click opens one in the Mod List. The others (other profiles, not installed) are
 * a line that opens the whole Favorites list. Nothing starred: nothing shown.
 */
export const StarredList: React.FC<{ entries: StarredEntry[]; onOpen: (modId: string) => void; onOpenAll?: () => void; variant: 'strip' | 'sidebar' }> = ({ entries, onOpen, onOpenAll, variant }) => {
  const { t } = useTranslation();
  const { here, elsewhere } = atHand(entries);
  if (here.length === 0 && (elsewhere === 0 || !onOpenAll)) return null;
  const strip = variant === 'strip';
  const base = strip
    ? 'flex items-center gap-1.5 max-w-[14rem] px-2 py-0.5 rounded-md border border-slate-700/80 bg-slate-950/60 text-[11px] text-slate-200'
    : 'w-full flex items-center gap-2 px-3 py-1 rounded-md text-[11px] text-slate-300 text-left';
  return (
    <div className={strip ? 'bg-amber-950/20 border-b border-amber-900/40 px-3 py-1.5 flex items-start gap-2' : 'space-y-1'}>
      <div className={`pz-label flex items-center gap-1.5 shrink-0 text-[10px] font-bold uppercase tracking-wider font-mono ${strip ? 'text-amber-300/90 pt-1' : 'px-2 text-slate-500'}`} title={t('starred.hint')}>
        <Star className="w-3 h-3 text-amber-400 fill-amber-400" aria-hidden="true" />
        {t('starred.title')}
        <span className="font-normal text-slate-500">{here.length}</span>
      </div>
      <div className={strip ? 'flex flex-wrap items-center gap-1 max-h-[3.6rem] overflow-y-auto min-w-0' : 'max-h-40 overflow-y-auto space-y-0.5'}>
        {here.map((e) => (
          <button
            key={e.key}
            type="button"
            onClick={() => onOpen(e.modId!)}
            title={`${e.name} · ${t(`starred.state.${e.state}`)}\n${t('starred.openInList')}`}
            className={`${base} cursor-pointer hover:border-amber-600/70 hover:bg-slate-800/60 hover:text-slate-100`}
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${DOT[e.state as 'on' | 'off']}`} aria-hidden="true" />
            <span className="truncate">{e.name}</span>
          </button>
        ))}
        {elsewhere > 0 && onOpenAll && (
          <button type="button" onClick={onOpenAll} title={t('starred.openAll')} className={`${strip ? 'px-1.5' : 'w-full px-3 text-left'} py-0.5 text-[11px] text-slate-500 hover:text-amber-300 cursor-pointer`}>
            {t('starred.elsewhere', { count: elsewhere })}
          </button>
        )}
      </div>
    </div>
  );
};
