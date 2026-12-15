import React from 'react';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import { openQuickSearch } from '../../services/quickSearch';
import './quickSearch.css';

/** The top bar's way into the quick search, saying its key. */
export const QuickSearchButton: React.FC = () => {
  const { t } = useTranslation();
  return (
    <button type="button" onClick={() => openQuickSearch()} data-help="shell.search" className="pz-qs-open pz-top-chip" title={t('quickSearch.buttonTitle')} aria-keyshortcuts="Control+F">
      <Search className="w-3.5 h-3.5" aria-hidden="true" />
      <span className="pz-qs-open-label">{t('quickSearch.button')}</span>
      <kbd>Ctrl+F</kbd>
    </button>
  );
};
