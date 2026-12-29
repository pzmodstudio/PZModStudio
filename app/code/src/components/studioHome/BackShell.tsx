import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useModeText } from '../../hooks/useModeText';
import { problemOf } from '../../services/studioHome';
import { MoreDetails } from '../common/MoreDetails';
import { useTranslation } from 'react-i18next';
import { protectionWords } from '../builds/protection';

export const BackShell: React.FC<{ title: string; lead: string; icon: React.ReactNode; onClose: () => void; children: React.ReactNode }> = ({ title, lead, icon, onClose, children }) => {
  const { t } = useModeText();
  return (
    <div className="pz-dialog-backdrop fixed inset-0 bg-black/70 backdrop-blur-sm z-[60] flex items-center justify-center p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} data-tone="neutral" className="pz-dialog bg-slate-900 border border-slate-700 shadow-2xl w-full max-w-2xl p-5 flex flex-col gap-3 max-h-[88vh] overflow-y-auto text-[11px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="pz-dialog-title text-sm font-bold flex items-center gap-2">
              {icon} {title}
            </h3>
            <p className="pz-quiet opacity-80 mt-1">{lead}</p>
          </div>
          <button type="button" onClick={onClose} className="opacity-70 hover:opacity-100 p-1 cursor-pointer" aria-label={t('studioHome.close')}>
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

export const BackProblem: React.FC<{ text: string | null | undefined; prefix: string; known: string[] }> = ({ text, prefix, known }) => {
  const { tm } = useModeText();
  const p = problemOf(text);
  const {i18n} = useTranslation();
  if (!p) return null;
  if (p.code==='recovery') return <p role="alert" className="text-warn-300">{protectionWords(i18n.language).recovery(p.detail)}</p>;
  const listed = known.includes(p.code);
  return (
    <div role="alert" className="text-[11px]">
      <p className="flex items-start gap-2 font-semibold">
        <AlertTriangle className="w-3.5 h-3.5 mt-px text-amber-500 shrink-0" aria-hidden="true" />
        {listed ? tm(`${prefix}.${p.code}`) : tm(`${prefix}.other`)}
      </p>
      <MoreDetails>{p.detail}</MoreDetails>
    </div>
  );
};
