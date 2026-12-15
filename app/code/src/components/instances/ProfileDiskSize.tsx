import React from 'react';
import { useTranslation } from 'react-i18next';
import { StudioPathsUI } from '../../types';
import { measuredFor } from '../../services/diskMeasure';
import { profileDisk } from '../hub/diskTotals';
import { bytesText } from '../hub/hubData';

/** What a profile's mods take on disk, from this run's measurement (Hub or Diagnóstico > Disco); never guessed. */
export const ProfileDiskSize: React.FC<{ paths: StudioPathsUI; name: string }> = ({ paths, name }) => {
  const { t, i18n } = useTranslation();
  const measured = measuredFor(paths);
  if (!measured) return <span title={t('profiles.disk.notMeasuredTitle')}>{t('profiles.disk.notMeasured')}</span>;
  const d = profileDisk(measured.report, name);
  return <span title={t('profiles.disk.title', { folders: d.folders })}>{t('profiles.disk.size', { size: bytesText(d.bytes, i18n.language) || '0 B' })}</span>;
};
