import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderSearch } from 'lucide-react';
import { Button } from '../../theme/ui';
import { TauriService } from '../../services/tauri';
import { goTo } from './goTo';

export const findMyGame = () => {
  void goTo({ screen: 'SETTINGS', sub: 'PATHS', target: 'settings.paths.autodetect' });
};

export const PathsMissing: React.FC = () => {
  const { t } = useTranslation();
  const [missing, setMissing] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void TauriService.zomboidFolderState().then((folder) => {
      if (alive) setMissing(folder?.state === 'missing' ? folder.path : null);
    });
    return () => {
      alive = false;
    };
  }, []);
  if (missing !== null) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="pz-section-title text-sm font-semibold">{t('zomboidFolder.missingTitle')}</p>
        <p className="pz-quiet text-xs max-w-md break-all">{t('zomboidFolder.missingBody', { path: missing })}</p>
      </div>
    );
  }
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-sm font-semibold text-slate-200">{t('pathsMissing.title')}</p>
      <p className="pz-quiet text-xs text-slate-400 max-w-md">{t('pathsMissing.body')}</p>
      <Button kind="primary" size="sm" onClick={findMyGame}>
        <FolderSearch className="w-3.5 h-3.5" aria-hidden="true" /> {t('pathsMissing.button')}
      </Button>
    </div>
  );
};
