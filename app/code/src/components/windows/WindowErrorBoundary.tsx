import React from 'react';
import i18next from 'i18next';
import { AlertTriangle } from 'lucide-react';

/** A page that fails to draw breaks its own window, never the app. */
export class WindowErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error('[window]', error);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="pz-quiet h-full flex flex-col items-center justify-center gap-2 p-6 text-center text-xs text-slate-400">
        <AlertTriangle className="w-6 h-6 text-amber-400" aria-hidden="true" />
        {i18next.t('windows.failed')}
      </div>
    );
  }
}
