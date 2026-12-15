import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sparkles, X } from 'lucide-react';
import { dismissTourOffer, openTour, readTourStart } from './tour';
import { openHelpPage } from '../common/HelpPanel';

/** `**bold**` inside a line. */
const bold = (text: string) => text.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith('**') ? <b key={i} className="text-emerald-50">{p.slice(2, -2)}</b> : p));

const POINTS = ['hub', 'look', 'search', 'builds', 'kept'] as const;

/**
 * Once, for a PC that used the Studio before 2.0: what changed, and the new tour if they want it.
 * It takes the place of the old one-line tour offer, so the player is asked once in total.
 */
export const TourOffer: React.FC = () => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(() => readTourStart() === 'offer');
  if (!open) return null;
  const answer = (then?: () => void) => {
    dismissTourOffer();
    setOpen(false);
    then?.();
  };
  return (
    <section role="status" aria-label={t('welcome.changed.title')} className="pz-card pz-card-s mx-4 mt-3 flex gap-3 px-4 py-3 bg-emerald-950/60 border border-emerald-800/60 text-xs text-emerald-100">
      <Sparkles className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="flex-1 min-w-0 space-y-2">
        <div className="text-sm font-bold text-emerald-50">{t('welcome.changed.title')}</div>
        <ul className="list-disc pl-4 space-y-0.5 leading-relaxed">
          {POINTS.map((k) => (
            <li key={k}>{bold(t(`welcome.changed.${k}`))}</li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button data-tone="go" type="button" onClick={() => answer(openTour)} className="pz-btn pz-btn-primary pz-go-s px-3 py-1 rounded-md font-bold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer">
            {t('welcome.changed.see')}
          </button>
          <button data-tone="neutral" type="button" onClick={() => answer()} className="pz-btn pz-btn-quiet px-3 py-1 text-emerald-200 hover:bg-emerald-900/60 cursor-pointer">
            {t('welcome.changed.later')}
          </button>
          <button type="button" onClick={() => answer(() => openHelpPage('new-in-2'))} className="ml-auto text-[11px] text-emerald-300 hover:text-emerald-200 underline cursor-pointer">
            {t('welcome.changed.more')}
          </button>
        </div>
      </div>
      <button data-tone="neutral" type="button" onClick={() => answer()} aria-label={t('welcome.changed.later')} className="pz-btn pz-btn-icon self-start p-1 text-emerald-300 hover:bg-emerald-900/60 cursor-pointer">
        <X className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </section>
  );
};
