import { invoke } from '@tauri-apps/api/core';
import { FONT_FILE_RE } from './textKinds';

/**
 * The DOM side of the text kinds: one <style> with the rules of the kinds the player changed, and
 * the player's own font files (media folder `fonts`, read as data: URLs: the CSP's font-src allows
 * data:) loaded once and kept for the session.
 */
const STYLE_ID = 'pz-text-kinds';
const urls: Record<string, string> = {};
const asked = new Set<string>();

export const loadedFontUrls = (): Record<string, string> => urls;

/** A font file's data URL is known now (after the player added it): no second fetch. */
export const rememberFontUrl = (name: string, dataUrl: string) => {
  if (FONT_FILE_RE.test(name) && dataUrl.startsWith('data:font/')) urls[name] = dataUrl;
};

export const applyTextKindsCss = (css: string, files: string[], again: () => void) => {
  if (typeof document === 'undefined') return;
  let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!css) {
    el?.remove();
  } else {
    if (!el) {
      el = document.createElement('style');
      el.id = STYLE_ID;
      // After the app's own sheets and a kit's (both in <head>): unlayered and !important anyway.
      document.head.appendChild(el);
    }
    if (el.textContent !== css) el.textContent = css;
  }
  const missing = files.filter((f) => !urls[f] && !asked.has(f) && FONT_FILE_RE.test(f));
  if (!missing.length || !('__TAURI_INTERNALS__' in window)) return;
  missing.forEach((f) => asked.add(f));
  void Promise.all(
    missing.map((name) =>
      invoke<string>('media_data_url_cmd', { kind: 'fonts', name })
        .then((u) => rememberFontUrl(name, u))
        .catch(() => undefined),
    ),
  ).then(() => {
    if (missing.some((f) => urls[f])) again();
  });
};
