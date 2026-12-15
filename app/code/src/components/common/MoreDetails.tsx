import React from 'react';
import { useTranslation } from 'react-i18next';
import { useDeveloper } from '../../hooks/useDeveloper';
import { useUiMode } from '../../hooks/useUiMode';
import { detailsOpenByDefault } from '../../utils/modeText';

export const MoreDetails: React.FC<{ children: React.ReactNode; label?: string; className?: string }> = ({ children, label, className = '' }) => {
  const { t } = useTranslation();
  const [mode] = useUiMode();
  const dev = useDeveloper();
  return (
    <details className={`pz-details mt-1 ${className}`} open={detailsOpenByDefault(mode, dev)}>
      <summary className="text-[10.5px] text-slate-400 hover:text-slate-200 cursor-pointer select-none">{label ?? t('common.details')}</summary>
      <div className="mt-1 text-[10.5px] text-slate-400 font-mono break-all whitespace-pre-wrap">{children}</div>
    </details>
  );
};
