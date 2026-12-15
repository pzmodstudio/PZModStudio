import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImageIcon, RotateCcw, Trash2 } from 'lucide-react';
import { TauriService } from '../../services/tauri';
import { saveKindLook, saveOwnLook, useWinLooks } from '../../services/winLooks';
import { useLookEnv } from '../../theme/useLookEnv';
import { Button } from '../../theme/ui';
import { tileImagePath } from '../../utils/sidebarModules';
import {
  ALPHA_RANGE, DEFAULT_DIM, DIM_RANGE, WIN_SURFACES, WinLook, WinLookScope, WinSurface, hasWinLook, imageKey, lookScope, lookToEdit, ownFromKind, resolveWinLook, themeSurface, wantedAlpha, winKey,
} from '../../utils/winLook';
import type { AppWin } from '../../utils/windows';
import { kindName } from './kinds';

const frameName = (t: (k: string) => string, s: WinSurface) => t(`hub.frame.${s === 'solid' ? 'plain' : s}`);

/**
 * A window's look (its ⋯ button, or right-click on its background): surface, transparency and
 * picture, for every window of its kind or for this one. It always edits the look this window
 * shows, so every change is seen at once on it; each control says in one line what it changes.
 */
export const WinLookMenu: React.FC<{ win: AppWin; onClose: (back?: boolean) => void }> = ({ win, onClose }) => {
  const { t, i18n } = useTranslation();
  const looks = useWinLooks();
  const env = useLookEnv();
  const panel = useRef<HTMLDivElement>(null);
  const scope = lookScope(looks, win.kind, win.target);
  const [folder, setFolder] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const kind = kindName(win.kind);
  // "Every profile window": the kind inside a sentence, lower case where the language writes it so (not German nouns).
  const names = { kind: i18n.language.startsWith('de') ? kind : kind.charAt(0).toLocaleLowerCase(i18n.language) + kind.slice(1) };
  const look: WinLook = lookToEdit(looks, win.kind, win.target, scope);
  const ownKey = imageKey(win.kind, win.target);
  const key = scope === 'own' ? ownKey : imageKey(win.kind);
  const shown = resolveWinLook(look, env.theme, env.body, env.reduced);

  const save = (next: WinLook) => (scope === 'own' ? saveOwnLook(win.kind, win.target, next) : saveKindLook(win.kind, next));

  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    void TauriService.lookImagesFolder('windows').then(setFolder);
    panel.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    const down = (e: PointerEvent) => !panel.current?.contains(e.target as Node) && !(e.target as Element).closest?.('[data-look-btn]') && close.current();
    const key_ = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close.current(true);
    };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('keydown', key_, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('keydown', key_, true);
    };
  }, []);

  /** Only this window: it starts as the others look (picture copied); every window: its own look goes. */
  const chooseScope = async (to: WinLookScope) => {
    if (to === scope) return;
    setError(null);
    if (to === 'own') {
      const base = looks.kinds[win.kind];
      const own = ownFromKind(base);
      if (base?.image && folder) {
        try {
          own.image = await TauriService.lookImageSet('windows', ownKey, tileImagePath(folder, base.image));
          own.imageAt = Date.now();
        } catch {
          // its own look without the picture
        }
      }
      saveOwnLook(win.kind, win.target, own);
    } else {
      if (looks.wins[winKey(win.kind, win.target)]?.image) await TauriService.lookImageClear('windows', ownKey);
      saveOwnLook(win.kind, win.target, null);
    }
  };

  const pick = async () => {
    setError(null);
    const file = await TauriService.pickOpenFile(t('appearance.pickFilter'), 'png,jpg,jpeg,webp,gif');
    if (!file) return;
    try {
      const kept = await TauriService.lookImageSet('windows', key, file);
      // A solid surface would hide the picture: back to the see-through default for pictures.
      save({ ...look, image: kept, imageAt: Date.now(), alpha: look.alpha !== undefined && look.alpha < 0.95 ? look.alpha : undefined });
    } catch (e) {
      setError(t('appearance.pickError', { error: String(e) }));
    }
  };
  const dropImage = async () => {
    await TauriService.lookImageClear('windows', key);
    save({ ...look, image: undefined, imageAt: undefined, dim: undefined });
  };
  const reset = async () => {
    if (scope === 'own') return chooseScope('kind');
    if (look.image) await TauriService.lookImageClear('windows', key);
    saveKindLook(win.kind, {});
  };
  const canReset = scope === 'own' || hasWinLook(look);

  const pct = (n: number) => Math.round(n * 100);
  const alpha = look.alpha ?? wantedAlpha(look);
  const label = 'flex flex-col gap-1 text-[11px] text-slate-300';
  const hint = 'text-[10px] leading-snug text-slate-500';
  return (
    <div
      ref={panel}
      role="dialog"
      aria-label={t('windows.look.title', { title: win.title })}
      className="pz-win-look absolute right-2 top-10 z-20 w-72 max-h-[calc(100%-48px)] overflow-y-auto p-3 space-y-3 rounded-lg text-xs shadow-2xl"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-2">
        <b className="flex-1 text-[12px] text-slate-100">{t('windows.look.heading')}</b>
        {canReset && (
          <Button size="sm" kind="quiet" onClick={() => void reset()} title={scope === 'own' ? t('windows.look.sameAsKind', { kind }) : t('windows.look.resetKind', names)}>
            <RotateCcw className="w-3.5 h-3.5 inline -mt-0.5 mr-1" aria-hidden="true" />
            {t('windows.look.reset')}
          </Button>
        )}
      </div>
      <div className="space-y-1">
        <div role="radiogroup" aria-label={t('windows.look.scope')} className="grid grid-cols-2 gap-1">
          {(['kind', 'own'] as const).map((s) => (
            <button data-tone="look"
              key={s}
              type="button"
              role="radio"
              aria-checked={scope === s}
              onClick={() => void chooseScope(s)}
              title={s === 'kind' && scope === 'own' ? t('windows.look.scopeBackHint') : undefined}
              className={`pz-btn px-2 py-1 rounded-md border text-[11px] leading-tight cursor-pointer ${scope === s ? 'border-emerald-500 bg-emerald-900/40 text-emerald-100' : 'border-slate-700 text-slate-300 hover:bg-slate-800'}`}
            >
              {s === 'kind' ? t('windows.look.scopeKind', names) : t('windows.look.scopeOwn')}
            </button>
          ))}
        </div>
        <p className={hint}>{scope === 'kind' ? t('windows.look.scopeKindHint', names) : t('windows.look.scopeOwnHint')}</p>
      </div>
      <label className={label}>
        {t('hub.menu.frame')}
        <select className="pz-input pz-field px-2 py-1 text-xs" value={look.surface ?? ''} onChange={(e) => save({ ...look, surface: (e.target.value || undefined) as WinSurface | undefined })}>
          <option value="">{t('windows.look.asThemeIs', { frame: frameName(t, themeSurface(env.theme)) })}</option>
          {WIN_SURFACES.map((s) => (
            <option key={s} value={s}>
              {frameName(t, s)}
            </option>
          ))}
        </select>
        <span className={hint}>{t('windows.look.frameHint')}</span>
      </label>
      <label className={label}>
        {t('hub.menu.alpha', { pct: pct(alpha) })}
        <input type="range" min={ALPHA_RANGE[0]} max={1} step={0.05} value={alpha} onChange={(e) => save({ ...look, alpha: Number(e.target.value) })} />
        <span className={hint}>{t('windows.look.alphaHint')}</span>
      </label>
      {shown.clamped && <p className="text-[10px] text-amber-300">{t('windows.look.raised', { pct: pct(shown.alpha), ratio: shown.ratio })}</p>}
      <div className="space-y-1">
        <div className="pz-body text-[11px] text-slate-300">{t('windows.look.picture')}</div>
        <p className={hint}>{t('windows.look.pictureHint')}</p>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" onClick={() => void pick()}>
            <ImageIcon className="w-3.5 h-3.5 inline -mt-0.5 mr-1" aria-hidden="true" />
            {look.image ? t('nav.custom.pictureChange') : t('nav.custom.picturePick')}
          </Button>
          {look.image && (
            <Button tone="danger" size="sm" kind="quiet" onClick={() => void dropImage()}>
              <Trash2 className="w-3.5 h-3.5 inline -mt-0.5 mr-1" aria-hidden="true" />
              {t('nav.custom.pictureRemove')}
            </Button>
          )}
        </div>
        {folder && (
          <p className="pz-quiet text-[10px] text-slate-500 break-all select-text">
            {look.image ? t('nav.custom.pictureKept', { path: tileImagePath(folder, look.image) }) : t('nav.custom.pictureWhere', { path: folder })}
          </p>
        )}
        {error && <p className="text-[10px] text-red-300 select-text">{error}</p>}
        {look.image && (
          <label className={label}>
            {t('windows.look.dim', { pct: look.dim ?? DEFAULT_DIM })}
            <input type="range" min={DIM_RANGE[0]} max={DIM_RANGE[1]} step={5} value={look.dim ?? DEFAULT_DIM} onChange={(e) => save({ ...look, dim: Number(e.target.value) })} />
          </label>
        )}
      </div>
    </div>
  );
};
