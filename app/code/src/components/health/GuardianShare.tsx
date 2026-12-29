import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../theme/ui';
import type { GuardianReview } from './GuardianPanel';
import { compareShare, maxShareBytes, shareInventory, shareText } from './GuardianShareData';
import { guardianShareWords } from './GuardianShareWords';

export function GuardianShare({review}:{review:GuardianReview}) {
  const { i18n } = useTranslation();
  const w = guardianShareWords(i18n.language);
  const [show, setShow] = useState(false);
  return <details className="mt-2 border-t border-line-soft pt-2" onToggle={e=>setShow(e.currentTarget.open)}>
    <summary className="cursor-pointer font-medium">{w.title}</summary>
    {show && <ShareBody review={review} w={w}/>}
  </details>;
}

function ShareBody({review,w}:{review:GuardianReview;w:ReturnType<typeof guardianShareWords>}) {
  const report = useMemo(()=>shareInventory(review),[review]);
  const text = useMemo(()=>shareText(report),[report]);
  const [copyState, setCopyState] = useState<'copied'|'manual'>();
  const [pasted, setPasted] = useState('');
  const [result, setResult] = useState<ReturnType<typeof compareShare>>();
  const copy = async () => {
    if(!text) return;
    try { await navigator.clipboard.writeText(text); setCopyState('copied'); }
    catch { setCopyState('manual'); }
  };
  const field = 'pz-input pz-field w-full p-2 text-xs font-mono';
  return <div className="mt-2 space-y-2">
    <p>{w.help}</p>
    {text ? <>
      <textarea aria-label={w.copy} className={field} readOnly rows={2} value={text} onFocus={e=>e.currentTarget.select()} />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" tone="neutral" onClick={copy}>{w.copy}</Button>
        {copyState && <span role="status">{w[copyState]}</span>}
      </div>
    </> : <p role="alert">{w.invalid}</p>}
    <label className="block">{w.paste}
      <textarea className={field} rows={3} spellCheck={false} autoCorrect="off" autoCapitalize="off" value={pasted}
        onChange={e=>{
          const value=e.currentTarget.value;
          setPasted(value.length>maxShareBytes?'':value);
          setResult(value.length>maxShareBytes?null:undefined);
        }} />
    </label>
    <Button size="sm" tone="go" disabled={!pasted.trim()} onClick={()=>setResult(compareShare(report,pasted))}>{w.compare}</Button>
    {result===null && <p role="alert">{w.invalid}</p>}
    {(!report[1] || result?.complete===false) && <p role="status" className="text-warn-300">{w.partial}</p>}
    {result && (result.differences.length ?
      <ul className="max-h-[24vh] overflow-auto divide-y divide-line-soft" tabIndex={0} aria-label={w.compare}>
        {result.differences.map(({id,file,state})=><li key={id+'/'+file} className="py-1 break-all">
          <strong>{w[state]}</strong> · <bdi>{id}</bdi> · <code>{file}</code>
        </li>)}
      </ul> : result.complete && <p role="status">{result.empty?w.empty:w.same}</p>)}
  </div>;
}
