import { ArrowUp, MessagesSquare } from 'lucide-react';
import { Thread, useThread } from './Dialogue';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '@tauri-apps/api/core';
import { Button } from '../../theme/ui';
import { TauriService } from '../../services/tauri';
import { doctorSnapshot, toolWord } from './doctorSnapshot';
import { issueText } from '../../i18n/backendText';
import type { HealthIssue, ModInfo, HealthReport } from '../../types';
import { gptError, gptWords, summaryForGpt, chooseModel, type Model } from './chatGpt';

type Action = 'login' | 'logout' | 'status' | 'ask';
interface Response { models?:Model[]; connected: boolean; plan?: string; reply?: string; used?: string[]; refs?: number[] }

export function ChatGptPanel({ report, mods, inspect, search }: { report: HealthReport | null; mods: ModInfo[]; inspect?: (issue: HealthIssue) => void; search?: string }) {
  const { t,i18n } = useTranslation();
  const words = gptWords[i18n.language.split('-')[0]] ?? gptWords.en;
  const [title, about, login, logout, connected, check, browser, stop, send, add, notice, hint, advice, clear] = words;
  const [account, setAccount] = useState<Response>();
  const [choice,choose]=useState('');
  const [level,setLevel]=useState('');
  const models=account?.models ?? [];
  const {selected,effort,unavailable}=chooseModel(models,choice,level);
  const [busy, setBusy] = useState<Action>();
  const [error, setError] = useState('');
  const [prompt, edit] = useState('');
  const [reply, answer] = useState('');
  const [profile, share] = useState(false);
  const [sources, showSources] = useState<HealthIssue[]>([]);
  const [reads, allow] = useState(false);
  const [used, tools] = useState<string[]>([]);
  const [attach, include] = useState(false);
  const pending = useRef(false);
  const summary = summaryForGpt(report, words);

  const thread = useThread(prompt,attach ? summary : '');
  const message = thread.message;
  const resetAccess=()=>{ include(false);share(false);allow(false); };
  const ready = account?.connected && selected && !unavailable && prompt.trim() && (!profile || (report && !report.partial)) && (!attach || summary) && message.length <= 8000;

  async function request(action: Action) {
    if (pending.current || (action === 'ask' && !ready)) return;
    pending.current = true;
    setBusy(action);
    setError('');
    if (action === 'ask' || action === 'status') resetAccess();
    try {
      const snapshot = action === 'ask' && profile && report ? doctorSnapshot(mods, report) : null;
      const data = await invoke<Response>('studio_gpt_cmd', { action, model:action==='ask'?selected?.id:null, effort:action==='ask' && effort ? effort : null, prompt: action === 'ask' ? message : null, allowReads: action === 'ask' && reads, profileRead: snapshot?.data ?? null });
      if (action === 'ask') {
        if(data.reply){
          answer(data.reply);
          thread.append(data.reply,selected?.name || selected?.id,effort || selected?.defaultEffort);
          edit('');
          tools(data.used ?? []);
          showSources(snapshot ? (data.refs ?? []).map(i => snapshot.ordered[i]).filter(Boolean) : []);
        }
      } else setAccount(data);
      if (action === 'logout') { choose('');setLevel(''); thread.clear(); edit(''); answer(''); include(false); allow(false); tools([]); share(false); showSources([]); }
    } catch (e) {
      if (String(e) === 'login' || String(e) === 'blocked') setAccount(undefined);
      setError(String(e));
    } finally {
      pending.current = false;
      setBusy(undefined);
    }
  }

  return <details className="pz-card border border-line-soft p-3 text-sm" data-object="chatgpt"
    onToggle={e => { if (e.currentTarget.open && !account && !busy) void request('status'); }}>
    <summary className="cursor-pointer font-bold"><MessagesSquare size={18}/>{title}</summary>
    <div className="flex flex-col gap-2 pt-2">
      {!account?.connected && <p>{about}</p>}
      <div className="doc-account">
        {account?.connected && <strong title={about}>{connected} · ChatGPT {account.plan}</strong>}
        {busy ? <>
          <span role="status">{busy === 'login' ? browser : words[20]}</span>
          {(busy === 'ask' || busy === 'login') && <Button tone="neutral" type="button" size="sm" onClick={() => void invoke('studio_gpt_cmd', {action:'cancel', prompt:null}).catch(() => setError('failed'))}>{stop}</Button>}
        </> : <>
          {account?.connected
            ? <Button tone="neutral" type="button" size="sm" onClick={() => void request('logout')}>{logout}</Button>
            : <Button tone="neutral" type="button" size="sm" onClick={() => void request('login')}>{login}</Button>}
          <Button tone="neutral" type="button" kind="quiet" size="sm" onClick={() => void request('status')}>{check}</Button>
        </>}
      </div>
      {account?.connected && (models.length ? <div className="doc-models">
        <label>{t('doctorFlow.model')}
          <select className="pz-input" value={selected?.id ?? ''} disabled={!!busy} onChange={e=>{resetAccess();choose(e.target.value);setLevel('');setError('');}}>
            {!selected && <option disabled value="">—</option>}
            {models.map(m=><option key={m.id} value={m.id}>{m.name || m.id}</option>)}
          </select>
        </label>
        {selected && (!!selected.efforts.length || unavailable) && <label>{t('doctorFlow.effort')}
          <select className="pz-input" value={unavailable?'missing':effort} disabled={!!busy} onChange={e=>{setLevel(e.target.value);setError('');}}>
            {unavailable && <option disabled value="missing">—</option>}
            <option value="">{t('doctorFlow.auto')}{selected.defaultEffort && ' · '+t('doctorFlow.'+selected.defaultEffort,{defaultValue:selected.defaultEffort})}</option>
            {selected.efforts.map(e=><option key={e} value={e}>{t('doctorFlow.'+e,{defaultValue:e})}</option>)}
          </select>
        </label>}
        {unavailable && <small role="status">{t('doctorFlow.selection')}</small>}
      </div> : <small role="status">{t('doctorFlow.selection')}</small>)}
      {error && <div role="alert">{error==='selection'?t('doctorFlow.selection'):gptError(error, words)}
        {['missing','upgrade'].includes(error) && <Button tone="neutral" type="button" kind="quiet" size="sm" onClick={() => void TauriService.openExternalUrl('https://developers.openai.com/codex/cli/')}>{words[26]} ↗</Button>}
      </div>}
      {(account?.connected || prompt || reply) && <>
        <Thread thread={thread} busy={busy==='ask'} edit={text=>edit(prompt ? prompt+' '+text : text)} clear={()=>{edit('');answer('');include(false);allow(false);share(false);tools([]);showSources([]);}}>
        {reply && <section className="doc-refs" aria-live="polite">
          <strong>{advice}</strong>
          {used.length > 0 && <p className="text-xs">{words[29]} · {used.map(name => words[toolWord[name]]).join(' · ')}</p>}
          {inspect && sources.length > 0 && (sources.every(i => report?.issues.includes(i)) ?
            <details><summary className="cursor-pointer">{words[40]} · {sources.length}</summary>
              <ul className="max-h-48 overflow-auto">{sources.map((i, index) =>
                <li key={index}><Button size="sm" kind="quiet" type="button" onClick={() => inspect(i)}>{issueText(i)} ↗</Button></li>)}</ul>
            </details> : <p>{words[42]}</p>)}
        </section>}
        </Thread>
        <div className="doc-compose">
        {search && <Button size="sm" kind="quiet" type="button" disabled={!!busy || !!prompt} onClick={() => edit(search)}>{words[41]} · {search}</Button>}
        <textarea className="pz-input w-full resize-y min-h-16" rows={2} placeholder={hint} aria-label={hint} value={prompt} disabled={!!busy} maxLength={8000} onKeyDown={e=>{if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing){e.preventDefault();void request('ask');}}} onChange={e => edit(e.target.value)} />
        <div className="doc-controls">
        <details open={attach || profile || reads || undefined}><summary className="cursor-pointer text-xs">{add} · MCP</summary>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={attach} disabled={!!busy} onChange={e => include(e.target.checked)} />
          {add}
        </label>
        {attach && <pre aria-live="polite" className="whitespace-pre-wrap break-words border border-line-soft rounded p-2">{summary || words[24]}</pre>}
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={reads} disabled={!!busy} onChange={e => allow(e.target.checked)} />
          {words[28]}
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={profile} disabled={!!busy} onChange={e => share(e.target.checked)} />
          {words[35]}
        </label>
        {profile && !attach && (!report || report.partial) && <p role="status">{words[24]}</p>}
        </details>
        {message.length > 8000 && <div role="alert">{words[34]}</div>}

          {attach && summary && <Button tone="neutral" type="button" size="sm" disabled={!!busy || message.length > 8000} onClick={() => { edit([prompt.trim(),summary].join('\n\n')); include(false); }}>{words[33]}</Button>}
          <Button tone="neutral" type="button" size="sm" kind="quiet" disabled={!!busy} onClick={() => { edit(''); include(false); allow(false); share(false); }}>{clear}</Button>
          <Button tone="neutral" className="doc-send" type="button" size="sm" disabled={!!busy || !ready} onClick={() => void request('ask')}><ArrowUp size={15}/>{send}</Button>
        </div>
        </div>
        <p className="text-xs">{notice}</p>
      </>}
    </div>
  </details>;
}
