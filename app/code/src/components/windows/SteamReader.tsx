import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TauriService } from '../../services/tauri';
import { readerMedia, steamItemId } from '../../utils/steamReader';
import { openWorkshopWindow } from './open';

export function SteamReader() {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const open = async () => {
    if (busy) return;
    const id = steamItemId(value);
    if (!id) return setFailed(true);
    setBusy(true);
    setFailed(false);
    try {
      const item = (await TauriService.workshopDetails([id])).find(row => row.workshop_id === id);
      if (!item?.found || item.banned || !item.is_project_zomboid) return setFailed(true);
      openWorkshopWindow(item.is_collection ? 'collection' : 'workshop', id, item.title, item.preview_url);
      setValue('');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return <details className="text-xs min-w-0">
    <summary className="hub-link cursor-pointer">{t('steamReader.open')}</summary>
    <div className="flex flex-wrap gap-2 py-2">
      <input aria-label={t('steamReader.placeholder')} className="pz-input pz-field min-w-0 flex-1 px-2" disabled={busy} value={value} placeholder={t('steamReader.placeholder')}
        onChange={e => { setValue(e.target.value); setFailed(false); }} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); void open(); } }} />
      <button type="button" className="hub-link" disabled={busy || !value.trim()} onClick={() => void open()}>{t(busy ? 'hub.news.checking' : 'rights.readInside')}</button>
    </div>
    {failed && <p role="alert">{t('steamReader.error')}</p>}
  </details>;
}

export function NewsMedia({ links }: { links: string[] }) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const [video, setVideo] = useState('');
  const { images, videos } = readerMedia(links);
  if (!images.length && !videos.length) return null;
  return <details className="my-4" onToggle={e => { setVisible(e.currentTarget.open); setVideo(''); }}>
    <summary className="hub-link cursor-pointer">{t('steamReader.media')} · {images.length + videos.length}</summary>
    <p className="pz-quiet">{t('steamReader.privacy')}</p>
    {visible && images.map((image,i) => <img src={image} key={i} loading="lazy" referrerPolicy="no-referrer" alt="" className="my-2 max-w-full rounded" />)}
    {visible && videos.map((id,i) => <button type="button" key={id} className="hub-link mr-4" onClick={() => setVideo(id)}>▶ YouTube {i + 1}</button>)}
    {visible && video && <iframe className="aspect-video w-full" title="YouTube" allowFullScreen src={'https://www.youtube-nocookie.com/embed/' + video} />}
  </details>;
}
