import { expect, it } from 'vitest';
import { steamCooldown, steamDelay } from './useSteamWait';

it('distinguishes Steam refusals and local pacing without treating every failure as a missing key', () => {
  expect(steamDelay('Steam is limiting requests; try again in 150 seconds (429).')).toEqual({kind: 'limited', seconds: 150});
  expect(steamDelay('Steam is unavailable; try again in 12 seconds (503).')).toEqual({kind: 'offline', seconds: 12});
  expect(steamDelay('Steam refused (403); wait 30 minutes.')).toEqual({kind: 'blocked', seconds: 1800});
  expect(steamDelay('The Studio is pacing its Steam requests; try again in 8 seconds.')).toEqual({kind: 'paced', seconds: 8});
  expect(steamDelay('key rejected')).toBeNull();
});

it('keeps the original deadline across tabs without authorizing another automatic read', () => {
  const cooldown = steamCooldown();
  expect(cooldown.record('Steam (429) 15 seconds', true, 1000)?.auto).toBe(true);
  expect(cooldown.resume(8000)).toEqual({ kind: 'limited', until: 16000, auto: false });
  expect(cooldown.resume(16000)).toBeNull();
  expect(cooldown.record('Steam (403) 30 seconds', true, 17000)?.auto).toBe(false);
});
