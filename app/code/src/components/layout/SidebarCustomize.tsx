import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Activity, Archive, Backpack, Bell, Bookmark, Car, Code2, Compass, Crosshair, Download, Flame, Folder, Gamepad2, GitCompare, Globe, Hammer,
  HeartPulse, House, ImageIcon, Layers, PanelBottom, PanelLeft, ListOrdered, Map as MapIcon, Newspaper, Package, Puzzle, Server, Shield, Skull, Tent, Trash2, Wrench, X, Zap,
} from 'lucide-react';
import { MODULE_COLORS, MODULE_ICONS, ModuleColor, ModuleIcon, ModuleLook, TILE_SIZES, tileImagePath, tileSize } from '../../utils/sidebarModules';
import { isInBar, tileSizeShowsFor, useColumnLayout } from '../../services/columnLayout';
import { TauriService } from '../../services/tauri';
import { ScreenLookFields } from './ScreenLookFields';

export const MODULE_ICON_COMPONENTS: Record<ModuleIcon, React.ElementType> = {
  House, Layers, Archive, Activity, ListOrdered, Newspaper, HeartPulse, Globe, Download, Map: MapIcon, GitCompare, Code2, Server, Gamepad2,
  Wrench, Package, Folder, Zap, Shield, Bookmark, Compass, Flame, Puzzle, Hammer, Bell, Skull, Tent, Crosshair, Car, Backpack,
};

/** Where the panel opens: its top and left, or (from the bottom bar) the line its lower edge sits on. */
export interface PickerPlace {
  top: number;
  left: number;
  above?: number;
}

/**
 * Icon, colour, picture, size and count of one module, beside it; Escape or a click outside closes it.
 * It follows the column while it is open: the view, the width and where the module lives (column or
 * bar) are read live, so widening the column or switching its view changes what the size part says.
 */
