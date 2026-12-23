import type { Span } from '../hubReflow';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

const NOTES_KEY = 'pz_hub_notes';

const readNotes = () => {
  try {
    return localStorage.getItem(NOTES_KEY) ?? '';
  } catch {
    return '';
  }
};
const saveNotes = (v: string) => {
  try {
    localStorage.setItem(NOTES_KEY, v);
  } catch {
    return;
  }
};

export const NotesWidget: React.FC<{ span: Span }> = ({ span }) => {
  const { t } = useTranslation();
  const [first] = useState(readNotes);
  const box = useRef<HTMLTextAreaElement | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const flush = () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    if (box.current) saveNotes(box.current.value);
  };
  useEffect(() => () => {
    if (timer.current !== undefined) flush();
  }, []);
  const later = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 600);
  };
  return (
    <textarea
      ref={box}
      rows={span === 'full' ? 13 : span === 'wide' ? 8 : 5}
      defaultValue={first}
      onInput={later}
      onBlur={() => timer.current !== undefined && flush()}
      placeholder={t('hub.notes.placeholder')}
      aria-label={t('hub.notes.title')}
      spellCheck={false}
      className="hub-notes w-full min-h-[110px] resize-y bg-transparent text-[13px] leading-relaxed outline-none select-text placeholder:text-slate-500"
    />
  );
};
