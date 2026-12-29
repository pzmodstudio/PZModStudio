import { Monitor } from 'lucide-react';
import { Thread, useThread } from './Dialogue';
import { useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useTranslation } from 'react-i18next';
import { Button } from '../../theme/ui';
import type { HealthReport } from '../../types';
import { gptWords, summaryForGpt } from './chatGpt';

export function LocalPanel({ report }: { report: HealthReport | null }) {
  const { t, i18n } = useTranslation();
  const [models, list] = useState<string[]>([]);
  const [model, choose] = useState('');
  const [busy, wait] = useState(false);
  const [failed, fail] = useState(false);
  const [prompt, edit] = useState('');
  const [attach, include] = useState(false);
  const words = gptWords[i18n.language.split('-')[0]] ?? gptWords.en;
  const summary = summaryForGpt(report, words);
  const thread = useThread(prompt,attach ? summary : '');
  const message = thread.message;
  async function run(ask: boolean) {
    wait(true); fail(false);
    try {
      const result = await invoke<{ models?: string[]; reply?: string }>('doctor_local_cmd', {model: ask ? model : null, prompt: ask ? message : null});
      if (ask) { if(result.reply){thread.append(result.reply,model);edit('');} include(false); }
      else {
        const found = result.models ?? [];
        list(found);
        const last = localStorage.getItem('pz_local_model') || '';
        const next=found.includes(model)?model:found.includes(last)?last:found[0]||'';
        if(next!==model){thread.clear();edit('');include(false);}
        choose(next);
        fail(!found.length);
      }
    } catch { fail(true); }
    finally { wait(false); }
  }
  return <details className="pz-card border border-line-soft p-3 text-sm">
    <summary className="cursor-pointer font-semibold"><Monitor size={18}/>{t('companion.local')} · Ollama</summary>
    <div className="mt-3 space-y-3">
      <p className="text-xs">{t('companion.privacy')}</p>
      <Button type="button" size="sm" tone="neutral" disabled={busy} onClick={() => void run(false)}>{t('companion.models')}</Button>
      {busy && <span role="status">{words[20]}</span>}
      {failed && <div role="alert">{t('companion.failed')}</div>}
      {!!models.length && <>
        <select disabled={busy} className="pz-input w-full" aria-label={t('companion.select')} value={model} onChange={e => { thread.clear();edit('');include(false);choose(e.target.value); localStorage.setItem('pz_local_model',e.target.value); }}>
          {models.map(n => <option key={n}>{n}</option>)}
        </select>
        <Thread thread={thread} busy={busy} edit={text=>edit(prompt ? prompt+' '+text : text)} clear={()=>{edit('');include(false);}}/>
        <div className="doc-compose"><textarea className="pz-input w-full" onKeyDown={e=>{if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing){e.preventDefault();if(!busy && model && prompt.trim() && (!attach || summary) && message.length<=8000) void run(true);}}} aria-label={t('companion.ask')} rows={2} disabled={busy} value={prompt} maxLength={8000} onChange={e => edit(e.target.value)}/>
        <div className="doc-controls"><label className="block"><input type="checkbox" checked={attach} disabled={busy} onChange={e => include(e.target.checked)}/> {words[9]}</label>
        {attach && <pre className="whitespace-pre-wrap break-words">{summary || words[24]}</pre>}
        {message.length > 8000 && <p>{words[34]}</p>}
        <Button type="button" className="doc-send" tone="neutral" disabled={busy || !model || !prompt.trim() || (attach && !summary) || message.length > 8000} onClick={() => void run(true)}>{t('companion.ask')}</Button></div></div>
      </>}
    </div>
  </details>;
}
