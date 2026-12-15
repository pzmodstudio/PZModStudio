import { releases, type FileFacts } from './data';

export const KINDS = ['win', 'appimage', 'deb'] as const;
export type Kind = (typeof KINDS)[number];

const NAMES: Record<Kind, (tag: string) => string> = {
  win: (tag) => `PZ-Mod-Studio-Portable-${tag}.zip`,
  appimage: (tag) => `PZ-Mod-Studio-${tag}-linux-x86_64.AppImage`,
  deb: (tag) => `PZ-Mod-Studio-${tag}-linux-amd64.deb`
};

export const mb = (n: number) => (n / 1048576).toFixed(n > 104857600 ? 0 : 1) + ' MB';

export function download() {
  const { latest, releases: list } = releases();
  const rel = list.find((r) => r.version === latest);
  const tag = `v${latest}`;
  const files = KINDS.map((kind) => {
    const facts: FileFacts = rel?.assets?.[kind] || {};
    return { kind, name: NAMES[kind](tag), ...facts };
  });
  return { version: latest, tag, date: rel?.date || '', files };
}
