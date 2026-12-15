import React from 'react';
import { useTranslation } from 'react-i18next';
import { MoreHorizontal } from 'lucide-react';
import { MenuItem, useContextMenu } from './ContextMenu';

export const HelpMoreMenu: React.FC<{ items: MenuItem[]; btn: string }> = ({ items, btn }) => {
  const { t } = useTranslation();
  const showMenu = useContextMenu();
  return (
    <button type="button" data-tone="neutral" aria-haspopup="menu" onClick={(e) => showMenu(e, items)} className={btn} title={t('help.more')} aria-label={t('help.more')}>
      <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
    </button>
  );
};
