import React from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard } from 'lucide-react';
import { MiniMarkdown } from '../common/HelpPanel';
import { shortcutsMarkdown } from '../common/shortcutsPage';

/** Settings > The app: every keyboard shortcut, read-only (the same list as the help's). */
export const ShortcutsCard: React.FC = () => {
  const { t } = useTranslation();
  return (
    <div data-help="settings.app.shortcuts" className="pz-panel pz-surface-glass p-4 space-y-3">
      <div className="space-y-1">
        <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
          <Keyboard className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          {t('shortcuts.title')}
        </div>
        <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('shortcuts.settingsBlurb')}</p>
      </div>
      <div className="max-w-3xl">
        <MiniMarkdown text={shortcutsMarkdown(t, false)} />
      </div>
    </div>
  );
};
