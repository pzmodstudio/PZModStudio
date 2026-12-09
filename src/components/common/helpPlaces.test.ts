import { describe, expect, it } from 'vitest';
import { helpPlace } from './helpPlaces';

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
