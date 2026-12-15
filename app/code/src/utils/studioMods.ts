import { ModGroup, ModMeta, STUDIO_LINK_MOD_ID } from '../types';

/**
 * The Studio's own mods as one family (studio_mods.rs): the Link (always on), the Agent, the Mod
 * Profiler, the Live Bridge, and the Merger's packages (Z_PZModStudio_*). They are rows of the Mod
 * List like any mod, counted like any mod, but only switched on and off there: never removed,
 * unsubscribed, noted or regrouped by hand. Their ids never change; their names start
 * "PZ Mod Studio - ".
 */
export const AGENT_MOD_ID = 'Z_ClaudeAgent';
export const PROFILER_MOD_ID = 'PZModStudio_Profiler';
export const BRIDGE_MOD_ID = 'Z_PZModStudio_Bridge';
export const STUDIO_TOOLS = [STUDIO_LINK_MOD_ID, AGENT_MOD_ID, PROFILER_MOD_ID, BRIDGE_MOD_ID] as const;

/** The group every profile gets with the Studio's tools in it. */
export const STUDIO_GROUP = 'PZ Mod Studio';

const plain = (id: string) => id.trim().replace(/^\\/, '');

/** One of the Studio's tools (Link, Agent, Profiler, Bridge). */
export const isStudioTool = (id: string): boolean => (STUDIO_TOOLS as readonly string[]).includes(plain(id));

/** A merge / patch package of the Merger (not the Bridge, which shares the prefix). */
export const isStudioPackage = (id: string): boolean => {
  const p = plain(id);
  return p.startsWith('Z_PZModStudio_') && p !== BRIDGE_MOD_ID && !p.includes('Carrier');
};

/** Anything of the Studio's own: a tool or a package. */
export const isStudioMod = (id: string): boolean => isStudioTool(id) || plain(id).startsWith('Z_PZModStudio_');

/** The Studio's own group: name, mods and notes are the Studio's; only hiding it is the player's. */
export const isStudioGroup = (g: Pick<ModGroup, 'name' | 'locked'> | null | undefined): boolean => !!g && (g.locked === true || g.name === STUDIO_GROUP);

/**
 * The key of the Studio's note on one of its mods (`studioMods.note.*`), shown in the player's
 * language instead of the English the backend keeps for MCP clients; null for any other mod.
 */
export const studioNoteKey = (id: string): string | null => {
  const p = plain(id);
  if (p === STUDIO_LINK_MOD_ID) return 'studioMods.note.link';
  if (p === AGENT_MOD_ID) return 'studioMods.note.agent';
  if (p === PROFILER_MOD_ID) return 'studioMods.note.profiler';
  if (p === BRIDGE_MOD_ID) return 'studioMods.note.bridge';
  if (isStudioPackage(p)) return 'studioMods.note.package';
  return null;
};

/** The mods out of sight in the Mod List: hidden by themselves or with a hidden group. */
export const hiddenModIds = (meta: Pick<ModMeta, 'groups' | 'hidden_mods'>): Set<string> => {
  const out = new Set((meta.hidden_mods ?? []).map(plain));
  for (const g of meta.groups) if (g.hidden) for (const id of g.mods) out.add(plain(id));
  return out;
};

/** The hidden groups a mod is out of sight with (empty: hidden by itself, or not hidden). */
export const hiddenWithGroups = (meta: Pick<ModMeta, 'groups'>, id: string): string[] =>
  meta.groups.filter((g) => g.hidden && g.mods.map(plain).includes(plain(id))).map((g) => g.name);

/** The tools a profile's scope always shows (installed ones), whatever the profile holds. */
export const alwaysInScope = (m: { mod_id: string; not_installed?: boolean }): boolean => isStudioTool(m.mod_id) && !m.not_installed;

/**
 * "Switch every shown mod on" leaves these as they are: the Agent, the Mod Profiler and the Bridge
 * are turned on one by one, on purpose (the Profiler measures, the Agent and Bridge let programs
 * drive the game); packages keep their own rules.
 */
export const keptOutOfSwitchAllOn = (id: string): boolean => isStudioMod(id) && plain(id) !== STUDIO_LINK_MOD_ID;

/** What every package's in-game name starts with, then its own name; packages not published since still carry the old form. */
const PACKAGE_NAME_PREFIXES = ['PZ Mod Studio - Merged Package - ', 'PZ Mod Studio Patch: '];

/** The package's own name from a mod name the game wrote (new form or old); null for any other mod. */
export const packageDisplayOf = (modName: string | null | undefined): string | null => {
  for (const p of PACKAGE_NAME_PREFIXES) if ((modName ?? '').startsWith(p)) return (modName ?? '').slice(p.length).trim();
  return null;
};
