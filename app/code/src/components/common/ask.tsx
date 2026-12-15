import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, Copy, HelpCircle, Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { leaveDelay } from '../../theme/leaving';
import { playUi } from '../../services/uiSound';

/**
 * The app's own question, message and text-box dialogs, in place of the browser's confirm, alert
 * and prompt (which show "tauri.localhost says", ignore the theme, the text size and "fewer
 * effects", cannot mark what has no way back and cannot be copied from). One at a time, in the
 * order asked; <AskHost/> (mounted once in App) draws them. Esc is Cancel, the keyboard stays in
 * the dialog and goes back where it was when it closes.
 */
export interface AskOptions {
  title?: string;
  body: string;
  /** The button that goes ahead; "OK" when not given. */
  confirm?: string;
  cancel?: string;
  /** Deletes or replaces something: the go-ahead button is red, Cancel has the keyboard. */
  danger?: boolean;
}
export interface AskTextOptions extends AskOptions {
  value?: string;
  placeholder?: string;
}
export interface TellOptions {
  title?: string;
  body: string;
  /** An error gets the warning look and a Copy button. */
  tone?: 'info' | 'error';
  ok?: string;
}

type Request =
  | { id: number; kind: 'ask'; opts: AskOptions; resolve: (v: boolean) => void }
  | { id: number; kind: 'text'; opts: AskTextOptions; resolve: (v: string | null) => void }
  | { id: number; kind: 'tell'; opts: TellOptions; resolve: () => void };

