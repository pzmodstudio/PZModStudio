import { describe, expect, it } from 'vitest';
import { MCP_GROUPS, MCP_RESOURCES, descriptionLine, resourceKey } from './mcpTools';
import en from '../../locales/en.json';

/** The server's own registry: every tool and resource it answers tools/list and resources/list with. */
const RUST = {
  ...import.meta.glob('/src-tauri/src/mcp/*.rs', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob('/src-tauri/src/doctor_memory/mcp.rs', { query: '?raw', import: 'default', eager: true }),
} as Record<string, string>;
const registry = (file: string, re: RegExp) => {
  const text = Object.entries(RUST).find(([p]) => p.endsWith(file))?.[1] ?? '';
  return [...text.matchAll(re)].map((m) => m[1]);
};
const serverTools = [
  ...registry('/tools.rs', /^\s+name: "([a-z0-9_]+)"\.to_string\(\),/gm),
  ...registry('/server_tools.rs', /^\s+name: "([a-z0-9_]+)"\.to_string\(\),/gm),
  ...registry('/brain_tools.rs', /^\s+name: "([a-z0-9_]+)"\.to_string\(\),/gm),
  ...registry('/doctor_memory/mcp.rs', /^\s+name: "([a-z0-9_]+)"\.to_string\(\),/gm),
];
const serverResources = registry('/server.rs', /uri: "(pz:\/\/[^"]+)"\.to_string\(\),\s*\n\s*name:/g);

describe('Settings > MCP lists what the server offers', () => {
  const listed = MCP_GROUPS.flatMap((g) => g.tools);

  it('reads the server registry', () => {
    expect(serverTools.length).toBeGreaterThan(90);
  });
  it('every server tool has a group, once', () => {
    expect(serverTools.filter((n) => !listed.includes(n))).toEqual([]);
    expect(listed.filter((n, i) => listed.indexOf(n) !== i)).toEqual([]);
  });
  it('no tool the server does not have', () => {
    expect(listed.filter((n) => !serverTools.includes(n))).toEqual([]);
  });
  it('the resources are the server\'s', () => {
    expect([...MCP_RESOURCES].sort()).toEqual([...serverResources].sort());
  });
  it('every group and resource has its text', () => {
    const mcp = (en as unknown as { settings: { mcp: { groups: Record<string, { title: string; blurb: string }>; resources: Record<string, string> } } }).settings.mcp;
    expect(MCP_GROUPS.filter((g) => !mcp.groups?.[g.key]?.title || !mcp.groups?.[g.key]?.blurb).map((g) => g.key)).toEqual([]);
    expect(MCP_RESOURCES.filter((u) => !mcp.resources?.[resourceKey(u)])).toEqual([]);
  });
});

describe('a tool description as one line', () => {
  it('keeps the first sentence', () => {
    expect(descriptionLine('Checks whether the game runs. Returns its PID.')).toBe('Checks whether the game runs');
    expect(descriptionLine('Reads the log: filtered by level')).toBe('Reads the log');
  });
  it('cuts a long one on a word', () => {
    const line = descriptionLine('word '.repeat(60), 40);
    expect(line.endsWith('…')).toBe(true);
    expect(line.length).toBeLessThanOrEqual(41);
    expect(line).not.toMatch(/ …$/);
  });
  it('a file name with a dot is not the end of a sentence', () => {
    expect(descriptionLine('Reads console.txt and the logs. More.')).toBe('Reads console.txt and the logs');
  });
});
