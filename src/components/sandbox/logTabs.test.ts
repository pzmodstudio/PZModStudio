import { describe, expect, it } from 'vitest';
import { LIVE_TABS, inDataFolder } from './logTabs';

describe('the pre-release tab', () => {
  it('is a live tab of its own', () => {
    expect(LIVE_TABS).toContain('live_prerelease');
  });
  it('follows only the game run with the pre-release data folder', () => {
    const log = 'C:\\Users\\p\\Zomboid_prerelease\\console.txt';
    expect(inDataFolder('C:/Users/p/Zomboid_prerelease/', log)).toBe(true);
    expect(inDataFolder('C:\\Users\\p\\Zomboid', log)).toBe(false);
    expect(inDataFolder('C:\\Users\\p\\Zomboid_prerelease', null)).toBe(false);
  });
});
