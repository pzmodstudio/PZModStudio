import type { DiskReport } from '../types';
import type { StudioPathsUI } from '../components/settings/SettingsModule';

/**
 * The last disk measurement, kept while the app runs: measuring walks every mod folder and the
 * game's (seconds), so Diagnostics' Disk tab and the Hub show what was measured, with its time.
 */
export let lastMeasured: { key: string; report: DiskReport; at: number } | null = null;

export const pathsKey = (paths: StudioPathsUI) => `${paths.pz_install_dir}|${paths.workshop_dir}|${paths.user_zomboid_dir}`;

export const measuredFor = (paths: StudioPathsUI) => (lastMeasured?.key === pathsKey(paths) ? lastMeasured : null);

export const rememberMeasure = (paths: StudioPathsUI, report: DiskReport) => {
  lastMeasured = { key: pathsKey(paths), report, at: Date.now() };
  return lastMeasured;
};
