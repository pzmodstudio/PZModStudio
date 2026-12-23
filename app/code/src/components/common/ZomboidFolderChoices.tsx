import React from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../theme/ui';

export const ZomboidFolderChoices: React.FC<{ candidates: string[]; disabled?: boolean; onUse: (dir: string) => void }> = ({ candidates, disabled, onUse }) => {
  const { t } = useTranslation();
  return (
    <>
      {candidates.map((dir) => (
        <Button key={dir} kind="pill" size="sm" disabled={disabled} onClick={() => onUse(dir)}>
          {t('zomboidFolder.useThis', { path: dir })}
        </Button>
      ))}
    </>
  );
};
