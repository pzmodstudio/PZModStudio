import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { BACKEND_ERROR_EVENT, BackendErrorDetail, explainError } from '../../services/tauri';
import { useTranslation } from 'react-i18next';
import { leaveDelay } from '../../theme/leaving';

interface ToastItem extends BackendErrorDetail {
  id: number;
}

const MAX_VISIBLE = 4;

/** Shows every failed backend operation reported through TauriService (reportBackendError). */
export const BackendErrorToasts: React.FC = () => {
  const { t } = useTranslation();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  // A toast closing: marked data-leaving for a kit's exit, then gone (at once without a kit).
  const [leaving, setLeaving] = useState<number[]>([]);
  const dismissRef = useRef((id: number) => {
    const gone = () => {
      setToasts((prev) => prev.filter((x) => x.id !== id));
      setLeaving((prev) => prev.filter((x) => x !== id));
    };
    const wait = leaveDelay();
    if (!wait) return gone();
    setLeaving((prev) => (prev.includes(id) ? prev : [...prev, id]));
    window.setTimeout(gone, wait);
  });
  const dismiss = dismissRef.current;

  useEffect(() => {
    let nextId = 0;
    const onError = (e: Event) => {
      const detail = (e as CustomEvent<BackendErrorDetail>).detail;
      const id = nextId++;
      setToasts((prev) => [...prev, { ...detail, id }].slice(-MAX_VISIBLE));
    };
    window.addEventListener(BACKEND_ERROR_EVENT, onError);
    return () => {
      window.removeEventListener(BACKEND_ERROR_EVENT, onError);
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div style={{ bottom: 'calc(1rem + var(--pz-taskbar-bottom, 0px))' }} className="fixed right-4 z-[100] flex flex-col gap-2 w-96 max-w-[calc(100vw-2rem)]" role="status" aria-live="assertive">
      {toasts.map((item) => (
        <div key={item.id} role="alert" data-tone="error" data-leaving={leaving.includes(item.id) ? 'true' : undefined} className="pz-toast pz-toast-s flex items-start gap-3 p-3 border border-red-500/40 bg-red-950/90 text-red-100 shadow-lg">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-red-400" aria-hidden="true" />
          <div className="flex-1 min-w-0">
            <div className="text-xs font-bold">{t('backend.failed', { action: t(`backend.actions.${item.action}`, { defaultValue: item.action }) })}</div>
            <div className="text-[11px] opacity-90 break-words">{explainError(item.message)}</div>
          </div>
          <button data-tone="neutral"
            type="button"
            onClick={() => dismiss(item.id)}
            className="pz-btn pz-btn-icon p-1 rounded border border-red-400/50 text-red-100 hover:text-white hover:bg-red-800/60 cursor-pointer"
            title={t('backend.dismiss')}
            aria-label={t('backend.dismiss')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
