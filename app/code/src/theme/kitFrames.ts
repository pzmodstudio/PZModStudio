/**
 * A kit's frame never eats the content (theme/kits.css, "A frame never eats the content").
 *
 * A kit draws some roles with a thick frame (Forge's kit.css: a 16px board round a panel, a 22/15px
 * clipboard round a dialog; the app's own kit mapping: --kit-edge round a panel). With the app's
 * border-box sizing that frame would come out of the box's inside, so a column or a dialog that was
 * just wide enough in Glass would cut its words. Here the kit's frame is measured once it is on (a
 * hidden probe per role, with and without the role class) and published on <html> as
 * --pz-<role>-frame-x / --pz-<role>-frame-y: how much wider / taller than the Studio's own the kit
 * made that role's border and padding. kits.css adds those to the outer size of the roles with a set
 * size (the module column, the top bar, dialogs and boxes with a max width), so they grow by the
 * frame and keep the inside the player had. Without a kit the variables are not set (0px).
 */

/** The framed roles measured, each with the Studio's own border/padding classes (its look without a kit). */
export const FRAMED_ROLES: Record<string, string> = {
  side: 'border-r p-3',
  top: 'border-b',
  bar: '',
  panel: 'border',
  card: 'border',
  dialog: 'border',
};

export interface Edges {
  t: number;
  r: number;
  b: number;
  l: number;
}

const px = (v: number) => (Number.isFinite(v) && v > 0 ? v : 0);

/**
 * How much the kit's frame takes beyond the Studio's own, across (x: left + right) and down
 * (y: top + bottom). A side the kit made thinner gives nothing back: the box never shrinks under a kit.
 */
export const frameExtra = (kit: Edges, own: Edges): { x: number; y: number } => ({
  x: px(kit.l - own.l) + px(kit.r - own.r),
  y: px(kit.t - own.t) + px(kit.b - own.b),
});

/** The outer width a role with a set inside width takes under a kit: that width plus the kit's extra frame. */
export const framedOuter = (inside: number, extra: number): number => px(inside) + px(extra);

export const frameVar = (role: string, axis: 'x' | 'y') => `--pz-${role}-frame-${axis}`;

const edgesOf = (el: Element): Edges => {
  const s = getComputedStyle(el);
  const n = (v: string) => parseFloat(v) || 0;
  return {
    t: n(s.borderTopWidth) + n(s.paddingTop),
    r: n(s.borderRightWidth) + n(s.paddingRight),
    b: n(s.borderBottomWidth) + n(s.paddingBottom),
    l: n(s.borderLeftWidth) + n(s.paddingLeft),
  };
};

const setVars = new Set<string>();

/** Takes the measured frames off <html> (no kit: every role keeps its Glass size). */
export const clearKitFrames = (root: HTMLElement) => {
  for (const k of setVars) root.style.removeProperty(k);
  setVars.clear();
};

/** Measures the kit's frame on each framed role and puts the extras on <html>. Call once the kit is ready. */
export const measureKitFrames = (root: HTMLElement) => {
  if (typeof document === 'undefined' || !document.body) return;
  clearKitFrames(root);
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:absolute;left:-10000px;top:0;width:400px;visibility:hidden;pointer-events:none;contain:layout style';
  document.body.appendChild(host);
  try {
    for (const [role, own] of Object.entries(FRAMED_ROLES)) {
      const plain = document.createElement('div');
      plain.className = own;
      const framed = document.createElement('div');
      framed.className = `pz-${role} ${own}`.trim();
      host.append(plain, framed);
      const extra = frameExtra(edgesOf(framed), edgesOf(plain));
      for (const axis of ['x', 'y'] as const) {
        const k = frameVar(role, axis);
        root.style.setProperty(k, `${extra[axis]}px`);
        setVars.add(k);
      }
    }
  } finally {
    host.remove();
  }
};

let watcher: MutationObserver | null = null;
/**
 * Measures now and again whenever something that changes a frame's width changes on <html> (fewer
 * effects draws a 2px edge instead of the art); stops when the kit goes.
 */
export const watchKitFrames = (root: HTMLElement) => {
  measureKitFrames(root);
  if (watcher || typeof MutationObserver === 'undefined') return;
  watcher = new MutationObserver(() => {
    if (root.hasAttribute('data-kit-ready')) measureKitFrames(root);
  });
  watcher.observe(root, { attributes: true, attributeFilter: ['data-effects', 'data-paper', 'data-kit-roles'] });
};

export const unwatchKitFrames = (root: HTMLElement) => {
  watcher?.disconnect();
  watcher = null;
  clearKitFrames(root);
};
