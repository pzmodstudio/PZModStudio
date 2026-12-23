import React, { useEffect, useState } from 'react';
import { ArrowDownToLine, ArrowUpToLine, Eye, EyeOff, Heart, Images, Loader2, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ModInfo, WorkshopItemDetails } from '../../types';
import { TauriService } from '../../services/tauri';
import { Comments, Description, Gallery } from '../browse/ModDetail';
import { formatCount, formatUnixDate } from '../browse/common';
import { formatBytes } from '../../utils/bytes';

interface ModWorkshopPageProps {
  /** The inspector's tab: the page, or its comment thread. */
  view: 'page' | 'comments';
  workshopId: string;
  mods: ModInfo[];
  /** The mod.info description, shown when Steam does not answer. */
  fallback?: string;
  onJumpToMod: (modId: string) => void;
  onOpenInBrowser?: (workshopId: string) => void;
}

/** Where the pictures go on the page: the player's choice, kept on this PC. */
type GalleryPlace = 'top' | 'bottom' | 'hidden';
const GALLERY_KEY = 'pzms_workshop_gallery';
const readGalleryPlace = (): GalleryPlace => {
  try {
    const v = localStorage.getItem(GALLERY_KEY);
    return v === 'bottom' || v === 'hidden' ? v : 'top';
  } catch {
    return 'top';
  }
};

/**
 * The selected mod's Workshop page inside the Mod List, so its page need not be opened: pictures
 * and videos, the numbers (subscribers, favourites, size, dates), categories, required items (an
 * installed one jumps to its row) and the description with "Translate"; or, on the Comments tab,
 * the comment thread. Steam is asked through the same cached calls as Explore Mods.
 */
export const ModWorkshopPage: React.FC<ModWorkshopPageProps> = ({ view, workshopId, mods, fallback, onJumpToMod, onOpenInBrowser }) => {
  const { t } = useTranslation();
  const [data, setData] = useState<WorkshopItemDetails | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [galleryPlace, setGalleryPlaceState] = useState<GalleryPlace>(readGalleryPlace);
  const setGalleryPlace = (p: GalleryPlace) => {
    setGalleryPlaceState(p);
    try {
      localStorage.setItem(GALLERY_KEY, p);
    } catch {
      /* not kept: the choice lasts this session */
    }
  };
  useEffect(() => {
    let cancelled = false;
    setData(null);
    setState('loading');
    TauriService.workshopItemDetails(workshopId)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setState('ready');
      })
      .catch(() => !cancelled && setState('failed'));
    return () => {
      cancelled = true;
    };
  }, [workshopId]);

  const item = data?.item;
  const images = [...(item?.preview_url ? [item.preview_url] : []), ...(data?.screenshots ?? [])];
  const categories = item?.tags.filter((tag) => !/^Build \d+$/.test(tag)) ?? [];
  const installedOf = (id: string) => mods.find((m) => m.workshop_id === id);
  const stat = (label: string, value: React.ReactNode) =>
    value ? (
      <div className="pz-card flex flex-col gap-0.5 px-2.5 py-1.5 bg-surface-deep/60 border border-line-soft min-w-0">
        <span className="pz-label text-[10px] uppercase tracking-wider text-ink-5">{label}</span>
        <span className="pz-body text-[12px] text-ink-2 truncate">{value}</span>
      </div>
    ) : null;

  const pictureCount = images.length + (data?.videos.length ?? 0);
  const galleryButton = (onClick: () => void, Icon: typeof Eye, label: string) => (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-line-strong text-[10.5px] text-ink-3 hover:text-white hover:border-line-top cursor-pointer transition"
    >
      <Icon className="w-3 h-3" />
      {label}
    </button>
  );
  // The pictures with a bar to hide them or move them under the description.
  const gallery =
    pictureCount > 0 ? (
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="pz-label flex items-center gap-1 text-[10px] uppercase tracking-wider font-bold text-ink-4 mr-auto">
            <Images className="w-3 h-3" />
            {t('inspector.workshop.pictures', { count: pictureCount })}
          </span>
          {galleryPlace !== 'hidden' &&
            (galleryPlace === 'top'
              ? galleryButton(() => setGalleryPlace('bottom'), ArrowDownToLine, t('inspector.workshop.picturesBelow'))
              : galleryButton(() => setGalleryPlace('top'), ArrowUpToLine, t('inspector.workshop.picturesAbove')))}
          {galleryPlace === 'hidden'
            ? galleryButton(() => setGalleryPlace('top'), Eye, t('inspector.workshop.picturesShow'))
            : galleryButton(() => setGalleryPlace('hidden'), EyeOff, t('inspector.workshop.picturesHide'))}
        </div>
        {galleryPlace !== 'hidden' && <Gallery images={images} videos={data?.videos} />}
      </div>
    ) : null;

  return (
    <div className="flex flex-col gap-3">
      {view === 'comments' ? (
        <Comments key={workshopId} id={workshopId} />
      ) : (
        <>
          {state === 'loading' && (
            <span className="pz-quiet flex items-center gap-1.5 text-[11px] text-ink-5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> {t('browse.detail.loadingWorkshop')}
            </span>
          )}
          {state === 'failed' && <p className="text-[11px] text-warn-300/90">{t('inspector.workshop.failed')}</p>}
          {galleryPlace !== 'bottom' && gallery}
          {item && (
            <div className="grid grid-cols-3 gap-1.5">
              {stat(t('browse.detail.subscribers'), <span className="inline-flex items-center gap-1"><Users className="w-3 h-3" />{formatCount(item.subscriptions)}</span>)}
              {stat(t('browse.detail.favorites'), <span className="inline-flex items-center gap-1"><Heart className="w-3 h-3" />{formatCount(item.favorited)}</span>)}
              {stat(t('browse.detail.size'), item.file_size > 0 ? formatBytes(item.file_size) : '')}
              {stat(t('browse.detail.created'), formatUnixDate(data?.time_created))}
              {stat(t('browse.detail.updated'), formatUnixDate(item.time_updated))}
              {stat(t('inspector.workshop.author'), data?.author)}
            </div>
          )}
          {categories.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {categories.map((c) => (
                <span key={c} className="text-[10.5px] px-1.5 py-0.5 rounded border border-line-strong text-ink-3">{c}</span>
              ))}
            </div>
          )}
          {data && data.required_items.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="pz-label text-[10px] uppercase tracking-wider font-bold text-ink-5">{t('inspector.workshop.required', { count: data.required_items.length })}</span>
              <div className="flex flex-wrap gap-1">
                {data.required_items.map((r) => {
                  const have = installedOf(r.workshop_id);
                  return (
                    <button data-tone="neutral"
                      key={r.workshop_id}
                      type="button"
                      onClick={() => (have ? onJumpToMod(have.mod_id) : onOpenInBrowser?.(r.workshop_id))}
                      title={have ? t('inspector.workshop.requiredHave') : t('inspector.workshop.requiredMissing')}
                      className={`pz-btn flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] cursor-pointer transition ${
                        have ? 'border-good-800 text-good-200 bg-good-950/40 hover:border-good-500' : 'border-warn-700 text-warn-200 bg-warn-950/40 hover:border-warn'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${have ? 'bg-good' : 'bg-warn'}`} />
                      {r.title || r.workshop_id}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {(data?.description || state !== 'loading') && (
            <div className="text-xs">
              <Description source={data?.description} fallback={fallback || item?.summary} title={item?.title} />
            </div>
          )}
          {galleryPlace === 'bottom' && gallery}
        </>
      )}
    </div>
  );
};
