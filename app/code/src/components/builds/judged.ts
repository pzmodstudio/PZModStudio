import type { TFunction } from 'i18next';
import { branchKind } from './gameBuilds';

/** The build Diagnostics judges a data folder for (game_builds::judged). */
export interface JudgeOption {
  key: string;
  kind: 'steam' | 'frozen' | 'steamcmd';
  version: string | null;
  branch: string;
  dir: string;
  /** The folder plays this build: fixes into its mods are offered. */
  plays: boolean;
  /** Its branch is the pre-release (any other branch plays with the Zomboid folder). */
  pre_release?: boolean;
}

export interface JudgedBuild {
  data: 'normal' | 'prerelease';
  build: JudgeOption;
  why: 'chosen' | 'last_session' | 'default' | 'no_stable';
  options: JudgeOption[];
  steam_foreign: string[];
}

/** "42.22.2 (frozen)", "42.24 (Steam)", "42.23 (Steam pre-release)". */
export const judgeOptionLabel = (o: JudgeOption, t: TFunction): string => {
  const which = branchKind(o.branch, o.pre_release);
  return t(`judge.option.${o.kind}.${which}`, which === 'other' ? { version: o.version ?? '?', branch: o.branch } : { version: o.version ?? '?' });
};

/** The chip over Diagnostics: shown once the PC has more than Steam's one build, or a preview. */
export const judgedShown = (j: JudgedBuild | null | undefined): j is JudgedBuild =>
  !!j && (j.options.length > 1 || !j.build.plays || j.build.kind !== 'steam' || j.steam_foreign.length > 0);

/** The words under the chip: a preview says nothing is copied for it; nothing else needs one. */
export const judgedNote = (j: JudgedBuild, t: TFunction): string | null => {
  if (j.why === 'no_stable') return t('judge.noStable', { version: j.build.version ?? '?' });
  if (!j.build.plays) return t('judge.preview', { version: j.build.version ?? '?' });
  return null;
};

/** One line about files in Steam's install that a pre-release may not take. */
export const foreignNotice = (files: string[], t: TFunction): string | null =>
  files.length ? t('judge.foreign', { files: files.join(', ') }) : null;
