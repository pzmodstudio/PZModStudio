import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Copy, X } from 'lucide-react';
import { draftWords } from './draftWords';
import { authorFailure, cleanDraft } from './healthDraft';

export type Draft = { kind: 'assistant'; text: string } | { kind: 'author'; load: () => Promise<string>; localized?: boolean };

export function DraftPreview({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const words = draftWords(i18n.language);
  const title = t(draft.kind === 'assistant' ? 'assistant.copy' : 'health.authorNote.button');
  const dialog = useRef<HTMLDialogElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState<string | null>(draft.kind === 'assistant' ? draft.text : null);
  const [error, setError] = useState<ReturnType<typeof authorFailure> | null>(null);
  const [status, setStatus] = useState<'ready' | 'copying' | 'copied' | 'failed'>('ready');
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    let live = true;
    if (draft.kind === 'author') {
      void draft.load().then((note) => {
        if (!live) return;
        if (!note.trim()) setError('identical');
        else setText(cleanDraft(note));
      }).catch((err) => { if (live) setError(authorFailure(err)); });
    }
    return () => {
      live = false;
      node.close();
    };
  }, [draft]);
  const copy = async () => {
    if (!text?.trim() || status === 'copying') return;
    setStatus('copying');
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      setStatus('failed');
      editor.current?.focus();
      editor.current?.select();
    }
  };
  return (
    <dialog ref={dialog} data-object="diagnostic-draft" data-tone="neutral" aria-label={title} onCancel={onClose}
      className="pz-dialog pz-dialog-s m-auto w-[min(44rem,92vw)] max-h-[90vh] overflow-auto rounded-xl bg-surface-up border border-line-soft text-ink-1 shadow-2xl p-5 backdrop:bg-black/70">
      <div className="flex items-center justify-between gap-3">
        <h3 className="pz-dialog-title font-bold text-sm">{title}</h3>
        <button type="button" onClick={onClose} aria-label={t('dialogs.keep.close')} className="p-1 cursor-pointer"><X className="w-4 h-4" aria-hidden="true" /></button>
      </div>
      <p className="text-xs text-ink-3 my-3">{draft.kind === 'author' && !draft.localized && words.author + ' '}{words.preview}</p>
      {error ? <p role="alert" className="text-xs text-warn-300">{words[error]}</p> : text === null ?
        <p role="status" className="text-xs">{words.preparing}</p> :
        <textarea ref={editor} aria-label={words.open} spellCheck={false} readOnly={status === 'copying'} value={text}
          className="block w-full h-[42vh] min-h-32 resize-y p-3 rounded-md border border-line-soft bg-surface-deep text-ink-1 text-xs leading-relaxed font-mono"
          onChange={(event) => { setText(event.target.value); setStatus('ready'); }} />}
      <div className="flex flex-wrap gap-2 mt-4 items-center justify-end">
        <span role="status" className="mr-auto flex gap-1 items-center text-xs">
          {status === 'copied' && <><CheckCircle2 className="w-4 h-4 text-good-300" aria-hidden="true" />{words.copied}</>}
          {status === 'failed' && <span className="text-warn-300">{words.copyFailed}</span>}
        </span>
        <button type="button" data-tone="neutral" className="pz-btn pz-pill-s text-xs px-3 py-2 cursor-pointer" onClick={onClose}>{t('dialogs.keep.close')}</button>
        {!error && <button type="button" data-tone="go" className="pz-btn pz-btn-primary pz-go-s inline-flex items-center gap-1.5 text-xs px-3 py-2 cursor-pointer disabled:opacity-50"
          disabled={!text?.trim() || status === 'copying'} onClick={() => void copy()}>
          <Copy className="w-3.5 h-3.5" aria-hidden="true" />{words.copy}
        </button>}
      </div>
    </dialog>
  );
}
