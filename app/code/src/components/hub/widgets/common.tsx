import React from 'react';
import type { ActiveTab } from '../../../types';
import type { HealthTab } from '../../health/HealthModule';

/** Where a number leads: a screen (and Diagnostics' tab), or nowhere while that screen is locked. */
export type GoTo = (tab: ActiveTab, healthTab?: HealthTab) => void;

/** A number or a line that opens its module; plain text when there is nowhere to go. */
export const Go: React.FC<{ to?: () => void; title?: string; className?: string; part?: string; children: React.ReactNode }> = ({ to, title, className = '', part, children }) =>
  to ? (
    <button type="button" onClick={to} title={title} className={`hub-link ${className}`} data-part={part}>
      {children}
    </button>
  ) : (
    <span className={className} data-part={part}>{children}</span>
  );

/** "3 days ago", "in 2 hours", in the app's language. */
export const ago = (secs: number, lang: string): string => {
  const diff = secs - Date.now() / 1000;
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  const abs = Math.abs(diff);
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  return rtf.format(Math.round(diff / 86400), 'day');
};

export const Muted: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="pz-quiet text-xs text-slate-400 leading-relaxed">{children}</p>;
