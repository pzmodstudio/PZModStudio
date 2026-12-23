import React from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen } from 'lucide-react';
import { toggleWiki } from '../../wiki/wikiEvents';
import { useWikiShown } from '../../wiki/wikiShown';
import './wikiButton.css';

export const WikiButton: React.FC = () => {
  const { t } = useTranslation();
  const open = useWikiShown();
  return (
    <button type="button" onClick={toggleWiki} data-help="shell.wiki" aria-pressed={open} aria-keyshortcuts="F1" className="pz-wiki-open pz-top-chip" title={t('help.wikiButton')} aria-label={t('help.wikiButton')}>
      <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
      <span className="pz-wiki-open-label">{t('help.title')}</span>
    </button>
  );
};
