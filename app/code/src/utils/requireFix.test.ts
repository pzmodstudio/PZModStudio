import { describe, expect, it } from 'vitest';
import { AskingFile, applyRequireFix, confirmCopyRewrites, packageForPatch, rewriteRequires } from './requireFix';

describe('a fixed copy that rewrites require paths', () => {
  it('asks only when the copy would rewrite a file, naming the files', async () => {
    const asked: string[][] = [];
    const confirm = async (files: string[]) => (asked.push(files), false);
    expect(await confirmCopyRewrites([], confirm)).toBe(true);
    expect(asked).toEqual([]);
    expect(await confirmCopyRewrites(['media/lua/client/a.lua'], confirm)).toBe(false);
    expect(asked).toEqual([['media/lua/client/a.lua']]);
  });
});

describe('rewriting a require path from a Monitor card', () => {
  const fix = { from: 'Old/Mod', to: 'New/Mod' };
  const asking: AskingFile[] = [{ mod_id: 'A', mod_name: 'Mod A', relative_path: 'media/lua/client/a.lua' }, { mod_id: 'B', mod_name: 'Mod B', relative_path: 'media/lua/client/b.lua' }];
  const texts: Record<string, string> = { 'media/lua/client/a.lua': 'local x = require "Old/Mod"', 'media/lua/client/b.lua': 'print(1)' };
  const run = (answer: boolean) => {
    const log: string[] = [];
    const result = rewriteRequires(asking, fix, {
      confirm: async (files) => (log.push(`ask ${files.map((f) => f.mod_name).join('+')}`), answer),
      open: async (f) => (log.push(`open ${f.mod_id}`), { relative_path: f.relative_path, content: texts[f.relative_path] }),
      publish: async (p, content) => void log.push(`publish ${p} ${content}`),
    });
    return { log, result };
  };
  it('asks first, naming every file, then writes only the files that hold the require', async () => {
    const { log, result } = run(true);
    expect(await result).toEqual([{ file: asking[0], line: 1 }]);
    expect(log).toEqual(['ask Mod A+Mod B', 'open A', 'publish media/lua/client/a.lua local x = require "New/Mod"', 'open B']);
  });
  it('writes nothing when the player cancels', async () => {
    const { log, result } = run(false);
    expect(await result).toBeNull();
    expect(log).toEqual(['ask Mod A+Mod B']);
  });
});

describe('applyRequireFix', () => {
  const fix = { from: 'Vehicle/ISVehiclePartMenu', to: 'Vehicles/ISUI/ISVehiclePartMenu' };

  it('rewrites the require in every spelling the game accepts, and reports the first line changed', () => {
    const file = ['-- header', 'require "Vehicle/ISVehiclePartMenu"', "local a = require('Vehicle/ISVehiclePartMenu')", 'require( "Vehicle/ISVehiclePartMenu" )'].join('\n');
    const out = applyRequireFix(file, fix);
    expect(out?.line).toBe(2);
    expect(out?.content.split('\n')).toEqual([
      '-- header',
      'require "Vehicles/ISUI/ISVehiclePartMenu"',
      "local a = require('Vehicles/ISUI/ISVehiclePartMenu')",
      'require( "Vehicles/ISUI/ISVehiclePartMenu" )',
    ]);
  });

  it('leaves a file alone that does not ask for the module, or asks for a longer name', () => {
    expect(applyRequireFix('x = 1', fix)).toBeNull();
    expect(applyRequireFix('require "Vehicle/ISVehiclePartMenuX"', fix)).toBeNull();
    expect(applyRequireFix('require "Vehicles/ISUI/ISVehiclePartMenu"', fix)).toBeNull();
  });

  it('treats the module as text, not as a pattern', () => {
    expect(applyRequireFix('require "a.b"', { from: 'a.b', to: 'c' })?.content).toBe('require "c"');
    expect(applyRequireFix('require "aXb"', { from: 'a.b', to: 'c' })).toBeNull();
  });
});

describe('packageForPatch', () => {
  const pkg = (folder_name: string, extra: Partial<{ is_companion_bridge: boolean; is_active_in_modlist: boolean; is_packaged: boolean; built_for_profile_id: string | null }> = {}) => ({
    folder_name,
    is_companion_bridge: false,
    is_active_in_modlist: false,
    is_packaged: false,
    ...extra,
  });

  it('prefers the package the game is reading, never the bridge, and falls back to the default name', () => {
    expect(packageForPatch([pkg('Z_PZModStudio_Bridge', { is_companion_bridge: true, is_active_in_modlist: true, is_packaged: true }), pkg('Z_PZModStudio_A'), pkg('Z_PZModStudio_B', { is_active_in_modlist: true, is_packaged: true })])).toBe('Z_PZModStudio_B');
    expect(packageForPatch([pkg('Z_PZModStudio_Bridge', { is_companion_bridge: true }), pkg('Z_PZModStudio_A')])).toBe('Z_PZModStudio_A');
    expect(packageForPatch([])).toBe('Z_PZModStudio_MergedPatch');
  });

  it('never picks a package built for another profile, and prefers the active profile own package', () => {
    const other = pkg('Z_PZModStudio_Other', { is_active_in_modlist: true, is_packaged: true, built_for_profile_id: 'test' });
    const mine = pkg('Z_PZModStudio_Mine', { built_for_profile_id: 'vp' });
    const legacy = pkg('Z_PZModStudio_Old');
    expect(packageForPatch([other, legacy, mine], 'vp')).toBe('Z_PZModStudio_Mine');
    expect(packageForPatch([other, legacy], 'vp')).toBe('Z_PZModStudio_Old');
    expect(packageForPatch([other], 'vp')).toBe('Z_PZModStudio_MergedPatch');
    // A profile with no package gets its own name, never a folder another profile owns.
    expect(packageForPatch([other], 'vp', 'My profile')).toBe('Z_PZModStudio_My_profile_MergePatch');
    const takenOwn = pkg('Z_PZModStudio_My_profile_MergePatch', { built_for_profile_id: 'other' });
    expect(packageForPatch([takenOwn], 'vp', 'My profile')).toBe('Z_PZModStudio_My_profile_MergePatch_2');
    expect(packageForPatch([other])).toBe('Z_PZModStudio_Other');
  });
});
