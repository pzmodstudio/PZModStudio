import type { GameLaunchMode, HealthIssue, HealthReport, ModInfo } from '../types';
import type { UiMode } from './uiMode';
import { issueStateOf } from './issueState';
import { BuildChoice, needsBuildRoute } from '../components/builds/gameBuilds';

const STOPS_THE_GAME = new Set(['require_cycle', 'missing_dependency', 'dependency_unavailable']);

export const stopsPlay = (i: HealthIssue): boolean => {
  if (i.class?.certainty === 'suspicion' || issueStateOf(i) === 'handled' || issueStateOf(i) === 'info') return false;
  if (STOPS_THE_GAME.has(i.code)) return true;
  if (i.code === 'zb_excluded') return i.severity === 'error';
  if (i.code === 'java_link_broken') return i.params?.variant === 'failed';
  return false;
};

export const playBlockers = (issues: HealthIssue[]): HealthIssue[] => issues.filter(stopsPlay);

const majorMinor = (v: string): string => v.trim().split('.').slice(0, 2).join('.');

export const gateVersion = (build: BuildChoice | null, installed: string | null): string | null => {
  if (!build || !build.version || !needsBuildRoute(build)) return null;
  if (installed && majorMinor(installed) === majorMinor(build.version)) return null;
  return build.version;
};

export const reportForPlay = async (build: BuildChoice | null, profileReport: HealthReport | null, forVersion: (version: string) => Promise<HealthReport | null>): Promise<HealthReport | null> => {
  const version = build?.problem || build?.data === 'prerelease' ? null : gateVersion(build, profileReport?.game_version ?? null);
  return (version ? await forVersion(version) : null) ?? profileReport;
};

export interface CommitCheck {
  free_mb: number;
  xmx_mb: number;
  needed_mb: number;
  peak_mb?: number | null;
  short: boolean;
}

const gb = (mb: number): string => (mb / 1024).toFixed(1);

export const memoryShortParams = (c: CommitCheck) => ({ free: gb(c.free_mb), need: gb(c.needed_mb), xmx: gb(c.xmx_mb) });

export const memoryShortKey = (c: CommitCheck) =>
  c.peak_mb != null && c.peak_mb >= c.needed_mb ? 'app.launch.memoryShortPeak' : 'app.launch.memoryShort';

export const openDraftPackages = (mods: ModInfo[]): ModInfo[] =>
  mods.filter((m) => m.mod_id.startsWith('Z_PZModStudio_') && m.mod_id !== 'Z_PZModStudio_Bridge' && !m.mod_id.includes('Carrier') && m.is_packaged === false);

export const waitsOnOpenPackage = (mods: ModInfo[]): boolean =>
  openDraftPackages(mods).length > 0 && !mods.some(
    (m) => m.enabled && m.mod_id.startsWith('Z_PZModStudio_') && m.is_packaged === true && m.mod_id !== 'Z_PZModStudio_Bridge' && !m.mod_id.includes('Carrier')
  );

export const opensMonitorAfter = (mode: GameLaunchMode, uiMode: UiMode): boolean =>
  (mode.includes('DEBUG') || mode === 'MONITORED' || mode === 'WINDOWED') && uiMode !== 'simple';

export const launchOnlyIds = (mods: ModInfo[], modId: string): Set<string> => {
  const wanted = new Set<string>([modId, 'Z_PZModStudio_Bridge']);
  const byId = new Map(mods.map((m) => [m.mod_id, m]));
  const queue = [modId];
  while (queue.length) {
    for (const dep of byId.get(queue.shift()!)?.dependencies ?? []) {
      const found = mods.find((m) => m.mod_id === dep || m.mod_id.endsWith(`/${dep}`));
      if (found && !wanted.has(found.mod_id)) {
        wanted.add(found.mod_id);
        queue.push(found.mod_id);
      }
    }
  }
  return wanted;
};
