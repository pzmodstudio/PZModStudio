import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useModeText } from '../../hooks/useModeText';
import { ChevronLeft, ChevronRight, HeartPulse, HelpCircle, Layers, LayoutGrid, ListChecks, Palette, Play, Sparkles, X } from 'lucide-react';
import { AVAILABLE_LANGUAGES, currentLanguageCode, setLanguage } from '../../i18n';
import { findHelpTarget, spotlight } from '../common/HelpSpotlight';
import { goTo } from '../common/goTo';
import { isTextTarget } from '../windows/focusScope';
import { readAppearance, saveAppearance } from '../../theme/appearance';
import { LOOK_CHOSEN_KEY } from '../hub/firstSteps';
import { LOOK_STEP_PLACE, TourStep, markTourDone, tourBodyKey, tourSteps, windowTop } from './tour';
import { LookTrial, keepsChosenMark, settle, startTrial } from './lookTrial';
import { LookTry } from './LookTry';
import './onboarding.css';

const ICONS: Record<TourStep['key'], React.ElementType> = {
  welcome: Sparkles,
  profile: Layers,
  play: Play,
  health: HeartPulse,
  modules: LayoutGrid,
  look: Palette,
  firstSteps: ListChecks,
  ready: HelpCircle,
};

const chosenMark = (): boolean => {
  try {
    return localStorage.getItem(LOOK_CHOSEN_KEY) === '1';
  } catch {
    return false;
  }
};

/** Leaving the look step: what was not kept goes back, and so does the "look chosen" mark. */
const leaveLook = (trial: LookTrial) => {
  const now = readAppearance();
  const next = settle(trial, now);
  if (next.theme !== now.theme || next.text.size !== now.text.size) saveAppearance(next);
  if (!keepsChosenMark(trial)) {
    try {
      localStorage.removeItem(LOOK_CHOSEN_KEY);
    } catch {
      // stays marked: harmless
    }
  }
};

interface Props {
  open: boolean;
  onClose: () => void;
  /** Brings the Hub to the front: the tour starts there. */
  onShowHome: () => void;
}

