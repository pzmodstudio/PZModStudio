import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check, LayoutTemplate, Settings2 } from 'lucide-react';
import { pickLayout, useLayoutId, useWorkLayouts } from '../../../services/workLayout';
import { layoutIds, layoutName } from '../../../utils/workLayouts';
import { withKeys } from '../../../utils/shortcuts';
import { goTo } from '../../common/goTo';
import { MenuItem, useContextMenu } from '../../common/ContextMenu';
import { menuEventAt, useBarTip } from './useBarTip';

/** The work layouts, one click away at the bar's start. */
export const TaskbarLayouts: React.FC<{ side: 'bottom' | 'top' }> = ({ side }) => {
  const { t } = useTranslation();
  const tip = useBarTip(side);
  const showMenu = useContextMenu();
  const s = useWorkLayouts();
  const id = useLayoutId();
  const name = layoutName(s, id, t);
  const label = `${withKeys(t, t('layouts.title'), 'nextLayout')}: ${name}`;
  const open = (e: React.MouseEvent<HTMLButtonElement>) => {
    tip.hide();
    const items: MenuItem[] = [
      ...layoutIds(s).map((l) => ({ label: layoutName(s, l, t), icon: l === id ? Check : undefined, title: t(`layouts.blurb.${l.startsWith('own:') ? 'own' : l}`), onSelect: () => pickLayout(l) })),
      { label: t('layouts.manage'), icon: Settings2, separatorBefore: true, onSelect: () => void goTo({ screen: 'SETTINGS', sub: 'LOOK', target: 'settings.look.layouts' }) },
    ];
    showMenu(menuEventAt(e, side, items.length), items);
  };
  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-haspopup="menu"
        aria-label={label}
        aria-keyshortcuts="Control+Shift+L"
        {...tip.bind(label)}
        className="pz-bar-btn shrink-0 w-8 h-8 flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800/70 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        <LayoutTemplate className="w-4 h-4" aria-hidden="true" />
      </button>
      {tip.node}
    </>
  );
};