let queue: Request[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const push = (r: Request) => {
  queue = [...queue, r];
  emit();
};
const finish = (id: number) => {
  queue = queue.filter((r) => r.id !== id);
  emit();
};

/** Asks a yes/no question; resolves true on the go-ahead, false on Cancel, Esc or a click outside. */
export const ask = (opts: AskOptions | string): Promise<boolean> =>
  new Promise((resolve) => push({ id: nextId++, kind: 'ask', opts: typeof opts === 'string' ? { body: opts } : opts, resolve }));

/** Asks for a line of text; resolves the text (maybe empty) on OK, null on Cancel. */
export const askText = (opts: AskTextOptions | string, value?: string): Promise<string | null> =>
  new Promise((resolve) =>
    push({ id: nextId++, kind: 'text', opts: typeof opts === 'string' ? { body: opts, value } : { value, ...opts }, resolve }),
  );

/** Shows a message with one button; resolves once it is closed. A message that is not an error and needs no reading is a reportNotice toast instead. */
export const tell = (opts: TellOptions | string): Promise<void> =>
  new Promise((resolve) => push({ id: nextId++, kind: 'tell', opts: typeof opts === 'string' ? { body: opts, tone: 'error' } : opts, resolve }));

/** A message that is not an error but has to be read before going on (what to do first, what was left out). */
export const inform = (body: string, title?: string): Promise<void> => tell({ body, title, tone: 'info' });

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const front = () => queue[0] ?? null;

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const AskHost: React.FC = () => {
  const req = useSyncExternalStore(subscribe, front, front);
  if (!req) return null;
  return createPortal(<AskDialog key={req.id} req={req} />, document.body);
};

const AskDialog: React.FC<{ req: Request }> = ({ req }) => {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const [text, setText] = useState(req.kind === 'text' ? (req.opts.value ?? '') : '');
  const [copied, setCopied] = useState(false);
  const danger = req.kind !== 'tell' && !!req.opts.danger;
  const error = req.kind === 'tell' && req.opts.tone !== 'info';

  // Answered at once; under a kit the dialog stays a moment as data-leaving for its exit.
  const [leaving, setLeaving] = useState(false);
  const answered = useRef(false);
  const close = (go: boolean) => {
    if (answered.current) return;
    answered.current = true;
    playUi('dialog-close');
    const wait = leaveDelay();
    if (wait) {
      setLeaving(true);
      window.setTimeout(() => finish(req.id), wait);
    } else finish(req.id);
    if (req.kind === 'ask') req.resolve(go);
    else if (req.kind === 'text') req.resolve(go ? text : null);
    else req.resolve();
  };
  const latest = useRef(close);
  latest.current = close;

  // The keyboard comes back where it was; Esc is Cancel before anything behind sees it.
  useEffect(() => playUi(error ? 'error' : 'dialog-open'), [error]);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const first = box.current?.querySelector<HTMLElement>('[data-ask-start]');
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        latest.current(false);
        return;
      }
      if (e.key !== 'Tab' || !box.current) return;
      const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (items.length === 0) return;
      const at = items.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey ? (at <= 0 ? items.length - 1 : at - 1) : at === items.length - 1 || at < 0 ? 0 : at + 1;
      e.preventDefault();
      e.stopImmediatePropagation();
      items[next].focus();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      if (before && before.isConnected) before.focus();
    };
  }, []);

  const title = req.opts.title;
  const Icon = req.kind === 'tell' ? (error ? AlertTriangle : Info) : danger ? AlertTriangle : HelpCircle;
  const iconTone = danger || error ? 'text-red-400' : 'text-sky-400';
  const okLabel = req.kind === 'tell' ? (req.opts.ok ?? t('dialogs.ask.ok')) : (req.opts.confirm ?? t('dialogs.ask.ok'));
  const labelId = `pz-ask-${req.id}`;

  return (
    <div
      data-window-keep
      data-leaving={leaving ? 'true' : undefined}
      className="pz-ask pz-dialog-backdrop fixed inset-0 bg-black/70 backdrop-blur-sm z-[150] flex items-center justify-center p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close(false);
      }}
    >
      <div
        ref={box}
        role={req.kind === 'tell' && error ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={labelId}
        data-tone={danger ? 'danger' : error ? 'error' : 'neutral'}
        data-leaving={leaving ? 'true' : undefined}
        className={`pz-dialog pz-dialog-s bg-slate-900 border shadow-2xl w-full max-w-md p-5 space-y-4 ${danger || error ? 'border-red-500/40' : 'border-slate-700'}`}
      >
        <div className="flex items-start gap-3">
          <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${iconTone}`} aria-hidden="true" />
          <div className="min-w-0 flex-1 space-y-1.5">
            {title && (
              <h3 id={labelId} className="pz-dialog-title text-sm font-bold text-slate-100">
                {title}
              </h3>
            )}
            <p
              id={title ? undefined : labelId}
              className="pz-body pz-dialog-body text-xs text-slate-200 whitespace-pre-wrap break-words select-text cursor-text max-h-[50vh] overflow-y-auto pr-1"
            >
              {req.opts.body}
            </p>
          </div>
        </div>
        {req.kind === 'text' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              close(true);
            }}
          >
            <input
              data-ask-start
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={req.opts.placeholder}
              aria-labelledby={labelId}
              className="pz-input pz-field w-full px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
            />
          </form>
        )}
        <div className="pz-dialog-actions flex flex-wrap justify-end gap-2">
          {error && (
            <button data-tone="good"
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(req.opts.body).then(() => setCopied(true), () => undefined);
              }}
              className="pz-btn pz-btn-quiet mr-auto inline-flex items-center gap-1 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
              {copied ? t('dialogs.ask.copied') : t('dialogs.ask.copy')}
            </button>
          )}
          {req.kind !== 'tell' && (
            <button data-tone="neutral"
              type="button"
              {...(danger && req.kind === 'ask' ? { 'data-ask-start': true } : {})}
              onClick={() => close(false)}
              className="pz-btn px-3 py-1.5 rounded-md border border-slate-700 text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              {req.opts.cancel ?? t('dialogs.ask.cancel')}
            </button>
          )}
          <button
            type="button"
            data-tone={danger ? 'danger' : 'go'}
            {...(req.kind === 'tell' || (req.kind === 'ask' && !danger) ? { 'data-ask-start': true } : {})}
            onClick={() => close(true)}
            className={
              danger
                ? 'pz-btn pz-btn-danger px-3 py-1.5 rounded-md bg-red-700 hover:bg-red-600 text-xs font-semibold text-white cursor-pointer'
                : 'pz-btn pz-btn-primary pz-go-s px-3 py-1.5 rounded-md bg-emerald-700/80 hover:bg-emerald-600 text-xs font-semibold text-emerald-50 cursor-pointer'
            }
          >
            {okLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
