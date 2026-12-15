import React, { useEffect, useState } from 'react';
import { KIT_EVENT, KitState, currentKit, loadKitManifest } from './kitLoader';
import { KitManifest, TAB_KIT_ICON, kitIconId } from './kits';

/** The kits shipped with the app (public/kits/manifest.json); null while it is read. */
export function useKitManifest(): KitManifest | null {
  const [m, setM] = useState<KitManifest | null>(null);
  useEffect(() => {
    let live = true;
    void loadKitManifest().then((x) => live && setM(x));
    return () => {
      live = false;
    };
  }, []);
  return m;
}

/** The kit drawn now, kept in step with the loader. */
export function useKit(): KitState {
  const [kit, setKit] = useState<KitState>(currentKit);
  useEffect(() => {
    const on = (e: Event) => setKit((e as CustomEvent<KitState>).detail);
    window.addEventListener(KIT_EVENT, on);
    setKit(currentKit());
    return () => window.removeEventListener(KIT_EVENT, on);
  }, []);
  return kit;
}

export type KitFrameKind = 'panel' | 'card' | 'dialog';

type KitFrameProps = React.HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'section' | 'article' | 'aside';
  kind?: KitFrameKind;
};

/**
 * A panel, card or dialog drawn with the kit's frame when a kit look is on: the kit's 9-slice
 * border (its baked frame-border), its material under the content, its heading colour. The classes
 * are always there; theme/kits.css only draws them under `html[data-kit-ready]`, so without a kit
 * (or while it loads, or when the webview cannot draw it) the element looks exactly as before.
 */
export const KitFrame = React.forwardRef<HTMLElement, KitFrameProps>(({ as: Tag = 'div', kind = 'panel', className = '', ...rest }, ref) => (
  <Tag ref={ref as React.Ref<HTMLDivElement>} data-menu-subject={kind === 'dialog' ? undefined : kind} {...rest} className={`pz-kit-frame pz-kit-frame-${kind} ${className}`} />
));
KitFrame.displayName = 'KitFrame';

/**
 * An icon from the kit's sprite when the kit draws one of that name, else the fallback (Lucide).
 * `name` is the Forge icon name (hub, modlist, settings...) or a screen id (HOME, MOD_LIST...).
 */
export const KitIcon: React.FC<{ name: string | undefined; fallback: React.ReactNode; className?: string }> = ({ name, fallback, className = 'w-5 h-5' }) => {
  const kit = useKit();
  const id = kit.icons ? kitIconId(kit.theme, name && (TAB_KIT_ICON[name] ?? name)) : null;
  if (!id) return <>{fallback}</>;
  return (
    <svg className={`pz-kit-icon ${className}`} aria-hidden="true" focusable="false">
      <use href={`#${id}`} />
    </svg>
  );
};
