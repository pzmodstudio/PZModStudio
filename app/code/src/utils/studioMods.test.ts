import { describe, expect, it } from 'vitest';
import {
  alwaysInScope,
  hiddenModIds,
  hiddenWithGroups,
  isStudioGroup,
  isStudioMod,
  isStudioPackage,
  isStudioTool,
  keptOutOfSwitchAllOn,
  packageDisplayOf,
  studioNoteKey,
} from './studioMods';

describe('the Studio\'s own mods', () => {
  it('tells its tools and packages from any other mod', () => {
    for (const id of ['Z_StudioLink', 'Z_ClaudeAgent', 'PZModStudio_Profiler', 'Z_PZModStudio_Bridge', '\\Z_StudioLink']) {
      expect(isStudioTool(id)).toBe(true);
      expect(isStudioMod(id)).toBe(true);
      expect(isStudioPackage(id)).toBe(false);
    }
    expect(isStudioPackage('Z_PZModStudio_MergedPatch')).toBe(true);
    expect(isStudioMod('Z_PZModStudio_MergedPatch')).toBe(true);
    expect(isStudioMod('ZombieBuddy')).toBe(false);
    expect(isStudioMod('PZModStudioFan')).toBe(false);
  });

  it('keeps its tools in every profile\'s list once installed', () => {
    expect(alwaysInScope({ mod_id: 'Z_ClaudeAgent' })).toBe(true);
    expect(alwaysInScope({ mod_id: 'Z_ClaudeAgent', not_installed: true })).toBe(false);
    expect(alwaysInScope({ mod_id: 'Z_PZModStudio_MergedPatch' })).toBe(false);
    expect(alwaysInScope({ mod_id: 'SomeMod' })).toBe(false);
  });

  it('switches every mod on but the Agent, the Profiler, the Bridge and the packages', () => {
    expect(keptOutOfSwitchAllOn('Z_ClaudeAgent')).toBe(true);
    expect(keptOutOfSwitchAllOn('PZModStudio_Profiler')).toBe(true);
    expect(keptOutOfSwitchAllOn('Z_PZModStudio_MergedPatch')).toBe(true);
    expect(keptOutOfSwitchAllOn('Z_StudioLink')).toBe(false);
    expect(keptOutOfSwitchAllOn('SomeMod')).toBe(false);
  });

  it('has a note for each of its mods and none for others', () => {
    expect(studioNoteKey('Z_StudioLink')).toBe('studioMods.note.link');
    expect(studioNoteKey('Z_ClaudeAgent')).toBe('studioMods.note.agent');
    expect(studioNoteKey('PZModStudio_Profiler')).toBe('studioMods.note.profiler');
    expect(studioNoteKey('Z_PZModStudio_Bridge')).toBe('studioMods.note.bridge');
    expect(studioNoteKey('Z_PZModStudio_Mine')).toBe('studioMods.note.package');
    expect(studioNoteKey('SomeMod')).toBeNull();
  });

  it('knows its group by the lock or the name', () => {
    expect(isStudioGroup({ name: 'Anything', locked: true })).toBe(true);
    expect(isStudioGroup({ name: 'PZ Mod Studio' })).toBe(true);
    expect(isStudioGroup({ name: 'Weapons' })).toBe(false);
    expect(isStudioGroup(undefined)).toBe(false);
  });

  it('reads a package name in the new form and the old one', () => {
    expect(packageDisplayOf('PZ Mod Studio - Merged Package - My Fixes')).toBe('My Fixes');
    expect(packageDisplayOf('PZ Mod Studio Patch: MergedPatch')).toBe('MergedPatch');
    expect(packageDisplayOf('PZ Mod Studio - Link')).toBeNull();
    expect(packageDisplayOf(undefined)).toBeNull();
  });
});

describe('hidden from the list', () => {
  const meta = {
    hidden_mods: ['A', '\\B'],
    groups: [
      { name: 'Cars', mods: ['C', 'D'], hidden: true },
      { name: 'Guns', mods: ['D', 'E'] },
    ],
  };

  it('is the mods hidden by themselves and the ones of hidden groups', () => {
    expect([...hiddenModIds(meta)].sort()).toEqual(['A', 'B', 'C', 'D']);
    expect(hiddenModIds({ groups: [] }).size).toBe(0);
  });

  it('says which hidden groups a mod is out of sight with', () => {
    expect(hiddenWithGroups(meta, 'D')).toEqual(['Cars']);
    expect(hiddenWithGroups(meta, 'A')).toEqual([]);
    expect(hiddenWithGroups(meta, 'E')).toEqual([]);
  });
});
