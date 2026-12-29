import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import type { HealthIssue } from '../../types';
import { FindingGroups } from './FindingGroups';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'es' }, t: (key: string) => key }) }));

it('counts collapsed cards separately from their cases without hiding any cases', () => {
  const handled = Array.from({ length: 24 }, (_, n) => ({ code: 'compatible_copy', mod_id: String(n) }) as HealthIssue);
  for (const folded of [true, false]) {
    const html = renderToStaticMarkup(createElement(FindingGroups, {
      scope: 'home',
      data: { groups: { doNow: [], yourCall: [], goodToKnow: [], handled }, waits: [], shown: handled },
      countRows: () => 5,
      renderItems: (items) => items.map((item) => createElement('div', { key: item.mod_id }, 'row-' + item.mod_id)),
      isFolded: () => folded,
      onToggle: () => undefined,
    }));
    expect(html).toContain('Tarjetas 5 · Casos 24');
    expect(html.includes('row-23')).toBe(!folded);
  }
});
