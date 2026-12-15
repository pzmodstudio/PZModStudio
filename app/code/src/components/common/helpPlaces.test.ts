import { describe, expect, it } from 'vitest';
import { helpPlace, missingHint } from './helpPlaces';

describe('helpPlace', () => {
  it('opens the Settings tab a tab result names, not only the screen', () => {
    expect(helpPlace('settings.tab.look')).toMatchObject({ screen: 'SETTINGS', sub: 'LOOK' });
    expect(helpPlace('settings.tab.app')).toMatchObject({ screen: 'SETTINGS', sub: 'APP' });
    expect(helpPlace('settings.tab.shim')).toMatchObject({ screen: 'SETTINGS', sub: 'POLYFILLS', complete: true });
    expect(helpPlace('settings.tab.mcp')).toMatchObject({ screen: 'SETTINGS', sub: 'MCP', complete: true });
  });
  it('keeps a setting inside its tab', () => {
    expect(helpPlace('settings.look.theme')).toMatchObject({ sub: 'LOOK' });
    expect(helpPlace('settings.app.language')).toMatchObject({ sub: 'APP' });
  });
});

describe('missingHint', () => {
  it('names the screen and its tab when the target is on another screen', () => {
    expect(missingHint(helpPlace('health.tab.security'), 'MOD_LIST', false)).toMatchObject({ key: 'help.spot.onScreen', label: 'nav.health', sub: 'health.tabs.security' });
  });
  it('says a Mod List control may wait under More filters, and opens it', () => {
    expect(missingHint(helpPlace('modlist.autosort'), 'MOD_LIST', false)).toEqual({
      key: 'help.spot.inMenu',
      label: 'modList.fold.more',
      reveal: { screen: 'MOD_LIST', sub: 'moreFilters' },
    });
    // from another screen: only the screen (the fold is said once there)
    expect(missingHint(helpPlace('modlist.undo'), 'HOME', false)).toMatchObject({ key: 'help.spot.onScreen', label: 'nav.modList', reveal: { screen: 'MOD_LIST', sub: undefined } });
  });
  it('knows the Browse and Hub screens', () => {
    expect(missingHint(helpPlace('browse.install'), 'HOME', false)).toMatchObject({ label: 'nav.browse' });
    expect(missingHint(helpPlace('hub.news'), 'BROWSE', false)).toMatchObject({ label: 'simple.nav.home' });
  });
});