export const ModuleLookPicker: React.FC<{
  id: string;
  name: string;
  look: ModuleLook;
  /** The module can show a count. */
  counts: boolean;
  top: number;
  left: number;
  /** Opened from the bottom bar: its lower edge sits here. */
  above?: number;
  /** Opened beside the module: where it goes now, asked again when the column changes (null: it stays). */
  follow?: () => PickerPlace | null;
  /** The button that moves it to the other place, shown while both the column and the bar are on. */
  onMove?: () => void;
  onChange: (look: ModuleLook) => void;
  /** `back`: focus returns to the module (Escape, the close button). */
  onClose: (back?: boolean) => void;
}> = ({ id, name, look, counts, top, left, above, follow, onMove, onChange, onClose }) => {
  const { t } = useTranslation();
  const panel = useRef<HTMLDivElement>(null);
  const column = useColumnLayout();
  const view = column.view;
  const inBar = isInBar(column, id);
  const split = column.column && column.bar;
  const [y, setY] = useState(top);
  const [x, setX] = useState(left);
  const [folder, setFolder] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const followRef = useRef(follow);
  followRef.current = follow;
  useLayoutEffect(() => {
    const at = followRef.current?.() ?? { top, left, above };
    const h = panel.current?.offsetHeight ?? 300;
    setY(Math.max(8, at.above !== undefined ? at.above - h : Math.min(at.top, window.innerHeight - h - 8)));
    setX(at.left);
  }, [top, left, above, look, folder, error, column.width, column.view, column.cols, column.shape, column.barPosition, inBar]);
  useEffect(() => {
    void TauriService.moduleTilesFolder().then(setFolder);
  }, []);
  const pickImage = async () => {
    setError(null);
    const file = await TauriService.pickOpenFile(t('appearance.pickFilter'), 'png,jpg,jpeg,webp,gif');
    if (!file) return;
    try {
      const kept = await TauriService.moduleTileSet(id, file);
      onChange({ ...look, image: kept, imageAt: Date.now() });
    } catch (e) {
      setError(t('appearance.pickError', { error: String(e) }));
    }
  };
  const dropImage = async () => {
    await TauriService.moduleTileClear(id);
    onChange({ ...look, image: undefined, imageAt: undefined });
  };
  const sizeView = view === 'banner' ? 'banner' : 'grid';
  const size = tileSize(look, sizeView);
  // Only the column's Grid and Banner views draw tiles: elsewhere the size is only said, not offered.
  const sizeShows = tileSizeShowsFor(column, id);

  useEffect(() => {
    panel.current?.querySelector<HTMLElement>('[aria-pressed="true"], button')?.focus();
    const onDown = (e: MouseEvent) => {
      if (!panel.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose(true);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [onClose]);

  const cell = 'flex items-center justify-center cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500';
  const tone = look.color ? MODULE_COLORS[look.color] : null;
  return (
    <div
      ref={panel}
      role="dialog"
      aria-label={t('nav.custom.pickerTitle', { module: name })}
      style={{ top: y, left: Math.min(x, window.innerWidth - 296) }}
      className="pz-menu pz-float fixed z-[96] w-72 max-h-[calc(100vh-16px)] overflow-y-auto p-3 space-y-3 bg-slate-900 border border-slate-700 shadow-2xl text-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="font-bold text-slate-200 truncate">{t('nav.custom.pickerTitle', { module: name })}</div>
        <button data-tone="neutral" type="button" onClick={() => onClose(true)} aria-label={t('nav.custom.close')} className={`pz-btn pz-btn-icon ${cell} w-6 h-6 text-slate-400 hover:text-slate-100`}>
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
      <div>
        <div className="pz-label pb-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">{t('nav.custom.icon')}</div>
        <div className="grid grid-cols-6 gap-1 justify-items-center">
          {MODULE_ICONS.map((key, n) => {
            const Icon = MODULE_ICON_COMPONENTS[key];
            const on = look.icon === key;
            return (
              <button data-tone="look"
                key={key}
                type="button"
                aria-pressed={on}
                aria-label={t('nav.custom.iconN', { n: n + 1 })}
                onClick={() => onChange({ ...look, icon: key })}
                className={`pz-btn pz-btn-icon ${cell} w-7 h-7 ${on ? 'bg-emerald-900/70 ring-1 ring-emerald-500' : 'hover:bg-slate-800'} ${tone ? tone.icon : 'text-slate-300'}`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <div className="pz-label pb-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">{t('nav.custom.colour')}</div>
        <div className="flex flex-wrap gap-1">
          {([undefined, ...Object.keys(MODULE_COLORS)] as (ModuleColor | undefined)[]).map((c) => {
            const on = look.color === c;
            return (
              <button
                key={c ?? 'none'}
                type="button"
                aria-pressed={on}
                aria-label={t(`nav.custom.colors.${c ?? 'none'}`)}
                title={t(`nav.custom.colors.${c ?? 'none'}`)}
                onClick={() => onChange({ ...look, color: c })}
                className={`${cell} w-6 h-6 rounded-full border ${on ? 'ring-2 ring-emerald-400 border-transparent' : 'border-slate-700'}`}
              >
                <span className={`block w-4 h-4 rounded-full ${c ? MODULE_COLORS[c].swatch : 'bg-slate-900 border border-dashed border-slate-500'}`} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <div className="pz-label pb-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">{t('nav.custom.picture')}</div>
        <div className="flex flex-wrap gap-1">
          <button data-tone="look" type="button" onClick={() => void pickImage()} className={`pz-btn ${cell} gap-1 px-2 py-1 rounded-md border border-slate-700 text-slate-200 hover:bg-slate-800`}>
            <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" /> {look.image ? t('nav.custom.pictureChange') : t('nav.custom.picturePick')}
          </button>
          {look.image && (
            <button data-tone="danger" type="button" onClick={() => void dropImage()} className={`pz-btn ${cell} gap-1 px-2 py-1 rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800`}>
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> {t('nav.custom.pictureRemove')}
            </button>
          )}
        </div>
        {folder && (
          <p className="pz-quiet mt-1 text-[10px] text-slate-500 break-all select-text">
            {t(look.image ? 'nav.custom.pictureKept' : 'nav.custom.pictureWhere', { path: look.image ? tileImagePath(folder, look.image) : folder })}
          </p>
        )}
        {error && <p className="mt-1 text-[10px] text-red-300 select-text">{error}</p>}
      </div>
      <div>
        <div className="pz-label pb-1 text-[10px] font-bold text-slate-500 uppercase tracking-wider font-mono">{t('nav.custom.size')}</div>
        {sizeShows ? (
          <>
            <div role="radiogroup" aria-label={t('nav.custom.size')} className="grid grid-cols-3 gap-1">
              {TILE_SIZES.map((k) => (
                <button data-tone="look"
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={size === k}
                  onClick={() => onChange({ ...look, size: k })}
                  title={t(`nav.custom.sizes.${sizeView}.${k}`)}
                  className={`pz-btn ${cell} px-1 py-1 rounded-md border text-[11px] ${size === k ? 'border-emerald-500 bg-emerald-900/50 text-emerald-100' : 'border-slate-700 text-slate-300 hover:bg-slate-800'}`}
                >
                  {t(`nav.custom.sizeNames.${k}`)}
                </button>
              ))}
            </div>
            <p className="pz-quiet mt-1 text-[10px] text-slate-500">{t(`nav.custom.sizes.${sizeView}.${size}`)}</p>
          </>
        ) : (
          <p className="pz-quiet text-[10px] text-slate-500">{t('nav.custom.sizeOnlyTiles')}</p>
        )}
      </div>
      {counts && (
        <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
          <input type="checkbox" checked={look.badge !== false} onChange={(e) => onChange({ ...look, badge: e.target.checked ? undefined : false })} className="accent-emerald-500" />
          {t('nav.custom.showCount')}
        </label>
      )}
      {split && onMove && (
        <button data-tone="look" type="button" onClick={onMove} className={`pz-btn ${cell} w-full gap-1.5 px-2 py-1.5 rounded-md border border-slate-700 text-slate-200 hover:bg-slate-800`}>
          {inBar ? <PanelLeft className="w-3.5 h-3.5" aria-hidden="true" /> : <PanelBottom className="w-3.5 h-3.5" aria-hidden="true" />}
          {t(inBar ? 'nav.custom.toColumn' : 'nav.custom.toBar')}
        </button>
      )}
      <ScreenLookFields id={id} look={look.screen} onChange={(screen) => onChange({ ...look, screen })} />
      <button data-tone="neutral"
        type="button"
        onClick={() => {
          if (look.image) void TauriService.moduleTileClear(id);
          if (look.screen?.image) void TauriService.lookImageClear('screens', id);
          onChange({});
        }}
        disabled={Object.keys(look).length === 0}
        className="pz-btn w-full px-2 py-1.5 rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-default cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        {t('nav.custom.lookReset')}
      </button>
    </div>
  );
};
