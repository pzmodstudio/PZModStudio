import React from 'react';
import { KitFrame } from './KitFrame';
import { btnTone, type BtnTone } from './btnTone';

/** Shared building blocks: they carry only theme classes, the look lives in theme/*.css. */

export type Surface = 'glass' | 'paper' | 'solid';

type PanelProps = React.HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'section' | 'article' | 'aside';
  surface?: Surface;
  /** A strip of tape on paper (Survival only). */
  tape?: boolean;
};

/** A panel; with a kit look on it is drawn in the kit's frame (KitFrame), else as before. */
export const Panel: React.FC<PanelProps> = ({ as, surface = 'glass', tape, className = '', ...rest }) => (
  <KitFrame as={as} kind="panel" {...rest} className={`pz-panel pz-surface-${surface}${tape ? ' pz-tape' : ''} ${className}`} />
);

export type ButtonKind = 'primary' | 'pill' | 'quiet';
const SIZES = { sm: 'px-3 py-1.5 text-[11px]', md: 'px-4 py-2 text-xs', lg: 'px-6 py-2.5 text-sm' } as const;

export const Button = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: ButtonKind; size?: keyof typeof SIZES; tone?: BtnTone }
>(({ kind = 'pill', size = 'md', className = '', type = 'button', tone, ...rest }, ref) => (
  // Its meaning for a kit (data-tone): the one given, else read from its variant and classes; a
  // data-tone passed in wins.
  <button ref={ref} type={type} data-tone={btnTone({ tone, kind, className })} {...rest} className={`pz-btn pz-button pz-btn-${kind}${kind === 'primary' ? ' pz-kit-btn' : ''} ${SIZES[size]} ${className}`} />
));
Button.displayName = 'Button';

/** A section heading: condensed caps with a small diamond in Survival, plain bold in Classic. */
export const Heading: React.FC<{ as?: 'h2' | 'h3' | 'h4'; className?: string; children: React.ReactNode; right?: React.ReactNode }> = ({
  as: Tag = 'h3',
  className = 'text-xs',
  children,
  right,
}) => (
  <Tag className={`pz-heading ${className}`}>
    <span className="pz-heading-mark" aria-hidden="true" />
    <span className="pz-heading-text min-w-0 flex-1 flex items-center gap-2">{children}</span>
    {right}
  </Tag>
);

export type StampTone = 'bad' | 'ok' | 'warn';
export const Stamp: React.FC<{ tone?: StampTone; children: React.ReactNode; className?: string; title?: string }> = ({ tone = 'bad', children, className = '', title }) => (
  <span title={title} className={`pz-stamp ${tone === 'ok' ? 'pz-stamp-ok' : tone === 'warn' ? 'pz-stamp-warn' : ''} ${className}`}>
    {children}
  </span>
);

export const Badge: React.FC<{ children: React.ReactNode; className?: string; title?: string }> = ({ children, className = '', title }) => (
  <span title={title} className={`pz-badge ${className}`}>
    {children}
  </span>
);

/** The head of a page: icon, title, a short line, and room for actions. */
export const PageHeader: React.FC<{ icon?: React.ReactNode; title: React.ReactNode; blurb?: React.ReactNode; children?: React.ReactNode; className?: string }> = ({
  icon,
  title,
  blurb,
  children,
  className = '',
}) => (
  <Panel data-menu-subject="banner" className={`pz-workhead px-4 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 ${className}`}>
    {icon}
    <h1 className="pz-page-title text-base font-bold text-slate-100">{title}</h1>
    {blurb && <span className="pz-subtitle text-[11px] text-slate-400">{blurb}</span>}
    {children}
  </Panel>
);