/** A short welcome over the real app: centred windows, each lighting up the part it talks about. */
export const WelcomeTour: React.FC<Props> = ({ open, onClose, onShowHome }) => {
  const { t, tm } = useModeText();
  const [index, setIndex] = useState(0);
  const [hasFirst, setHasFirst] = useState(false);
  const [top, setTop] = useState<number | null>(null);
  const [found, setFound] = useState(true);
  const win = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const steps = tourSteps(hasFirst);
  const step = steps[Math.min(index, steps.length - 1)];
  const last = index >= steps.length - 1;
  const [trial, setTrial] = useState<LookTrial | null>(null);
  const trialRef = useRef<LookTrial | null>(null);
  const onTrial = (t: LookTrial | null) => {
    trialRef.current = t;
    setTrial(t);
  };
  const onLook = open && step.key === 'look';

  useEffect(() => {
    if (!open) return;
    setIndex(0);
    setTop(null);
    onShowHome();
    const look = window.setTimeout(() => setHasFirst(!!findHelpTarget('hub.firstSteps')), 400);
    return () => window.clearTimeout(look);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    spotlight.hold(step.target);
    next.current?.focus();
  }, [open, step.target]);
  useEffect(() => () => spotlight.clear(), []);

  // The look step shows Settings > Appearance and lets the player try; leaving it goes back to the Hub.
  useEffect(() => {
    if (!onLook) return;
    void goTo(LOOK_STEP_PLACE);
    onTrial(startTrial(readAppearance(), chosenMark()));
    return () => {
      if (trialRef.current) leaveLook(trialRef.current);
      onTrial(null);
      onShowHome();
      // a kept look may complete First steps, and that card leaves
      window.setTimeout(() => setHasFirst(!!findHelpTarget('hub.firstSteps')), 400);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onLook]);

  // The window keeps clear of its target as the screen settles (scrolling, a card appearing).
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const el = findHelpTarget(step.target);
      const box = win.current?.getBoundingClientRect();
      setFound(!!el);
      if (!box) return;
      const nextTop = Math.round(windowTop(el?.getBoundingClientRect() ?? null, { w: box.width, h: box.height }, { w: window.innerWidth, h: window.innerHeight }));
      setTop((old) => (old === nextTop ? old : nextTop));
    };
    place();
    const timer = window.setInterval(place, 150);
    return () => window.clearInterval(timer);
  }, [open, step.target]);

  const finish = () => {
    markTourDone();
    spotlight.clear();
    onClose();
  };
  const go = (d: 1 | -1) => setIndex((i) => Math.min(steps.length - 1, Math.max(0, i + d)));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      // Arrows in a field under the tour move its caret, not the tour.
      if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && isTextTarget(document.activeElement)) return;
      if (e.key === 'Escape') finish();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, steps.length]);

  if (!open) return null;

  // Tab stays inside the window.
  const trap = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab' || !win.current) return;
    const all = [...win.current.querySelectorAll<HTMLElement>('button:not([disabled])')];
    if (!all.length) return;
    const first = all[0];
    const end = all[all.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      end.focus();
    } else if (!e.shiftKey && document.activeElement === end) {
      e.preventDefault();
      first.focus();
    }
  };

  const Icon = ICONS[step.key];
  return (
    <>
      <div className={`pz-tour-block${found ? '' : ' is-dim'}`} aria-hidden="true" />
      <div
        ref={win}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pz-tour-title"
        aria-describedby="pz-tour-body"
        className="pz-tour"
        style={{ top: top ?? '50%', visibility: top === null ? 'hidden' : undefined }}
        onKeyDown={trap}
      >
        <div className="pz-tour-head">
          <span className="pz-tour-eyebrow">{t('welcome.tour.eyebrow', { n: index + 1, total: steps.length })}</span>
          <button type="button" onClick={finish} className="pz-tour-skip">
            {t('welcome.tour.skip')} <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {step.key === 'welcome' && (
          <div className="pz-tour-langs" role="group" aria-label={t('welcome.tour.language')}>
            {AVAILABLE_LANGUAGES.map((l) => (
              <button key={l.code} type="button" lang={l.code} aria-pressed={currentLanguageCode() === l.code} onClick={() => void setLanguage(l.code)}>
                {l.name}
              </button>
            ))}
          </div>
        )}

        <div key={step.key} className="pz-tour-body" aria-live="polite">
          <div className="pz-tour-icon" aria-hidden="true">
            <Icon className="w-6 h-6" />
          </div>
          <div className="pz-tour-note">
            <h2 id="pz-tour-title">{t(`welcome.tour.${step.key}.title`)}</h2>
          </div>
          <p id="pz-tour-body" className="pz-tour-text">
            {tm(`welcome.tour.${step.key}.${tourBodyKey(step.key)}`)}
          </p>
          {step.key === 'look' && trial && (
            <div className="pz-tour-wide">
              <LookTry trial={trial} onTrial={onTrial} />
            </div>
          )}
        </div>

        <div className="pz-tour-foot">
          <div className="pz-tour-dots">
            {steps.map((s, i) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setIndex(i)}
                className={i === index ? 'is-on' : i < index ? 'is-past' : ''}
                aria-current={i === index ? 'step' : undefined}
                aria-label={t('welcome.tour.goTo', { n: i + 1, title: t(`welcome.tour.${s.key}.title`) })}
              />
            ))}
          </div>
          <button type="button" onClick={() => go(-1)} disabled={index === 0} className="pz-tour-back">
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" /> {t('welcome.tour.back')}
          </button>
          <button ref={next} type="button" onClick={() => (last ? finish() : go(1))} className="pz-tour-next">
            {last ? t(step.key === 'firstSteps' ? 'welcome.tour.letsGo' : 'welcome.tour.done') : t('welcome.tour.next')}
            {!last && <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </>
  );
};
