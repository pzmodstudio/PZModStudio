import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../theme/ui';
import { getWins, winMinimise } from '../../services/windows';
import { goTo } from '../common/goTo';
import { blocks, draftEditors, eligible } from '../dev/luaDraft';

import { projectBlocks, withinLimits, type Proposal } from '../dev/projectDraft';

export function Draft({ reply }: { reply: string }) {
  const { t } = useTranslation();
  const [copy, setCopy] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const files = projectBlocks(reply);
  const list = blocks(reply);
  if (files) return <div className="grid gap-2 mt-2">
    {!files.length || !withinLimits(files) ? <p role="alert">{t('projectDraft.incomplete')}</p> : <>
      <ul className="text-xs font-mono break-all">{files.map((file,i)=><li key={i}>{file.path}</li>)}</ul>
      <Button type="button" size="sm" tone="neutral" disabled={busy} onClick={()=>void review(files)}>{t('projectDraft.review')} · {files.length}</Button>
      {failed && <small role="alert">{t('luaDraft.failed')}</small>}
    </>}
  </div>;
  if (!list.length) return null;
  async function review(code: Proposal) {
    if (busy || (typeof code === 'string' ? !eligible(code) : !withinLimits(code))) return;
    setBusy(true);
    setFailed(false);
    try {
      const tab = await goTo({ screen: 'DEVELOPER', target: 'devtab.new' });
      if (!tab?.isConnected || tab.matches(':disabled')) { setFailed(true); return; }
      tab.click();
      const field = await goTo({ target: 'dev.draftEditor' });
      const receive = field?.isConnected && !field.matches(':disabled,[aria-disabled="true"]') ? draftEditors.get(field) : undefined;
      if (receive) {
        receive(code);
        const win = getWins().wins.find(w => w.kind === 'doctor');
        if (win) winMinimise(win.id);
      }
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return <div className="grid gap-2 mt-2">
    {list.map((code, index) => <div key={index} className="flex items-center gap-2 flex-wrap">
      {list.length > 1 && <small>Lua {index+1}/{list.length}</small>}
      <Button type="button" size="sm" tone="neutral" disabled={busy || !eligible(code)} onClick={() => void review(code)}>{t('luaDraft.review')}</Button>
      <Button type="button" size="sm" tone="neutral" onClick={() => void navigator.clipboard.writeText(code).then(() => setCopy(index), () => setCopy(-1))}>{t(copy === index ? 'companion.copied' : 'companion.copy')}</Button>
      {!eligible(code) && <small>{t('luaDraft.limit')}</small>}
    </div>)}
    {copy === -1 && <small role="status">{t('wikiLab.fallback')}</small>}
    {failed && <small role="alert">{t('luaDraft.failed')}</small>}
  </div>;
}
