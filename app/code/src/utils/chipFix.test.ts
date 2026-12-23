import { describe, expect, it } from 'vitest';
import { chipFix } from './chipFix';
import { HealthFix, HealthIssue, STUDIO_LINK_MOD_ID } from '../types';

const issue = (fixes: HealthFix[], extra: Partial<HealthIssue> = {}) => ({ code: 'incompatible', severity: 'error', message: '', fixes, related: [], ...extra }) as unknown as HealthIssue;
const off = (mod_id: string): HealthFix => ({ action: 'disable_mod', mod_id });

describe('the button on a Mod List chip', () => {
  it('a row to act on offers its first fix; one only worth knowing offers none', () => {
    expect(chipFix(issue([off('A')]), 'act', 'advanced')).toEqual(off('A'));
    expect(chipFix(issue([off('A')]), 'info', 'advanced')).toBeUndefined();
  });
  it('switching off the player\'s own mod is never the chip\'s button', () => {
    expect(chipFix(issue([off('Mine')], { own_mod: true }), 'act', 'advanced')).toBeUndefined();
  });
  it('the Studio Link is skipped, and the next fix leads', () => {
    expect(chipFix(issue([off(STUDIO_LINK_MOD_ID), off('Other')]), 'act', 'advanced')).toEqual(off('Other'));
  });
  it('a fix for a Complete-only screen is not offered in Simple', () => {
    const merge: HealthFix = { action: 'open_in_merger', relative_path: 'media/x.lua' };
    expect(chipFix(issue([merge]), 'recommended', 'simple')).toBeUndefined();
    expect(chipFix(issue([merge]), 'recommended', 'advanced')).toEqual(merge);
  });
});
