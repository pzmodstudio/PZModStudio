import { describe, expect, it } from 'vitest';
import { CardFacts, cardButtons, saysNothingToDo, shimOffer } from './cardActions';
import { switchOffOffered } from '../../utils/healthFix';
import { ModInfo, STUDIO_LINK_MOD_ID } from '../../types';
import { AGENT_MOD_ID } from '../../utils/studioMods';

const mod = (mod_id: string, dependencies: string[] = []): ModInfo => ({ mod_id, name: mod_id, enabled: true, dependencies }) as unknown as ModInfo;

describe('switching off the mod a card blames', () => {
  const mods = [mod('Lib'), mod('Uses', ['Lib']), mod('Night'), mod(STUDIO_LINK_MOD_ID), mod(AGENT_MOD_ID)];
  const exception = { severity: 'EXCEPTION' };
  const at = (id: string) => mods.find((m) => m.mod_id === id);
  it('is offered on a mod nothing on requires', () => {
    expect(switchOffOffered(exception, at('Night'), mods)).toBe(true);
  });
  it('is not offered on a library a switched-on mod requires, the Studio Link, the Claude agent mod, a warning or a mod not found', () => {
    expect(switchOffOffered(exception, at('Lib'), mods)).toBe(false);
    expect(switchOffOffered(exception, at(STUDIO_LINK_MOD_ID), mods)).toBe(false);
    expect(switchOffOffered(exception, at(AGENT_MOD_ID), mods)).toBe(false);
    expect(switchOffOffered({ severity: 'WARNING' }, at('Night'), mods)).toBe(false);
    expect(switchOffOffered(exception, undefined, mods)).toBe(false);
  });
});

describe('a card the compatibility patch answers', () => {
  const pkg = (display_name: string, is_packaged: boolean, is_active_in_modlist: boolean, is_companion_bridge = false) => ({ display_name, is_packaged, is_active_in_modlist, is_companion_bridge });
  it('says the patch is in when a published package is on, offers to publish a draft, or to make one', () => {
    expect(shimOffer([pkg('Draft', false, false), pkg('Live', true, true)])).toEqual({ kind: 'live', package: 'Live' });
    expect(shimOffer([pkg('Off', true, false), pkg('Draft', false, false)])).toEqual({ kind: 'draft', package: 'Draft' });
    expect(shimOffer([pkg('Bridge', true, true, true)])).toEqual({ kind: 'none' });
    expect(shimOffer([])).toEqual({ kind: 'none' });
  });
});

describe('the buttons on a Monitor card', () => {
  const facts = (more: Partial<CardFacts> = {}): CardFacts => ({ packageCard: false, file: 'x.lua', modId: 'Night', ownMod: false, knownFix: false, noiseOnly: false, javaCode: false, ...more });
  it('an exception in a third-party mod with no known fix offers nothing to patch', () => {
    expect(cardButtons(facts())).toEqual([]);
  });
  it('a require path the Studio found offers the rewrite, unless the line is only noise', () => {
    expect(cardButtons(facts({ knownFix: true }))).toEqual(['fix_path']);
    expect(cardButtons(facts({ knownFix: true, noiseOnly: true }))).toEqual([]);
    expect(cardButtons(facts({ knownFix: true, ownMod: true }))).toEqual([]);
    expect(cardButtons(facts({ knownFix: true, javaCode: true }))).toEqual([]);
  });
  it('a package copy offers taking it out when the log names the file', () => {
    expect(cardButtons(facts({ packageCard: true }))).toEqual(['remove_copy']);
    expect(cardButtons(facts({ packageCard: true, file: null }))).toEqual([]);
  });
});

describe('cards that say nothing to do offer no switch', () => {
  it('reads the card\'s own action', () => {
    expect(saysNothingToDo({ recommended_action: 'Nothing to do: the mod handled it itself.' })).toBe(true);
    expect(saysNothingToDo({ recommended_action: 'Nothing to do to play. If a line matters, update it.' })).toBe(true);
    expect(saysNothingToDo({ recommended_action: 'Nothing to do unless something misbehaves in game.' })).toBe(false);
    expect(saysNothingToDo({ recommended_action: 'Switch X off and try again.' })).toBe(false);
    expect(saysNothingToDo({})).toBe(false);
  });
});
