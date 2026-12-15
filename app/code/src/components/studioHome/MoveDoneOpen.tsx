import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderOpen } from 'lucide-react';
import { Button } from '../../theme/ui';
import { JobsApi } from '../../services/jobs';
import type { StudioJob } from '../../utils/jobs';

export const MoveDoneOpen: React.FC<{ job: StudioJob | null }> = ({ job }) => {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        {job?.to && (
          <Button kind="pill" size="sm" title={job.to} onClick={() => void JobsApi.open(job.id).then(() => setError(null), (e) => setError(String(e)))}>
            <FolderOpen className="w-3 h-3" aria-hidden="true" /> {t('jobs.openFolder')}
          </Button>
        )}
        <span className="pz-quiet opacity-80 text-[11px]">{t('studioHome.undoWhere')}</span>
      </div>
      {error && <p className="text-[11px] text-red-300">{error}</p>}
    </div>
  );
};
