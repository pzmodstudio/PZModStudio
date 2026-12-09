import React from 'react';
import { useTranslation } from 'react-i18next';
import { Info, X } from 'lucide-react';
import type { StartReason } from '../../utils/startScreen';

export interface StartNoteData {
  reason: StartReason;
  module: string;
  name?: string;
  error?: string;
}

/** One line on the Hub: why it opened instead of the module chosen in Settings > The app. */
export const StartNote: React.FC<{ note: StartNoteData; onClose: () => void }> = ({ note, onClose }) => {
  const { t } = useTranslation();
  return (
    <div role="status" className="mx-4 mt-3 flex items-center gap-2 rounded-lg border border-amber-700/50 bg-amber-950/40 px-3 py-2 text-xs text-amber-100">
      <Info className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
      <span className="flex-1">{t(`settings.startAt.why.${note.reason}`, { module: t(note.module), name: note.name ?? '', error: note.error ?? '' })}</span>
      <button type="button" onClick={onClose} aria-label={t('settings.startAt.close')} className="p-1 rounded hover:bg-amber-900/50 cursor-pointer">
        <X className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );
};
