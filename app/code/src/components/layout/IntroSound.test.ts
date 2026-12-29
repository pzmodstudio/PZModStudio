import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { IntroSound } from './IntroSound';

const prefs = vi.hoisted(() => ({ audio: 'run', volume: 38, muted: false }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../../services/intro', () => ({
  introStore: { use: () => prefs },
  introSrc: (_kind: string, name: string) => name === 'legacy' ? undefined : '/splash/run.ogg',
}));

it.each(['run', 'legacy'])('keeps the %s splash free of playback controls', audio => {
  prefs.audio = audio;
  const html = renderToStaticMarkup(createElement(IntroSound, { leaving: false }));
  expect(html).not.toMatch(/<button|<input| controls|38%/);
  if (audio === 'legacy') expect(html).toBe('');
  else expect(html).toContain('<audio');
});
