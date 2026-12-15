import React, { useLayoutEffect, useRef } from 'react';
import { useLookImage } from '../../hooks/useLookImage';
import { useSidebarModules } from '../../hooks/useSidebarModules';
import { useLookEnv } from '../../theme/useLookEnv';
import { resolveScreenLook } from '../../utils/screenLook';
import './screenLook.css';

/** The open module's own background and panels, drawn inside its <main>; nothing when it looks as the app. */
export const ScreenBackdrop: React.FC<{ tab: string }> = ({ tab }) => {
  const { state } = useSidebarModules();
  const env = useLookEnv();
  const look = state.looks[tab]?.screen;
  const r = resolveScreenLook(look, env.theme, env.body, env.reduced, env.size);
  const pic = useLookImage('screens', r.layer && 'image' in r.layer ? tab : null, look?.image, look?.imageAt);
  const ref = useRef<HTMLDivElement>(null);
  const sig = JSON.stringify({ ...r.vars, ...r.text });
  const winSig = JSON.stringify(r.dim !== undefined ? { ...r.vars, '--pz-bg-dim': String(r.dim / 100) } : r.vars);

  const on = !!r.layer || sig !== '{}';
  useLayoutEffect(() => {
    const main = ref.current?.parentElement;
    if (!main || !on) return;
    const vars = JSON.parse(sig) as Record<string, string>;
    for (const [k, v] of Object.entries(vars)) main.style.setProperty(k, v);
    main.dataset.screenLook = '1';
    return () => {
      for (const k of Object.keys(vars)) main.style.removeProperty(k);
      delete main.dataset.screenLook;
    };
  }, [sig, on]);
  useLayoutEffect(() => {
    const layer = document.querySelector<HTMLElement>('[data-window-layer]');
    const vars = JSON.parse(winSig) as Record<string, string>;
    if (!layer) return;
    for (const [k, v] of Object.entries(vars)) layer.style.setProperty(k, v);
    return () => {
      for (const k of Object.keys(vars)) layer.style.removeProperty(k);
    };
  }, [winSig]);

  if (!r.layer) return <div ref={ref} hidden />;
  return (
    <div ref={ref} className="pz-screen-bg" aria-hidden="true" style={'color' in r.layer ? { background: r.layer.color } : undefined}>
      {'image' in r.layer && pic && (
        <div className="pz-screen-img" style={{ backgroundImage: `url("${pic}")`, filter: r.layer.blur ? `blur(${r.layer.blur}px)` : undefined, transform: r.layer.blur ? 'scale(1.06)' : undefined }} />
      )}
      {'image' in r.layer && <div className="absolute inset-0" style={{ background: `rgb(0 0 0 / ${r.layer.dim / 100})` }} />}
    </div>
  );
};
