import type { ActiveTab } from '../../types';

export interface GoToRequest {
  screen?: ActiveTab;
  sub?: string;
  target?: string | (() => HTMLElement | null);
  open?: () => void;
  place?: string;
  timeoutMs?: number;
  quiet?: boolean;
}

export interface GoToEnv {
  switchTo: (screen: ActiveTab | undefined, sub: string | undefined) => void;
  find: (id: string) => HTMLElement | null;
  findHidden: (id: string) => HTMLElement | null;
  mount?: (id: string) => void;
  flash: (el: HTMLElement) => void;
  notFound: (req: GoToRequest) => void;
  reduced: () => boolean;
  wait: (ms: number) => Promise<void>;
}

export const GOTO_TIMEOUT = 2500;
export const GOTO_STEP = 50;

export const openFolds = (el: HTMLElement): boolean => {
  let opened = false;
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p.tagName === 'DETAILS' && !(p as HTMLDetailsElement).open) {
      (p as HTMLDetailsElement).open = true;
      opened = true;
    }
  }
  return opened;
};

export const makeFocusable = (el: HTMLElement) => {
  if (el.tabIndex < 0 && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
};

export const revealWith = (el: HTMLElement, env: Pick<GoToEnv, 'flash' | 'reduced'>): HTMLElement => {
  el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: env.reduced() ? 'auto' : 'smooth' });
  env.flash(el);
  makeFocusable(el);
  el.focus({ preventScroll: true });
  return el;
};

let latest = 0;

export const runGoTo = async (req: GoToRequest, env: GoToEnv): Promise<HTMLElement | null> => {
  const mine = ++latest;
  if (req.screen || req.sub) env.switchTo(req.screen, req.sub);
  const target = req.target;
  if (!target) return null;
  const id = typeof target === 'string' ? target : null;
  const look = typeof target === 'function' ? target : () => env.find(target);
  const limit = req.timeoutMs ?? GOTO_TIMEOUT;
  let opened = false;
  for (let spent = 0; ; spent += GOTO_STEP) {
    if (mine !== latest) return null;
    const el = look();
    if (el) return revealWith(el, env);
    if (!opened && req.open) {
      opened = true;
      req.open();
    }
    if (id) env.mount?.(id);
    const hidden = id ? env.findHidden(id) : null;
    if (hidden) openFolds(hidden);
    if (spent >= limit) break;
    await env.wait(GOTO_STEP);
  }
  if (mine === latest && !req.quiet) env.notFound(req);
  return null;
};
