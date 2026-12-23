import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const answers: Record<string, unknown> = {};
vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async (cmd: string) => (cmd in answers ? answers[cmd] : undefined)),
}));

import { BACKEND_ERROR_EVENT, TauriService } from './tauri';

const REFUSED = 'The mod list C:/Other/mods/default.txt is not in the chosen Zomboid folder C:/Mine.';
const heard: { action: string; message: string }[] = [];

describe('a package change whose mod list write was refused says so', () => {
  beforeEach(() => {
    heard.length = 0;
    vi.stubGlobal('window', {
      dispatchEvent: (e: CustomEvent<{ action: string; message: string }>) => {
        if (e.type === BACKEND_ERROR_EVENT) heard.push(e.detail);
        return true;
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const publish = () =>
    TauriService.generateMasterPatch({ user_zomboid_dir: 'Z', mod_list_ini_path: 'L', merged_files: [] });

  it('on publish, create, rename and delete', async () => {
    answers.generate_master_patch_cmd = { success: true, patch_mod_dir: 'p', files_written: 1, polyfill_shim_written: true, list_error: REFUSED };
    answers.create_merged_package_cmd = { folder_name: 'Z_PZModStudio_A', list_error: REFUSED };
    answers.rename_merged_package_cmd = { folder_name: 'Z_PZModStudio_B', list_error: REFUSED };
    answers.delete_merged_package_cmd = { to: 'studio_bin', folder: 'f', copies: 1, list_error: REFUSED };
    await publish();
    await TauriService.createMergedPackage('Z', 'L', 'A');
    await TauriService.renameMergedPackage('Z', 'L', 'Z_PZModStudio_A', 'B');
    await TauriService.deleteMergedPackage('Z', 'L', 'Z_PZModStudio_B');
    expect(heard.map((h) => h.message)).toEqual([REFUSED, REFUSED, REFUSED, REFUSED]);
  });

  it('and stays quiet when the list was written', async () => {
    answers.generate_master_patch_cmd = { success: true, patch_mod_dir: 'p', files_written: 1, polyfill_shim_written: true, list_error: null };
    await publish();
    expect(heard).toEqual([]);
  });
});
