import React, { useEffect, useState } from 'react';
import { TauriService } from '../services/tauri';
import { layersEnabled } from './appearance';
import { useAppearance } from './useAppearance';

/** A data URL as a Blob (the CSP keeps fetch away from data: URLs). */
const dataUrlToBlob = (data: string): Blob => {
  const [head, body] = data.split(',', 2);
  const bytes = atob(body ?? '');
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) out[i] = bytes.charCodeAt(i);
  return new Blob([out], { type: head.slice(5).split(';')[0] });
};

/**
 * The background behind the glass: the dusk gradient, or the player's own picture (blurred and
 * darkened by CSS from the Appearance settings). Shown only by themes that use it.
 */
export const Backdrop: React.FC = () => {
  const [look] = useAppearance();
  const [url, setUrl] = useState<string | null>(null);
  const wanted = layersEnabled(look) && look.bgImage;

  useEffect(() => {
    if (!wanted) return;
    let objectUrl: string | null = null;
    let live = true;
    void (async () => {
      const data = await TauriService.appearanceBackgroundGet();
      if (!data || !live) return;
      objectUrl = URL.createObjectURL(dataUrlToBlob(data));
      setUrl(objectUrl);
    })();
    return () => {
      live = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setUrl(null);
    };
  }, [wanted, look.bgStamp]);

  return (
    <div className="pz-backdrop" aria-hidden="true">
      {wanted && url && <div className="pz-backdrop-img" style={{ backgroundImage: `url(${url})` }} />}
      <div className="pz-backdrop-motion" />
    </div>
  );
};
