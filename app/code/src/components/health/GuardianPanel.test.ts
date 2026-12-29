import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { describe, it, expect } from 'vitest';
import { GuardianPanel, guardianSummary, type GuardianReview, type GuardianRow } from './GuardianPanel';
import { guardianWords } from './GuardianWords';

const row: GuardianRow = {
  id: 'library', name: 'Library', kind: 'jar', file: 'library.jar', chain: ['weather', 'library'],
  state: 'changed', hash: '123abc', previous: '456abc',
};
const review: GuardianReview = {
  profile_id: 'one', baseline: 1736000000, complete: true, fingerprint: 'review', rows: [row],
};
async function panel(initial: GuardianReview, lang='en') {
  const i18n = createInstance();
  await i18n.init({lng:lang, fallbackLng:false, resources: {}});
  return renderToStaticMarkup(createElement(I18nextProvider, { i18n }, createElement(GuardianPanel, {
    profileId:'one', userZomboidDir:'test', mods:['weather'], initial,
  })));
}

describe('Studio Guardian', () => {
  for (const lang of ['en','es','pt-BR','de','fr','ru','zh-CN']) {
    it('shows evidence and scope in ' + lang, async () => {
      const words = guardianWords(lang);
      const html = await panel(review, lang);
      for (const token of [words.reference, words.help, words.scope, words.changed, words.differences, words.recheck, words.baseline, 'weather → library', '123abc', '456abc', 'aria-expanded="true"']) {
        expect(html).toContain(token);
      }
      if (lang !== 'en') expect(words.help).not.toBe(guardianWords('en').help);
      expect(html).not.toContain(words.confirm);
    });
  }
  it('does not leak another profile’s inventory', async () => {
    const html = await panel({...review, profile_id:'two'});
    expect(html).not.toContain('library.jar');
    expect(html).not.toContain(guardianWords('en').reference);
  });
  it('distinguishes first review from no change', async () => {
    const w = guardianWords('en');
    const first = await panel({...review, baseline:null, rows:[]});
    expect(first).toContain(w.first);
    expect(first).toContain(w.reference);
    expect(first).not.toContain(w.none);
    const same = await panel({...review, rows:[{...row, state:'same'}]});
    expect(same).toContain(w.none);
    expect(same).not.toContain(w.reference);
  });
  it('counts the changes once, promotes unreadable items and refuses a partial baseline', async () => {
    const states: GuardianRow['state'][] = ['same','initial','new','changed','removed','unreadable'];
    const data = {...review, rows:states.map(state=>({...row,state}))};
    const result = guardianSummary(data);
    expect(result.count).toBe(3);
    expect(result.rows[0].state).toBe('unreadable');
    expect(data.rows[0].state).toBe('same');
    expect(result.canSave).toBe(false);
    const html = await panel({...review, complete:false});
    expect(html).toContain(guardianWords('en').partial);
    expect(html).not.toContain(guardianWords('en').reference);
  });
});
