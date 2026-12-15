import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, FilePlus2, RotateCcw, ShieldCheck, X } from 'lucide-react';
import { Appearance, kindsOfLook, lookFamilyOf, textThemeOf, withLookKinds } from '../../theme/appearance';
import { THEME_TEXT } from '../../theme/text';
import {
  KIND_LIMITS,
  KindProp,
  KindStyle,
  TEXT_CASES,
  TEXT_KINDS,
  TEXT_PRESETS,
  TextKind,
  TextPreset,
  checkKind,
  cleanSystemFont,
  fileFamily,
  kindDefault,
  presetStyles,
  setKindProp,
  sizeLimits,
} from '../../theme/textKinds';
import { rememberFontUrl } from '../../theme/textFonts';
import { Badge, Button, Heading } from '../../theme/ui';
import { MediaService, OwnFont } from '../../services/media';
import { TauriService } from '../../services/tauri';

/** One slider that says the look's own value until it is moved. */
const KindSlider: React.FC<{ label: string; value: number; set: boolean; min: number; max: number; step: number; shown: string; onChange: (v: number) => void; onReset: () => void; resetLabel: string }> = ({
  label,
  value,
  set,
  min,
  max,
  step,
  shown,
  onChange,
  onReset,
  resetLabel,
}) => (
  <div className="flex items-center gap-3 text-xs text-slate-300">
    <span className="w-44 shrink-0">{label}</span>
    <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 min-w-0 accent-amber-500 cursor-pointer" />
    <span className={`w-28 text-right font-mono ${set ? 'text-amber-200' : 'text-slate-400'}`}>{shown}</span>
    <span className="w-6 shrink-0">
      {set && (
        <button type="button" onClick={onReset} title={resetLabel} aria-label={`${resetLabel}: ${label}`} className="text-slate-500 hover:text-slate-200 cursor-pointer">
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
        </button>
      )}
    </span>
  </div>
);

/** The kind's sample, drawn with its own role classes so it shows exactly what the app shows. */
const Sample: React.FC<{ kind: TextKind; text: string; name: string }> = ({ kind, text, name }) => {
  switch (kind) {
    case 'title':
      return <h1 className="pz-page-title text-base font-bold text-slate-100">{text}</h1>;
    case 'heading':
      return <Heading as="h3">{text}</Heading>;
    case 'sectionTitle':
      return <h3 className="pz-section-title text-sm font-bold text-slate-100">{text}</h3>;
    case 'subtitle':
      return <p className="pz-subtitle text-[11px] text-slate-400">{text}</p>;
    case 'body':
      return <p className="pz-body text-xs text-slate-300">{text}</p>;
    case 'quiet':
      return <p className="pz-quiet text-[11px] text-slate-400">{text}</p>;
    case 'label':
      return <p className="pz-label text-[11px] font-bold uppercase tracking-wide text-slate-400">{text}</p>;
    case 'button':
      return (
        <div className="flex flex-wrap gap-2">
          <Button kind="primary" size="md" tabIndex={-1}>
            {name}
          </Button>
          <Button kind="pill" size="md" tabIndex={-1}>
            {name}
          </Button>
        </div>
      );
    case 'chip':
      return (
        <div className="flex flex-wrap gap-2">
          <Badge>{name}</Badge>
          <span className="pz-chip px-2 py-0.5 border border-slate-700 bg-slate-800 text-[10px] font-bold text-slate-300">{name}</span>
        </div>
      );
    case 'mono':
      return <code className="pz-mono font-mono text-xs text-slate-300">media/lua/client/MyMod.lua:42</code>;
    case 'number':
      return <p className="pz-number text-lg font-bold text-slate-100 tabular-nums">1,284 · 97%</p>;
    case 'menu':
      return (
        <div className="pz-menu inline-block min-w-[200px] py-1 border border-slate-700 bg-slate-900 text-xs">
          <div className="pz-menu-item px-2.5 py-1 text-slate-200">{text}</div>
        </div>
      );
    case 'tooltip':
      return <div className="pz-tooltip inline-block max-w-[440px] rounded-lg border border-slate-700 bg-slate-950/95 px-3 py-2 text-[11.5px] leading-relaxed text-slate-200">{text}</div>;
    case 'dialogTitle':
      return <h3 className="pz-dialog-title text-sm font-bold text-slate-100">{text}</h3>;
  }
};

const remPx = (rem: number) => Math.round(rem * 16 * 10) / 10;

