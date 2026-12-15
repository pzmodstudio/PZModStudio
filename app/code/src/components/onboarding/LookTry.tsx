import React from 'react';
import { useTranslation } from 'react-i18next';
import { Check, RotateCcw } from 'lucide-react';
import { THEMES, lookIdOf, pickLook } from '../../theme/appearance';
import { useAppearance } from '../../theme/useAppearance';
import { LookTrial, TOUR_SIZES, keepSize, keepTheme, pending, undoSize, undoTheme } from './lookTrial';

/** Two safe tries inside the tour window: the theme and the text size, each kept or put back. */
export const LookTry: React.FC<{ trial: LookTrial; onTrial: (t: LookTrial) => void }> = ({ trial, onTrial }) => {
  const { t } = useTranslation();
  const [look, save] = useAppearance();
  const open = pending(trial, look);

  const row = (label: string, options: React.ReactNode, isOpen: boolean, keep: () => void, undo: () => void, undoLabel: string) => (
    <div className="pz-tour-try-row">
      <span className="pz-tour-try-label">{label}</span>
      <div role="radiogroup" aria-label={label} className="pz-tour-try-opts">
        {options}
      </div>
      {isOpen && (
        <div className="pz-tour-try-keep">
          <button type="button" onClick={keep} className="is-keep">
            <Check className="w-3.5 h-3.5" aria-hidden="true" /> {t('welcome.tour.look.keep')}
          </button>
          <button type="button" onClick={undo}>
            <RotateCcw className="w-3 h-3" aria-hidden="true" /> {undoLabel}
          </button>
        </div>
      )}
    </div>
  );

  const base = trial.keptTheme ?? trial.start.theme;
  const baseSize = trial.keptSize ?? trial.start.text.size;
  return (
    <div className="pz-tour-try">
      {row(
        t('welcome.tour.look.theme'),
        THEMES.map((id) => (
          <button key={id} type="button" role="radio" aria-checked={lookIdOf(look) === id} onClick={() => save(pickLook(look, id))}>
            {t(`appearance.theme_${id}`)}
          </button>
        )),
        open.theme,
        () => onTrial(keepTheme(trial, look)),
        () => save(undoTheme(trial, look)),
        t('welcome.tour.look.backTo', { name: t(`appearance.theme_${base}`) })
      )}
      {row(
        t('welcome.tour.look.size'),
        TOUR_SIZES.map((n) => (
          <button key={n} type="button" role="radio" aria-checked={look.text.size === n} onClick={() => save({ ...look, text: { ...look.text, size: n } })}>
            {n}%
          </button>
        )),
        open.size,
        () => onTrial(keepSize(trial, look)),
        () => save(undoSize(trial, look)),
        t('welcome.tour.look.backTo', { name: `${baseSize}%` })
      )}
      <p className="pz-tour-try-more">{t('welcome.tour.look.more', { where: `${t('nav.settings')} > ${t('settings.tabLook')}` })}</p>
    </div>
  );
};
