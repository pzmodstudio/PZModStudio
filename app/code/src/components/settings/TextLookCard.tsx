import React from 'react';
import { useTranslation } from 'react-i18next';
import { RotateCcw, ShieldCheck } from 'lucide-react';
import { Appearance, kindsOfLook, textThemeOf, withLookKinds } from '../../theme/appearance';
import { MIN_CONTRAST, TEXT_COLORS, TEXT_LIMITS, THEME_TEXT, TextLook, defaultText, resolveText } from '../../theme/text';
import { Button, Heading, Panel } from '../../theme/ui';
import { LookSlider } from './LookSlider';
import { TextKindsPanel } from './TextKindsPanel';

type Group = (keyof TextLook)[];
const GROUPS: Record<'size' | 'color', Group> = { size: ['line'], color: ['color', 'opacity'] };

/** Settings > Appearance > Text: colour, opacity, line spacing and each kind of text (size, weight and contrast: EasyReadingCard). */
export const TextLookCard: React.FC<{ look: Appearance; save: (next: Appearance) => void }> = ({ look, save }) => {
  const { t, i18n } = useTranslation();
  const n1 = (n: number) => n.toLocaleString(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const text = look.text;
  const set = (patch: Partial<TextLook>) => save({ ...look, text: { ...text, ...patch } });
  const res = resolveText(textThemeOf(look), text);
  const d = defaultText();
  const changed = (g: Group) => g.some((k) => text[k] !== d[k]);
  const reset = (g: Group) => set(Object.fromEntries(g.map((k) => [k, d[k]])) as Partial<TextLook>);
  const presets: Record<string, string> = THEME_TEXT[textThemeOf(look)].presets;
  const swatch = (c: string) => (c === 'default' ? THEME_TEXT[textThemeOf(look)].ramp[1] : presets[c]);

  const groupHead = (id: keyof typeof GROUPS) => (
    <div className="flex items-center justify-between gap-2 pt-1 min-h-8">
      <span className="pz-label text-[11px] font-bold uppercase tracking-wide text-slate-400">{t(`appearance.textGroup_${id}`)}</span>
      {changed(GROUPS[id]) && (
        <Button kind="quiet" size="sm" onClick={() => reset(GROUPS[id])}>
          <RotateCcw className="w-3 h-3" aria-hidden="true" /> {t('appearance.textDefault')}
        </Button>
      )}
    </div>
  );

  return (
    <Panel className="p-4 space-y-3" data-help="settings.look.text">
      <Heading
        as="h2"
        className="text-sm"
        right={
          changed(Object.keys(d) as Group) || Object.keys(kindsOfLook(look)).length > 0 ? (
            <Button kind="quiet" size="sm" onClick={() => save(withLookKinds({ ...look, text: d }, {}))}>
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> {t('appearance.textReset')}
            </Button>
          ) : undefined
        }
      >
        {t('appearance.text')}
      </Heading>
      <p className="pz-quiet text-[11px] text-slate-400">{t('appearance.textBlurb')}</p>

      <div className="pz-card-flat border border-slate-800 bg-slate-950/60 px-3 py-2.5 space-y-1" aria-live="polite">
        <p className="pz-body text-sm text-slate-300">{t('appearance.textPreview')}</p>
        <p className="pz-quiet text-[11px] text-slate-400">{t('appearance.textPreviewSmall')}</p>
        <p className="pz-quiet flex items-center gap-1.5 text-[11px] text-slate-500 pt-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
          {t('appearance.textRatio', { ratio: n1(res.ratio), min: n1(MIN_CONTRAST) })}
        </p>
      </div>

      {groupHead('size')}
      <LookSlider label={t('appearance.textLine')} value={text.line} min={TEXT_LIMITS.line[0]} max={TEXT_LIMITS.line[1]} step={5} unit="%" onChange={(v) => set({ line: v })} />

      {groupHead('color')}
      <div className="pz-body flex flex-wrap items-center gap-3 text-xs text-slate-300">
        <span className="w-44 shrink-0">{t('appearance.textColor')}</span>
        <div role="radiogroup" aria-label={t('appearance.textColor')} className="flex flex-wrap gap-1.5">
          {TEXT_COLORS.map((c) => (
            <Button key={c} kind={text.color === c ? 'primary' : 'pill'} size="sm" role="radio" aria-checked={text.color === c} onClick={() => set({ color: c })}>
              <span className="w-3 h-3 rounded-full border border-black/40" style={{ background: swatch(c) }} aria-hidden="true" />
              {t(`appearance.textColor_${c}`)}
            </Button>
          ))}
        </div>
      </div>
      <LookSlider label={t('appearance.textOpacity')} value={res.opacity} min={TEXT_LIMITS.opacity[0]} max={TEXT_LIMITS.opacity[1]} step={5} unit="%" onChange={(v) => set({ opacity: v })} />
      {res.clamped && <p className="text-[11px] text-amber-300">{t('appearance.textClamped', { pct: res.opacity, min: n1(MIN_CONTRAST) })}</p>}

      <TextKindsPanel look={look} save={save} />
    </Panel>
  );
};
