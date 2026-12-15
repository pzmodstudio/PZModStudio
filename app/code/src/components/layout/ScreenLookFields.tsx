import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImageIcon, Trash2 } from 'lucide-react';
import { TauriService } from '../../services/tauri';
import { useLookEnv } from '../../theme/useLookEnv';
import { SCREEN_COLORS, SCREEN_DEFAULTS, ScreenLook, TEXT_RANGE, hasScreenLook, resolveScreenLook } from '../../utils/screenLook';
import { tileImagePath } from '../../utils/sidebarModules';

const cell = 'flex items-center justify-center cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500';
const head = 'pz-label pb-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono';

/** The module screen's own background and panels, in the module's look panel. */
export const ScreenLookFields: React.FC<{ id: string; look: ScreenLook | undefined; onChange: (look: ScreenLook | undefined) => void }> = ({ id, look = {}, onChange }) => {
  const { t } = useTranslation();
  const env = useLookEnv();
  const [folder, setFolder] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const r = resolveScreenLook(look, env.theme, env.body, env.reduced);
  const kitPanels = !!document.documentElement.getAttribute('data-kit-roles')?.split(' ').includes('panel');
  useEffect(() => {
    void TauriService.lookImagesFolder('screens').then(setFolder);
  }, []);

  const set = (patch: Partial<ScreenLook>) => {
    const next = Object.fromEntries(Object.entries({ ...look, ...patch }).filter(([, v]) => v !== undefined)) as ScreenLook;
    onChange(hasScreenLook(next) || next.image ? next : undefined);
  };
  const pick = async () => {
    setError(null);
    const file = await TauriService.pickOpenFile(t('appearance.pickFilter'), 'png,jpg,jpeg,webp,gif');
    if (!file) return;
    try {
      const kept = await TauriService.lookImageSet('screens', id, file);
      set({ bg: 'image', image: kept, imageAt: Date.now() });
    } catch (e) {
      setError(t('appearance.pickError', { error: String(e) }));
    }
  };
  const dropImage = async () => {
    await TauriService.lookImageClear('screens', id);
    set({ bg: look.bg === 'image' ? undefined : look.bg, image: undefined, imageAt: undefined });
  };
  const reset = async () => {
    if (look.image) await TauriService.lookImageClear('screens', id);
    onChange(undefined);
  };
  const bg = look.bg ?? 'app';
  const choose = (k: 'app' | 'color' | 'image') => {
    if (k === 'app') return set({ bg: undefined });
    if (k === 'color') return set({ bg: 'color', color: look.color ?? SCREEN_DEFAULTS.color });
    if (look.image) return set({ bg: 'image' });
    void pick();
  };
  const range = (label: string, value: number, min: number, max: number, onSet: (v: number) => void, disabled = false) => (
    <label className="pz-body flex flex-col gap-1 text-[11px] text-slate-300">
      {label}
      <input type="range" min={min} max={max} step={1} value={value} disabled={disabled} onChange={(e) => onSet(Number(e.target.value))} className="accent-emerald-500" />
    </label>
  );

  return (
    <div className="space-y-2">
      <div className={head}>{t('nav.screen.title')}</div>
      <div role="radiogroup" aria-label={t('nav.screen.background')} className="grid grid-cols-3 gap-1">
        {(['app', 'color', 'image'] as const).map((k) => (
          <button data-tone="look"
            key={k}
            type="button"
            role="radio"
            aria-checked={bg === k}
            onClick={() => choose(k)}
            className={`pz-btn ${cell} px-1 py-1 rounded-md border text-[11px] leading-tight ${bg === k ? 'border-emerald-500 bg-emerald-900/50 text-emerald-100' : 'border-slate-700 text-slate-300 hover:bg-slate-800'}`}
          >
            {t(`nav.screen.bg.${k}`)}
          </button>
        ))}
      </div>
      {bg === 'color' && (
        <div className="flex flex-wrap items-center gap-1">
          {SCREEN_COLORS.map((c, n) => (
            <button
              key={c}
              type="button"
              aria-pressed={look.color === c}
              aria-label={t('nav.screen.colorN', { n: n + 1 })}
              onClick={() => set({ color: c })}
              className={`${cell} w-6 h-6 rounded-full border ${look.color === c ? 'ring-2 ring-emerald-400 border-transparent' : 'border-slate-600'}`}
              style={{ background: c }}
            />
          ))}
          <label className={`pz-chip ${cell} gap-1 px-1.5 h-6 rounded-md border border-slate-700 text-[10px] text-slate-300`}>
            {t('nav.screen.colorOwn')}
            <input type="color" value={look.color ?? SCREEN_DEFAULTS.color} onChange={(e) => set({ color: e.target.value })} className="w-5 h-4 p-0 border-0 bg-transparent cursor-pointer" />
          </label>
        </div>
      )}
      {(bg === 'image' || look.image) && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap gap-1">
            <button data-tone="look" type="button" onClick={() => void pick()} className={`pz-btn ${cell} gap-1 px-2 py-1 rounded-md border border-slate-700 text-slate-200 hover:bg-slate-800`}>
              <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" /> {look.image ? t('nav.custom.pictureChange') : t('nav.custom.picturePick')}
            </button>
            {look.image && (
              <button data-tone="danger" type="button" onClick={() => void dropImage()} className={`pz-btn ${cell} gap-1 px-2 py-1 rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800`}>
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> {t('nav.custom.pictureRemove')}
              </button>
            )}
          </div>
          {bg === 'image' && look.image && (
            <>
              {range(t('nav.screen.blur', { px: look.blur ?? SCREEN_DEFAULTS.blur }), look.blur ?? SCREEN_DEFAULTS.blur, 0, 40, (v) => set({ blur: v }), env.reduced)}
              {range(t('nav.screen.dim', { pct: r.dim ?? look.dim ?? SCREEN_DEFAULTS.dim }), r.dim ?? look.dim ?? SCREEN_DEFAULTS.dim, 0, 90, (v) => set({ dim: v }))}
            </>
          )}
        </div>
      )}
      {(bg === 'image' || look.image) && folder && (
        <p className="pz-quiet text-[10px] text-slate-500 break-all select-text">
          {t(look.image ? 'nav.custom.pictureKept' : 'nav.custom.pictureWhere', { path: look.image ? tileImagePath(folder, look.image) : folder })}
        </p>
      )}
      {error && <p className="text-[10px] text-red-300 select-text">{error}</p>}
      {kitPanels ? (
        <p className="pz-quiet text-[10px] text-slate-500">{t('nav.screen.panelsKit')}</p>
      ) : (
        <label className="pz-body flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
          <input type="checkbox" checked={look.panels !== undefined} onChange={(e) => set({ panels: e.target.checked ? SCREEN_DEFAULTS.panels : undefined })} className="accent-emerald-500" />
          {t('nav.screen.panelsOwn')}
        </label>
      )}
      {!kitPanels && look.panels !== undefined && range(t('nav.screen.panels', { pct: r.panels ?? look.panels }), look.panels, 30, 100, (v) => set({ panels: v }))}
      {range(t('nav.screen.text', { pct: look.text ?? 100 }), look.text ?? 100, TEXT_RANGE[0], TEXT_RANGE[1], (v) => set({ text: v === 100 ? undefined : v }))}
      {r.colorDarkened && <p className="text-[10px] text-amber-300">{t('nav.screen.colorDarkened')}</p>}
      {r.dimRaised && <p className="text-[10px] text-amber-300">{t('nav.screen.dimRaised', { pct: r.dim })}</p>}
      {r.panelsRaised && <p className="text-[10px] text-amber-300">{t('nav.screen.panelsRaised', { pct: r.panels })}</p>}
      {(hasScreenLook(look) || look.image) && (
        <button data-tone="neutral" type="button" onClick={() => void reset()} className={`pz-btn ${cell} w-full px-2 py-1 rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800`}>
          {t('nav.screen.reset')}
        </button>
      )}
    </div>
  );
};
