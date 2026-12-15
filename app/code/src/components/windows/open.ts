import i18next from 'i18next';
import { openWindow } from '../../services/windows';

/** A Workshop page or collection in a window of its own. */
export const openWorkshopWindow = (kind: 'workshop' | 'collection', id: string, title?: string, thumb?: string | null) =>
  openWindow({
    kind,
    target: id,
    title: title || i18next.t(kind === 'workshop' ? 'browse.detail.workshopItem' : 'browse.detail.collection', { id }),
    ...(thumb ? { thumb } : {}),
  });

export const openModWindow = (modId: string, name?: string) => openWindow({ kind: 'mod', target: modId, title: name || modId });

export const openProfileWindow = (profileId: string, name: string) => openWindow({ kind: 'profile', target: profileId, title: name });
