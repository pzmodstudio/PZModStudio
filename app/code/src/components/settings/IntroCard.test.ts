import { createElement } from 'react';
import { expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { IntroPreview } from './IntroCard';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key:string) => key }) }));

it.each(['audio', 'video'] as const)('keeps %s preview playback and position without native volume', kind => {
  const html = renderToStaticMarkup(createElement(IntroPreview, {kind, src:"/preview", muted:false, volume:30, onError:()=>undefined}));
  expect(html).toContain('<'+kind);
  expect(html).not.toContain(' controls');
  expect(html).toContain('music.play');
  expect(html).toContain('0:00 / 0:00');
  expect(html.match(/type="range"/g)).toHaveLength(1);
});
