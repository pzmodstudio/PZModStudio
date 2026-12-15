import React, { useLayoutEffect, useRef, useState } from 'react';
import { appArea } from '../../services/windows';
import { AppWin, shownRect } from '../../utils/windows';
import { THUMB_W, thumbSize } from '../../utils/winPeek';
import { KIND_ICON } from './kinds';
import { useWinFrame } from './useWinFrame';

/** Past this many elements a window is shown by its picture or icon, not copied. */
const MAX_NODES = 4000;
const DROP = 'iframe, video, audio, object, embed, script';

const sourceOf = (win: AppWin): HTMLElement | null =>
  win.external ? document.querySelector<HTMLElement>('[data-help-panel]') : document.querySelector<HTMLElement>(`[data-app-window="${win.id}"] [data-win-body]`);

/** The copy must not join the page: no ids, no radio groups, nothing that plays or loads frames. */
const scrub = (copy: HTMLElement) => {
  copy.querySelectorAll(DROP).forEach((n) => n.remove());
  for (const el of [copy, ...Array.from(copy.querySelectorAll<HTMLElement>('*'))]) {
    el.removeAttribute('id');
    el.removeAttribute('data-help-panel');
    el.removeAttribute('autofocus');
    if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement || el instanceof HTMLButtonElement) el.removeAttribute('name');
  }
};

/** Scroll positions follow, so the thumbnail shows what the window shows. */
const copyScroll = (src: HTMLElement, copy: HTMLElement) => {
  const a = [src, ...Array.from(src.querySelectorAll<HTMLElement>('*'))];
  const b = [copy, ...Array.from(copy.querySelectorAll<HTMLElement>('*'))];
  if (a.length !== b.length) return;
  a.forEach((el, i) => {
    if (el.scrollTop || el.scrollLeft) {
      b[i].scrollTop = el.scrollTop;
      b[i].scrollLeft = el.scrollLeft;
    }
  });
};

/** A window's content as a small still picture: a copy of its DOM, scaled down, never live. */
export const WinShot: React.FC<{ win: AppWin; width?: number }> = ({ win, width = THUMB_W }) => {
  const host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const frame = useWinFrame(win);
  const Icon = KIND_ICON[win.kind];

  useLayoutEffect(() => {
    const src = sourceOf(win);
    const el = host.current;
    if (!src || !el || src.getElementsByTagName('*').length > MAX_NODES) return setSize(null);
    const b = win.external ? src.getBoundingClientRect() : null;
    const r = shownRect(win, appArea());
    // An app window's body is its height under the title bar.
    const w = Math.round(b ? b.width : r.w);
    const h = Math.round(b ? b.height : r.h - 36);
    if (!(w > 0) || !(h > 0)) return setSize(null);
    const copy = src.cloneNode(true) as HTMLElement;
    scrub(copy);
    copy.style.height = '100%';
    copy.style.overflow = 'hidden';
    el.replaceChildren(copy);
    setSize({ w, h });
    return () => el.replaceChildren();
    // One still per opening of the preview.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win.id]);
  useLayoutEffect(() => {
    const src = sourceOf(win);
    const copy = host.current?.firstElementChild;
    if (size && src && copy instanceof HTMLElement) copyScroll(src, copy);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size]);

  const t = size ? thumbSize(size.w, size.h, width) : { scale: 1, h: Math.round((90 * width) / THUMB_W) };
  return (
    <span className="pz-peek-thumb relative block overflow-hidden rounded-md" style={{ width, height: t.h }}>
      <div
        ref={host}
        inert
        aria-hidden="true"
        data-surface={frame?.surface}
        className={`pz-win pz-win-shot${frame?.ink ? ' pz-win-ink' : ''}`}
        style={size ? { width: size.w, height: size.h, transform: `scale(${t.scale})`, ...frame?.style, backdropFilter: 'none' } : { display: 'none' }}
      />
      {!size &&
        (win.thumb ? (
          <img src={win.thumb} alt="" className="absolute inset-0 w-full h-full object-cover" draggable={false} />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center">
            <Icon className="pz-win-icon w-7 h-7 opacity-60" aria-hidden="true" />
          </span>
        ))}
    </span>
  );
};
