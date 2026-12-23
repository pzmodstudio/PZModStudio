import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import i18next from 'i18next';
import { wikiImageUrl } from './wikiImages';

export const WikiFigure: React.FC<{ id: string; alt: string; caption: string; children?: React.ReactNode }> = ({ id, alt, caption, children }) => {
  const [big, setBig] = useState(false);
  const url = wikiImageUrl(id, i18next.language);
  useEffect(() => {
    if (!big) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setBig(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [big]);
  if (!url) return null;
  return (
    <figure className="pz-wiki-figure">
      <img src={url} alt={alt} loading="lazy" decoding="async" onClick={() => setBig(true)} className="cursor-zoom-in" />
      {caption && <figcaption>{children ?? caption}</figcaption>}
      {big &&
        createPortal(
          <div className="pz-wiki-lightbox" role="dialog" aria-label={alt} onClick={() => setBig(false)}>
            <img src={url} alt={alt} />
          </div>,
          document.body
        )}
    </figure>
  );
};
