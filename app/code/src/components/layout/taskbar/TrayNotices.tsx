import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { clearNotices, useTrayNotices } from '../../../services/taskbar';
import { explainError } from '../../../services/tauri';

/** The notices and failures the toasts showed this session, newest first. */
export const TrayNotices: React.FC<{ side: 'bottom' | 'top'; right: number; onClose: () => void }> = ({ side, right, onClose }) => {
  const { t, i18n } = useTranslation();
  const { list } = useTrayNotices();
  const box = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const onDown = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      if (!box.current?.contains(el) && !el.closest?.('[aria-haspopup="dialog"]')) onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [onClose]);

  const time = new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' });
  return (
    <div
      ref={box}
      role="dialog"
      tabIndex={-1}
      aria-label={t('taskbar.noticesTitle')}
      style={{ right }}
      className={`pz-menu pz-float pz-tray-pop absolute z-[96] w-[24rem] max-w-[calc(100vw-1rem)] max-h-[min(24rem,60vh)] flex flex-col rounded-xl border border-slate-700 bg-slate-900/98 shadow-2xl outline-none ${side === 'bottom' ? 'bottom-full mb-2' : 'top-full mt-2'}`}
    >
      <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-800">
        <span className="flex-1 text-xs font-bold text-slate-200">{t('taskbar.noticesTitle')}</span>
        <button type="button" onClick={clearNotices} className="px-2 py-0.5 rounded text-[11px] text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer">
          {t('taskbar.clear')}
        </button>
        <button type="button" onClick={onClose} aria-label={t('help.close')} className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer">
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
      <ul className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {list.length === 0 && <li className="pz-quiet px-1 py-2 text-[11px] text-slate-500">{t('taskbar.noticesNone')}</li>}
        {list.map((n) => (
          <li key={n.id} className={`pz-list-row flex items-start gap-2 p-2 border text-[11px] ${n.error ? 'border-red-500/30 bg-red-950/40 text-red-100' : 'border-emerald-500/25 bg-emerald-950/30 text-emerald-100'}`}>
            {n.error ? <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-red-400" aria-hidden="true" /> : <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-emerald-400" aria-hidden="true" />}
            <div className="flex-1 min-w-0 break-words">
              {n.error ? (
                <>
                  <div className="font-bold">{t('backend.failed', { action: t(`backend.actions.${n.text}`, { defaultValue: n.text }) })}</div>
                  {n.message && <div className="text-red-200/90">{explainError(n.message)}</div>}
                </>
              ) : (
                n.text
              )}
            </div>
            <span className="shrink-0 font-mono text-[10px] text-slate-500">{time.format(n.at)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
