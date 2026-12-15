import { type SoundKind } from './soundKinds';
import { playUi, startUiLoop, stopUiLoop, uiSoundStore, warmUiSounds } from './uiSound';

const SEARCH = '[data-object="search"]';
const PAGER = '[data-object="pager"]';
const CONSOLE_TABS = '[data-object="console"] [data-part="tabs"]';
const KEY = '.pz-seg, .pz-btn:not(.pz-btn-primary)';
const SCAN_MS = 150;
const LOOP_CAP_MS = 60000;

const chosen = (el: Element) =>
  el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-current') === 'page';
const choice = (el: Element) => el.hasAttribute('aria-pressed') || el.hasAttribute('aria-selected') || el.hasAttribute('aria-current');

export const keySound = (el: Element): SoundKind => (choice(el) && !chosen(el) ? 'key-select' : 'key-press');

export const clickSound = (target: Element): SoundKind | null => {
  const button = target.closest('button, [role="switch"], [role="tab"]');
  if (!button || button.matches(':disabled')) return null;
  const pager = button.closest(PAGER);
  if (pager) {
    const keys = [...pager.querySelectorAll('button')];
    return button === keys[0] || button === keys[keys.length - 1] ? 'tape' : 'key-press';
  }
  if (button.closest(SEARCH)) return button.matches(KEY) ? keySound(button) : null;
  if (button.closest(CONSOLE_TABS)) return keySound(button);
  if (button.getAttribute('role') === 'switch') return button.getAttribute('aria-checked') === 'true' ? 'toggle-off' : 'toggle-on';
  if (button.getAttribute('role') === 'tab') return chosen(button) ? null : 'tab';
  return null;
};

export const changeSound = (target: Element): SoundKind | null => {
  if (!target.closest(SEARCH)) return null;
  if (target instanceof HTMLSelectElement) return 'lcd-tick';
  if (target instanceof HTMLInputElement && target.type === 'checkbox') return target.checked ? 'slide-on' : 'slide-off';
  return null;
};

let scanning: { el: Element; watch: MutationObserver; cap: number } | null = null;

const endScan = () => {
  if (!scanning) return;
  scanning.watch.disconnect();
  window.clearTimeout(scanning.cap);
  scanning = null;
  stopUiLoop('scan-loop', 30);
};

const startScan = (el: Element) => {
  endScan();
  playUi('scan');
  window.setTimeout(() => {
    if (!el.isConnected || !el.hasAttribute('data-busy')) return;
    const watch = new MutationObserver(() => {
      if (!el.isConnected || !el.hasAttribute('data-busy')) endScan();
    });
    watch.observe(el, { attributes: true, attributeFilter: ['data-busy'] });
    scanning = { el, watch, cap: window.setTimeout(endScan, LOOP_CAP_MS) };
    startUiLoop('scan-loop');
  }, SCAN_MS);
};

let installed = false;

export const installSoundTriggers = (): void => {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  warmUiSounds();
  uiSoundStore.subscribe(warmUiSounds);
  new MutationObserver(warmUiSounds).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-kit'] });
  document.addEventListener(
    'click',
    (e) => {
      const kind = e.target instanceof Element ? clickSound(e.target) : null;
      if (kind) playUi(kind);
    },
    true,
  );
  document.addEventListener(
    'change',
    (e) => {
      const kind = e.target instanceof Element ? changeSound(e.target) : null;
      if (kind) playUi(kind);
    },
    true,
  );
  document.addEventListener(
    'submit',
    (e) => {
      const search = e.target instanceof Element ? e.target.closest(SEARCH) : null;
      if (search) startScan(search);
    },
    true,
  );
  document.addEventListener('visibilitychange', () => document.hidden && endScan());
};