/** Settings > Appearance > Text: each kind of text, its sample, its values and how it reads. */
export const TextKindsPanel: React.FC<{ look: Appearance; save: (next: Appearance) => void }> = ({ look, save }) => {
  const { t, i18n } = useTranslation();
  const n1 = (n: number) => n.toLocaleString(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const [kind, setKind] = useState<TextKind>('body');
  const [fonts, setFonts] = useState<OwnFont[]>([]);
  const [systemFont, setSystemFont] = useState('');
  const [fontError, setFontError] = useState<string | null>(null);
  const theme = textThemeOf(look);
  const family = lookFamilyOf(look);
  const kinds = kindsOfLook(look);
  const style: KindStyle = kinds[kind] ?? {};
  const def = kindDefault(kind, family);
  const check = checkKind(kind, style, theme, family);

  useEffect(() => {
    if (!('__TAURI_INTERNALS__' in window)) return;
    void MediaService.fonts().then((f) => {
      f.forEach((x) => rememberFontUrl(x.name, x.data_url));
      setFonts(f);
    }, () => setFonts([]));
  }, []);

  // Each own font is loaded for the list's own preview too.
  useEffect(() => {
    if (typeof FontFace === 'undefined') return;
    for (const f of fonts) {
      const fam = fileFamily(f.name);
      if ([...document.fonts].some((x) => x.family === fam || x.family === `"${fam}"`)) continue;
      const face = new FontFace(fam, `url("${f.data_url}")`);
      void face.load().then((ff) => document.fonts.add(ff), () => undefined);
    }
  }, [fonts]);

  const put = <P extends KindProp>(prop: P, value: KindStyle[P] | undefined) => save(withLookKinds(look, setKindProp(kinds, kind, prop, value)));
  const resetKind = () => {
    const next = { ...kinds };
    delete next[kind];
    save(withLookKinds(look, next));
  };
  const preset = (p: TextPreset) => save(withLookKinds(look, presetStyles(p, theme, family)));

  const ramp = THEME_TEXT[theme].ramp;
  const swatches = [...new Set([...ramp, ...Object.values(THEME_TEXT[theme].presets)])];
  const lookOwn = t('appearance.textLookOwn');

  const addFontFile = async () => {
    setFontError(null);
    const file = await TauriService.pickOpenFile(t('appearance.textFontFileFilter'), 'woff2,ttf,otf');
    if (!file) return;
    try {
      const f = await MediaService.fontAdd(file);
      rememberFontUrl(f.name, f.data_url);
      setFonts((cur) => [f, ...cur.filter((x) => x.name !== f.name)]);
      put('font', `file:${f.name}`);
    } catch (e) {
      setFontError(t('appearance.textFontFileError', { error: String(e) }));
    }
  };
  const removeFontFile = async (name: string) => {
    await MediaService.fontRemove(name).catch(() => undefined);
    setFonts((cur) => cur.filter((x) => x.name !== name));
    // Every look's kinds that used it go back to the look's font.
    const textKinds: Appearance['textKinds'] = {};
    for (const [id, ks] of Object.entries(look.textKinds)) {
      let next = ks;
      for (const k of TEXT_KINDS) if (ks[k]?.font === `file:${name}`) next = setKindProp(next, k, 'font', undefined);
      if (Object.keys(next).length) textKinds[id] = next;
    }
    save({ ...look, textKinds });
  };
  const applySystemFont = () => {
    const name = cleanSystemFont(systemFont);
    if (name) put('font', `system:${name}`);
  };
  const systemMissing = (() => {
    if (!style.font?.startsWith('system:') || typeof document === 'undefined' || !document.fonts?.check) return null;
    const name = style.font.slice(7);
    try {
      return document.fonts.check(`12px "${name}"`) && fontAvailable(name) ? null : name;
    } catch {
      return null;
    }
  })();

  const fontValue = style.font ?? '';
  const sizeRange = sizeLimits(kind);
  const caseValue = style.case ?? '';

  return (
    <div data-look-section="text-kinds" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 min-h-8">
        <span className="pz-label text-[11px] font-bold uppercase tracking-wide text-slate-400">{t('appearance.textKinds')}</span>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('appearance.textPresets')}>
          <span className="pz-quiet text-[11px] text-slate-400">{t('appearance.textPresets')}</span>
          {TEXT_PRESETS.map((p) => (
            <Button key={p} kind="pill" size="sm" onClick={() => preset(p)}>
              {t(`appearance.textPreset_${p}`)}
            </Button>
          ))}
        </div>
      </div>
      <p className="pz-quiet text-[11px] text-slate-400">{t('appearance.textKindsBlurb')}</p>

      <div role="radiogroup" aria-label={t('appearance.textKinds')} className="flex flex-wrap gap-1.5">
        {TEXT_KINDS.map((k) => (
          <Button key={k} kind={kind === k ? 'primary' : 'pill'} size="sm" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}>
            {t(`appearance.textKind_${k}`)}
            {kinds[k] && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" aria-label={t('appearance.textKindChanged')} />}
          </Button>
        ))}
      </div>

      <div className="pz-card-flat border border-slate-800 bg-slate-950/60 px-3 py-3 space-y-2" aria-live="polite">
        <Sample kind={kind} text={t('appearance.textKindSample')} name={t(`appearance.textKind_${kind}`)} />
        {check.ok ? (
          <p className="flex items-center gap-1.5 text-[11px] text-slate-500 pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
            {t('appearance.textKindRatio', { ratio: n1(check.worst), min: n1(check.min) })}
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-amber-300">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t('appearance.textKindLow', { ratio: n1(check.worst), min: n1(check.min) })}</span>
            {check.fixOpacity !== undefined && (
              <Button kind="pill" size="sm" onClick={() => put('opacity', check.fixOpacity === 100 ? undefined : check.fixOpacity)}>
                {t('appearance.textKindFixOpacity', { pct: check.fixOpacity })}
              </Button>
            )}
            {check.fixColor && (
              <Button kind="pill" size="sm" onClick={() => put('color', check.fixColor)}>
                <span className="w-3 h-3 rounded-full border border-black/40" style={{ background: check.fixColor }} aria-hidden="true" />
                {t('appearance.textKindFixColor')}
              </Button>
            )}
          </div>
        )}
      </div>

      <KindSlider
        label={t('appearance.textKindProp_size')}
        value={style.size ?? def.size}
        set={style.size !== undefined}
        min={sizeRange[0]}
        max={sizeRange[1]}
        step={0.025}
        shown={`${remPx(style.size ?? def.size)} px · ${Math.round(((style.size ?? def.size) / def.size) * 100)}%`}
        onChange={(v) => put('size', v)}
        onReset={() => put('size', undefined)}
        resetLabel={t('appearance.textDefault')}
      />
      <KindSlider
        label={t('appearance.textKindProp_weight')}
        value={style.weight ?? def.weight}
        set={style.weight !== undefined}
        min={KIND_LIMITS.weight[0]}
        max={KIND_LIMITS.weight[1]}
        step={100}
        shown={String(style.weight ?? def.weight)}
        onChange={(v) => put('weight', v)}
        onReset={() => put('weight', undefined)}
        resetLabel={t('appearance.textDefault')}
      />

      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
        <span className="w-44 shrink-0">{t('appearance.textKindProp_font')}</span>
        <select
          aria-label={t('appearance.textKindProp_font')}
          value={fontValue}
          onChange={(e) => put('font', e.target.value || undefined)}
          className="pz-select pz-field px-2 py-1 text-xs min-w-[12rem]"
        >
          <option value="">
            {lookOwn} ({t(`appearance.textFont_${def.font}`)})
          </option>
          {(['ui', 'display', 'mono'] as const).map((f) => (
            <option key={f} value={f}>
              {t(`appearance.textFont_${f}`)}
            </option>
          ))}
          {fontValue.startsWith('system:') && <option value={fontValue}>{fontValue.slice(7)}</option>}
          {fonts.map((f) => (
            <option key={f.name} value={`file:${f.name}`}>
              {f.original || f.name}
            </option>
          ))}
        </select>
        {style.font !== undefined && (
          <button type="button" onClick={() => put('font', undefined)} title={t('appearance.textDefault')} aria-label={`${t('appearance.textDefault')}: ${t('appearance.textKindProp_font')}`} className="text-slate-500 hover:text-slate-200 cursor-pointer">
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 pl-[11.75rem]">
        <input
          type="text"
          value={systemFont}
          onChange={(e) => setSystemFont(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && applySystemFont()}
          placeholder={t('appearance.textFontSystemPlaceholder')}
          aria-label={t('appearance.textFontSystem')}
          className="pz-input pz-field px-2 py-1 text-xs w-56"
        />
        <Button kind="pill" size="sm" disabled={!cleanSystemFont(systemFont)} onClick={applySystemFont}>
          {t('appearance.textFontUse')}
        </Button>
        <Button kind="pill" size="sm" onClick={() => void addFontFile()}>
          <FilePlus2 className="w-3 h-3" aria-hidden="true" /> {t('appearance.textFontFile')}
        </Button>
      </div>
      <p className="pz-quiet text-[11px] text-slate-500 pl-[11.75rem]">{t('appearance.textFontFileWhere')}</p>
      {systemMissing && <p className="text-[11px] text-amber-300 pl-[11.75rem]">{t('appearance.textFontMissing', { name: systemMissing })}</p>}
      {fontError && <p className="text-[11px] text-red-300 pl-[11.75rem] select-text">{fontError}</p>}
      {fonts.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 pl-[11.75rem]">
          {fonts.map((f) => (
            <li key={f.name} className="pz-chip flex items-center gap-1.5 px-2 py-0.5 border border-slate-700 bg-slate-900 text-[11px] text-slate-300">
              <span style={{ fontFamily: `"${fileFamily(f.name)}", var(--pz-font-ui)` }}>{f.original || f.name}</span>
              <button type="button" onClick={() => void removeFontFile(f.name)} title={t('appearance.textFontRemove', { name: f.original || f.name })} aria-label={t('appearance.textFontRemove', { name: f.original || f.name })} className="text-slate-500 hover:text-slate-200 cursor-pointer">
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
        <span className="w-44 shrink-0">{t('appearance.textKindProp_color')}</span>
        <div role="radiogroup" aria-label={t('appearance.textKindProp_color')} className="flex flex-wrap items-center gap-1.5">
          <Button kind={style.color === undefined ? 'primary' : 'pill'} size="sm" role="radio" aria-checked={style.color === undefined} onClick={() => put('color', undefined)}>
            {lookOwn}
          </Button>
          {swatches.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={style.color === c}
              aria-label={c}
              title={c}
              onClick={() => put('color', c)}
              className={`w-6 h-6 rounded-full border cursor-pointer ${style.color === c ? 'border-amber-400 ring-2 ring-amber-400/50' : 'border-black/40'}`}
              style={{ background: c }}
            />
          ))}
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="color" value={style.color ?? (ramp[def.ink] as string)} onChange={(e) => put('color', e.target.value.toLowerCase())} aria-label={t('appearance.textColorPick')} className="w-7 h-6 bg-transparent cursor-pointer" />
            <span className="text-[11px] text-slate-400">{t('appearance.textColorPick')}</span>
          </label>
        </div>
      </div>
      <KindSlider
        label={t('appearance.textKindProp_opacity')}
        value={style.opacity ?? 100}
        set={style.opacity !== undefined}
        min={KIND_LIMITS.opacity[0]}
        max={KIND_LIMITS.opacity[1]}
        step={5}
        shown={`${style.opacity ?? 100}%`}
        onChange={(v) => put('opacity', v)}
        onReset={() => put('opacity', undefined)}
        resetLabel={t('appearance.textDefault')}
      />
      <KindSlider
        label={t('appearance.textKindProp_tracking')}
        value={style.tracking ?? def.tracking}
        set={style.tracking !== undefined}
        min={KIND_LIMITS.tracking[0]}
        max={KIND_LIMITS.tracking[1]}
        step={0.005}
        shown={`${(style.tracking ?? def.tracking).toFixed(3)} em`}
        onChange={(v) => put('tracking', v)}
        onReset={() => put('tracking', undefined)}
        resetLabel={t('appearance.textDefault')}
      />
      <KindSlider
        label={t('appearance.textKindProp_leading')}
        value={style.leading ?? def.leading}
        set={style.leading !== undefined}
        min={KIND_LIMITS.leading[0]}
        max={KIND_LIMITS.leading[1]}
        step={0.05}
        shown={`× ${(style.leading ?? def.leading).toFixed(2)}`}
        onChange={(v) => put('leading', v)}
        onReset={() => put('leading', undefined)}
        resetLabel={t('appearance.textDefault')}
      />
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
        <span className="w-44 shrink-0">{t('appearance.textKindProp_case')}</span>
        <div role="radiogroup" aria-label={t('appearance.textKindProp_case')} className="flex flex-wrap gap-1.5">
          {(['', ...TEXT_CASES] as const).map((c) => (
            <Button key={c || 'own'} kind={caseValue === c ? 'primary' : 'pill'} size="sm" role="radio" aria-checked={caseValue === c} onClick={() => put('case', c || undefined)}>
              {c ? t(`appearance.textCase_${c}`) : `${lookOwn} (${t(`appearance.textCase_${def.case}`)})`}
            </Button>
          ))}
        </div>
      </div>

      {kinds[kind] && (
        <div className="flex justify-end">
          <Button kind="quiet" size="sm" onClick={resetKind}>
            <RotateCcw className="w-3 h-3" aria-hidden="true" /> {t('appearance.textKindReset', { kind: t(`appearance.textKind_${kind}`) })}
          </Button>
        </div>
      )}
    </div>
  );
};

/** `document.fonts.check` says true for a font it does not know at all; compare widths with a fallback. */
const fontAvailable = (name: string): boolean => {
  try {
    const c = document.createElement('canvas').getContext('2d');
    if (!c) return true;
    const probe = 'mmmmmmmmmlli 0123456789';
    return ['monospace', 'serif'].some((fb) => {
      c.font = `32px ${fb}`;
      const w0 = c.measureText(probe).width;
      c.font = `32px "${name}", ${fb}`;
      return c.measureText(probe).width !== w0;
    });
  } catch {
    return true;
  }
};
