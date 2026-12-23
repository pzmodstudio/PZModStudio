import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, FolderOpen, RefreshCw } from 'lucide-react';
import { Button } from '../../theme/ui';
import { TauriService } from '../../services/tauri';
import { modListIn, noticeShown } from '../../services/startPaths';
import { ZomboidFolderChoices } from './ZomboidFolderChoices';
import type { StudioPathsUI, ZomboidFolderState } from '../../types';

export const ZomboidFolderNotice: React.FC<{ paths: StudioPathsUI; onChosen: (paths: StudioPathsUI) => Promise<void> }> = ({ paths, onChosen }) => {
  const { t } = useTranslation();
  const [folder, setFolder] = useState<ZomboidFolderState | null>(null);
  const [busy, setBusy] = useState(false);

  const look = useCallback(async () => {
    const found = await TauriService.zomboidFolderState(paths.user_zomboid_dir);
    setFolder(found);
    return found;
  }, [paths.user_zomboid_dir]);

  useEffect(() => {
    void look();
  }, [look]);

  if (!noticeShown(folder)) return null;
  const missing = folder.state === 'missing';

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };
  const adoptFolder = (dir: string) =>
    run(async () => {
      await onChosen({ ...paths, user_zomboid_dir: dir, mod_list_ini_path: modListIn(dir) });
      await look();
    });
  const choose = async () => {
    const picked = await TauriService.pickFolder(folder.path || undefined);
    if (picked) await adoptFolder(picked);
  };
  const again = () =>
    run(async () => {
      const found = await look();
      if (found?.state === 'chosen') await onChosen(paths);
    });

  return (
    <div role="alert" className="pz-card flex flex-wrap items-center gap-3 px-4 py-2 text-xs">
      <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
      <div className="flex flex-col gap-0.5 min-w-0">
        <span className="pz-section-title font-semibold">{t(missing ? 'zomboidFolder.missingTitle' : 'zomboidFolder.severalTitle')}</span>
        <span className="pz-quiet break-all">{missing ? t('zomboidFolder.missingBody', { path: folder.path }) : t('zomboidFolder.severalBody')}</span>
      </div>
      <span className="ml-auto" />
      {!missing && <ZomboidFolderChoices candidates={folder.candidates} disabled={busy} onUse={(dir) => void adoptFolder(dir)} />}
      <Button kind="primary" size="sm" disabled={busy} onClick={() => void choose()}>
        <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" /> {t('zomboidFolder.choose')}
      </Button>
      <Button kind="quiet" size="sm" disabled={busy} onClick={() => void again()}>
        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> {t('zomboidFolder.lookAgain')}
      </Button>
    </div>
  );
};
