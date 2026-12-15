import React, { useMemo } from 'react';
import { Puzzle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FavoriteCard } from '../hubData';
import { Muted } from './common';
import { useContextMenu } from '../../common/ContextMenu';
import { modItemActions, sharedModMenu, useShapedItems } from '../../mods/ModItem';
import { useModThumb } from '../../../services/modThumbs';
import type { ModItemShape } from '../../../utils/modItem';
import type { StudioPathsUI } from '../../settings/SettingsModule';

const Art: React.FC<{ item: ModItemShape | undefined; abbr: string; paths?: StudioPathsUI }> = ({ item, abbr, paths }) => {
  const src = useModThumb(paths, item?.posterFile ?? null, item?.workshopId ?? null, null, !!item);
  return <span className="hub-tcg-art">{src ? <img src={src} alt="" loading="lazy" decoding="async" /> : <span>{abbr}</span>}</span>;
};

/**
 * The active profile's starred mods as small trading cards, the mod's picture as the card's art; a
 * card opens the mod in the Mod List, double-click in its window, right-click the shared mod menu.
 */
export const FavoritesWidget: React.FC<{ cards: FavoriteCard[]; max: number; onShow: ((modId: string) => void) | null }> = ({ cards, max, onShow }) => {
  const { t } = useTranslation();
  const showMenu = useContextMenu();
  const shown = cards.slice(0, max);
  const inputs = useMemo(() => shown.map((c) => ({ id: c.modId, name: c.name, on: c.on })), [shown.map((c) => `${c.modId}:${c.on}`).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const { shaped, ix, isFav, toggleFav } = useShapedItems(inputs);
  if (cards.length === 0) return <Muted>{t('hub.favorites.none')}</Muted>;
  return (
    <div className="hub-tcg-row" data-object="favorites">
      {shown.map((c, n) => {
        const s = shaped[n];
        return (
          <button
            key={c.key}
            type="button"
            onClick={onShow ? () => onShow(c.modId) : undefined}
            onDoubleClick={s ? () => modItemActions(ix).openWindow(s) : undefined}
            onContextMenu={s ? (e) => showMenu(e, sharedModMenu(t, s, ix, { isFav, toggleFav, ...(onShow && ix ? { onToggle: ix.env.onToggleMod } : {}) }), { label: s.name, icon: Puzzle }) : undefined}
            title={c.name}
            className={`hub-tcg hub-tcg-${c.kind}${c.on ? '' : ' off'}`}
          >
            <span className="hub-tcg-name">{c.name}</span>
            <Art item={s} abbr={c.abbr} paths={ix?.env.paths} />
            <span className="hub-tcg-type">{t(`hub.favorites.kind.${c.kind}`)}</span>
            <span className="hub-tcg-state">{c.on ? `● ${t('hub.favorites.on')}` : `○ ${t('hub.favorites.off')}`}</span>
          </button>
        );
      })}
    </div>
  );
};
