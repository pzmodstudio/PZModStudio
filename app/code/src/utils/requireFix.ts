/** A `require` path the Studio already knows the answer to: the module moved. */
export interface RequireFix {
  from: string;
  to: string;
}

/**
 * `require("Vehicle/ISVehiclePartMenu")` -> `require("Vehicles/ISUI/ISVehiclePartMenu")`, in any
 * quoting the file uses (`require "X"` without parentheses is common). Returns the new text and
 * the first line changed, or null if the file does not contain that require.
 */
export function applyRequireFix(content: string, fix: RequireFix): { content: string; line: number } | null {
  const escaped = fix.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(require\\s*\\(?\\s*)(["'])${escaped}\\2`, 'g');
  if (!re.test(content)) return null;
  re.lastIndex = 0;
  let firstAt = -1;
  const out = content.replace(re, (_whole, head: string, quote: string, offset: number) => {
    if (firstAt < 0) firstAt = offset;
    return `${head}${quote}${fix.to}${quote}`;
  });
  const line = content.slice(0, firstAt).split('\n').length;
  return { content: out, line };
}

export const confirmCopyRewrites = async (files: string[], askFirst: (files: string[]) => Promise<boolean>): Promise<boolean> =>
  files.length === 0 || (await askFirst(files));

export interface AskingFile {
  mod_id: string;
  mod_name: string;
  relative_path: string;
}

export interface RewriteSteps {
  confirm: (files: AskingFile[]) => Promise<boolean>;
  open: (file: AskingFile) => Promise<{ relative_path: string; content: string }>;
  publish: (relativePath: string, content: string) => Promise<void>;
}

export async function rewriteRequires(asking: AskingFile[], fix: RequireFix, steps: RewriteSteps): Promise<{ file: AskingFile; line: number }[] | null> {
  if (asking.length === 0 || !(await steps.confirm(asking))) return null;
  const done: { file: AskingFile; line: number }[] = [];
  for (const file of asking) {
    const opened = await steps.open(file);
    const fixed = applyRequireFix(opened.content, fix);
    if (!fixed) continue;
    await steps.publish(opened.relative_path, fixed.content);
    done.push({ file, line: fixed.line });
  }
  return done;
}

/**
 * The package a patch goes into when nobody chose one: the one the game is reading, else the
 * first that is not the companion bridge, else the default name. With a profile active only its
 * own packages count (built for it, or for no profile yet), its own first: a package built for
 * another profile is never the default (the backend would publish this profile's instead).
 */
/** The folder of the package made for a profile, as the backend names it (packages.rs profile_package_folder). */
export function profilePackageFolder(profileName: string): string {
  let out = '';
  for (const c of profileName) {
    if (/[A-Za-z0-9]/.test(c)) out += c;
    else if (out && !out.endsWith('_')) out += '_';
  }
  const short = out.slice(0, 40).replace(/^_+|_+$/g, '');
  return `Z_PZModStudio_${short || 'Profile'}_MergePatch`;
}

export function packageForPatch(
  packages: Array<{ folder_name: string; is_companion_bridge: boolean; is_active_in_modlist: boolean; is_packaged: boolean; built_for_profile_id?: string | null }>,
  activeProfileId?: string | null,
  activeProfileName?: string | null
): string {
  const usable = packages.filter((p) => !p.is_companion_bridge && (!activeProfileId || !p.built_for_profile_id || p.built_for_profile_id === activeProfileId));
  const own = (p: (typeof usable)[number]) => !!activeProfileId && p.built_for_profile_id === activeProfileId;
  const onAndPackaged = (p: (typeof usable)[number]) => p.is_active_in_modlist && p.is_packaged;
  const target =
    usable.find((p) => own(p) && onAndPackaged(p)) ??
    usable.find(onAndPackaged) ??
    usable.find(own) ??
    usable[0];
  if (target) return target.folder_name;
  // No package of this profile yet: the one it will get, never a folder another profile owns.
  let name = activeProfileId && activeProfileName ? profilePackageFolder(activeProfileName) : 'Z_PZModStudio_MergedPatch';
  const taken = (n: string) => packages.some((p) => p.folder_name === n && !!activeProfileId && !!p.built_for_profile_id && p.built_for_profile_id !== activeProfileId);
  const base = name;
  for (let n = 2; taken(name); n++) name = `${base}_${n}`;
  return name;
}
