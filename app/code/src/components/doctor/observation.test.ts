import { describe, expect, it } from 'vitest';
import { observation, symptom } from './observation';

describe('gameplay observations', () => {
  it.each([
    ['java_mod_error', '[VSH] error in VSHOutlineRenderer.drawWorld', 'outline'],
    ['java_mod_error', '[FishingView][java] wider fish spots switched off', 'fishing'],
    ['java_mod_warn', '[ViewpointThrow][warn] 3D effects unavailable', 'throwing'],
    ['java_mod_warn', '[TrueWeathers][warn] snow on players:', 'snow'],
    ['java_mod_warn', '[TrueWeathers][warn] vehicle glass: rain on vehicle glass off', 'glass'],
    ['java_shader_failed', '[Viewpoint] light, somber shader compile failed (light.frag)', 'lighting'],
    ['door_npc', 'IsoDoor.ToggleDoorActual ThumpState', 'door'],
  ])('asks about %s %s only on a client', (code, raw_error, issue) => {
    const card = { code, raw_error };
    expect(observation(card, 'A')).toMatchObject({ kind: 'observation', code: issue, mod_id: 'A', extra: { yes: 'symptom_seen', no: 'symptom_not_seen', unsure: 'not_tested' } });
    expect(symptom({ ...card, log: 'server' })).toBeNull();
    expect(observation({ ...card, log: 'player2' }, 'A')?.key).not.toEqual(observation(card, 'A')?.key);
    expect(symptom({ ...card, code: 'unknown' })).toBeNull();
  });

  it.each(['translator_text', 'java_patch_failed', 'zb_method_missing', 'zb_lua_class_skipped', 'java_mod_warn', 'java_shader_failed', 'door_npc'])('does not ask the player to diagnose %s', (code) => {
    expect(observation({ code, raw_error: '[TrueLighting][warn] scene feed' }, 'X')).toBeNull();
  });
});
