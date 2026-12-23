import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { BookOpen, HelpCircle, MapPin, X } from 'lucide-react';
import { SPOT_Z, useSpotHeld, useSpotTarget } from './HelpSpotlight';
import { useWindowLayer } from '../../services/windows';
import { CARD_SIZE, Size, placeCard, usableArea } from './cardPlace';
import { findGoTo, goTo } from './goTo';
import { helpPlace } from './helpPlaces';
import './helpCard.css';

export interface CardState {
  id: string;
  name: string | null;
  text: string | null;
  page: string;
  section?: number;
  focus?: string;
  el: HTMLElement | null;
}

const taskbarEdge = (name: string) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;

const goThere = (id: string) => {
  const place = findGoTo(id) ? null : helpPlace(id);
  void goTo({ screen: place?.screen, sub: place?.sub, target: id });
};

type Props = {
  card: CardState;
  onClose: () => void;
  onLost: () => void;
  onOpenWiki: () => void;
};

export const HelpCard: React.FC<Props> = ({ card, onClose, onLost, onOpenWiki }) => {
  const { t } = useTranslation();
  const layer = useWindowLayer();
  const target = useSpotTarget();
  const held = useSpotHeld(card.id);
  const armed = useRef(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<Size>(CARD_SIZE);
  const [, refit] = useState(0);

  useEffect(() => {
    if (held) armed.current = true;
    else if (armed.current) onLost();
  }, [held, onLost]);

  useEffect(() => {
    const again = () => refit((n) => n + 1);
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (w > 0 && h > 0 && (w !== size.w || h !== size.h)) setSize({ w, h });
  });

  const place = placeCard(target, size, usableArea({ w: window.innerWidth, h: window.innerHeight }, taskbarEdge('--pz-taskbar-top'), taskbarEdge('--pz-taskbar-bottom')));
  const away = !target;
  const name = card.name ?? t('help.card.thing');

  const frame = (
    <div
      ref={ref}
      role="dialog"
      aria-label={t('help.card.label', { name })}
      data-help-card
      data-side={place.side}
      className="pz-help-card pz-card pz-float"
      style={{ left: place.x, top: place.y, zIndex: SPOT_Z + 1 }}
    >
      <div className="pz-help-card-head">
        <HelpCircle className="pz-help-icon w-4 h-4 shrink-0" aria-hidden="true" />
        <h3 className="pz-section-title pz-help-card-name">{name}</h3>
        <button type="button" data-tone="neutral" onClick={onClose} className="pz-btn pz-btn-icon pz-help-card-x" title={t('help.card.close')} aria-label={t('help.card.close')}>
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <p className="pz-body pz-help-card-text">{card.text ?? t('help.card.none')}</p>
      <div className="pz-help-card-actions">
        {away && (
          <button type="button" data-tone="neutral" onClick={() => goThere(card.id)} className="pz-btn pz-btn-quiet pz-help-card-btn">
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            {t('help.card.goThere')}
          </button>
        )}
        <button type="button" data-tone="go" onClick={onOpenWiki} className="pz-btn pz-btn-quiet pz-help-card-btn">
          <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
          {t('help.card.openWiki')}
        </button>
      </div>
    </div>
  );
  return layer ? createPortal(frame, layer) : frame;
};
