import React from 'react';
import i18next from 'i18next';
import { AlertTriangle } from 'lucide-react';
import { reportBackendError } from '../../services/tauri';

export const BOUNDARY_ACTION = 'Showing the app';

export const CrashFallback: React.FC<{ onReload: () => void }> = ({ onReload }) => (
  <div role="alert" className="h-screen w-screen flex flex-col items-center justify-center gap-3 p-8 text-center text-ink">
    <AlertTriangle className="w-8 h-8 text-warn-300" aria-hidden="true" />
    <div className="text-sm font-bold">{i18next.t('crash.title')}</div>
    <div className="text-xs text-ink-4 max-w-md">{i18next.t('crash.body')}</div>
    <button
      type="button"
      data-tone="neutral"
      onClick={onReload}
      className="pz-btn px-3 py-1.5 rounded-md bg-surface-up hover:bg-surface-hi border border-line-strong text-ink text-xs font-bold cursor-pointer"
    >
      {i18next.t('crash.reload')}
    </button>
  </div>
);

export class RootErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    reportBackendError(BOUNDARY_ACTION, error);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return <CrashFallback onReload={() => window.location.reload()} />;
  }
}
