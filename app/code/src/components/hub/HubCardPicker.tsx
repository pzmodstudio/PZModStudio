import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Lock, X } from 'lucide-react';
import { Button } from '../../theme/ui';
import { widthLabel } from './hubReflow';
import { CardSize } from './hubWidgets';
import type { Ghost, PickerCard } from './hubPicker';

interface PickerProps {
  cards: PickerCard[];
  preview: (id: string) => React.ReactNode;
  onPick: (id: string) => void;
  onClose: () => void;
}

export const HubCardPicker: React.FC<PickerProps> = ({ cards, preview, onPick, onClose }) => {
  const { t } = useTranslation();
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="pz-dialog-backdrop fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-6" onClick={onClose} onContextMenu={(e) => { e.stopPropagation(); e.preventDefault() }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('hub.picker.title')}
        data-tone="neutral"
        className="pz-dialog bg-slate-900 border border-slate-700 shadow-2xl w-full max-w-5xl max-h-[85vh] flex flex-col p-5 gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="pz-dialog-title text-sm font-bold text-slate-100">{t('hub.picker.title')}</h3>
            <p className="pz-quiet text-[11px] text-slate-400 mt-0.5">{t('hub.picker.blurb')}</p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-200 p-1 cursor-pointer" aria-label={t('hub.picker.cancel')}>
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        {cards.length === 0 && <p className="pz-quiet text-xs text-slate-400 py-6 text-center">{t('hub.add.allOn')}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 overflow-y-auto pr-1">
          {cards.map((c, n) => (
            <button
              key={c.id}
              type="button"
              autoFocus={n === 0}
              onClick={() => onPick(c.id)}
              className="hub-pick pz-card-flat text-left border border-slate-700 hover:border-emerald-500 focus-visible:border-emerald-400 bg-slate-950/60 p-3 flex flex-col gap-1.5 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <span className="text-[13px] font-bold text-slate-100 truncate">{t(`hub.card.${c.id}`)}</span>
                {c.locked && <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-label={t('hub.picker.locked')} />}
                <span className="ml-auto pz-quiet text-[10px] text-slate-400 shrink-0">{t(`hub.size.${c.size}`)}</span>
              </span>
              <span className="pz-body text-[11px] text-slate-300 leading-snug">{t(`hub.desc.${c.id}`)}</span>
              <span className="hub-pick-preview" aria-hidden="true">
                <span className="hub-pick-scale">{preview(c.id)}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

interface GhostProps {
  ghost: Ghost;
  widths: CardSize[];
  title: string;
  onSize: (size: CardSize) => void;
  onAdd: () => void;
  onCancel: () => void;
  children: React.ReactNode;
}

export const HubGhost: React.FC<GhostProps> = ({ ghost, widths, title, onSize, onAdd, onCancel, children }) => {
  const { t } = useTranslation();
  const ref = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onCancel, ghost.id]);
  return (
    <div ref={ref} className={`hub-slot hub-ghost hub-size-${ghost.size}`} role="group" aria-label={t('hub.picker.landsHere', { card: title })}>
      <div className="hub-ghost-bar flex flex-wrap items-center gap-2">
        <span className="text-[12px] font-bold">{t('hub.picker.landsHere', { card: title })}</span>
        {widths.length > 1 && <span className="flex items-center gap-1" role="radiogroup" aria-label={t('hub.menu.size')}>
          {widths.map((s) => (
            <Button key={s} size="sm" role="radio" aria-checked={ghost.size === s} className={ghost.size === s ? 'is-on' : ''} onClick={() => onSize(s)}>
              {t(`hub.size.${s}`)} · {widthLabel(s)}
            </Button>
          ))}
        </span>}
        <span className="ml-auto flex items-center gap-1.5">
          <Button size="sm" kind="primary" onClick={onAdd} autoFocus>
            <Check className="w-3.5 h-3.5" aria-hidden="true" /> {t('hub.picker.add')}
          </Button>
          <Button size="sm" onClick={onCancel}>
            {t('hub.picker.cancel')}
          </Button>
        </span>
      </div>
      <div className="hub-ghost-body" aria-hidden="true">
        <div className="text-[11px] font-bold uppercase tracking-wide mb-2 opacity-80">{title}</div>
        {children}
      </div>
    </div>
  );
};
