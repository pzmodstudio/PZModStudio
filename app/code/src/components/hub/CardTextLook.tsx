import React from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../theme/ui';
import { DENSITIES, TEXT_FONTS, TEXT_SCALES, TextLook, familyOf, hasTextLook, textOnly } from './cardLook';

interface Props {
  look: TextLook;
  onChange: (next: TextLook) => void;
  onReset: () => void;
}

const Choice = <T extends string>({ list, value, label, render, onPick }: { list: T[]; value: T; label: (v: T) => string; render?: (v: T) => React.CSSProperties; onPick: (v: T) => void }) => (
  <div className="hub-seg" role="radiogroup">
    {list.map((v) => (
      <button key={v} type="button" role="radio" aria-checked={v === value} className={v === value ? 'is-on' : ''} style={render?.(v)} onClick={() => onPick(v)}>
        {label(v)}
      </button>
    ))}
  </div>
);

export const CardTextLook: React.FC<Props> = ({ look, onChange, onReset }) => {
  const { t } = useTranslation();
  const set = (part: TextLook) => onChange({ ...look, ...part });
  return (
    <div className="flex flex-col gap-2">
      <b className="text-[12px]">{t('hub.look.text')}</b>
      <span>{t('hub.look.scale')}</span>
      <Choice list={TEXT_SCALES} value={look.scale ?? 'm'} label={(v) => t(`hub.look.scaleName.${v}`)} onPick={(scale) => set({ scale })} />
      <span>{t('hub.look.font')}</span>
      <Choice list={TEXT_FONTS} value={look.font ?? 'ui'} label={(v) => t(`hub.look.fontName.${v}`)} render={(v) => ({ fontFamily: familyOf(v) })} onPick={(font) => set({ font })} />
      <span>{t('hub.look.density')}</span>
      <Choice list={DENSITIES} value={look.density ?? 'comfortable'} label={(v) => t(`hub.look.densityName.${v}`)} onPick={(density) => set({ density })} />
      {hasTextLook(textOnly(look)) && (
        <div>
          <Button size="sm" onClick={onReset}>{t('hub.look.reset')}</Button>
        </div>
      )}
    </div>
  );
};
