import { useTranslation } from 'react-i18next';
import { ShieldCheck } from 'lucide-react';
import { Button } from '../../theme/ui';
import { openGameBuilds, type GameBuildsView } from './gameBuilds';
import { protectionState, protectionWords } from './protection';

export function UpdateProtection({view}:{view:GameBuildsView}) {
  const {i18n}=useTranslation();
  const w=protectionWords(i18n.language);
  const {waiting,busy,copy}=protectionState(view);
  return <details key={String(waiting)+String(busy)} open={waiting || busy || undefined} className="pz-card pz-card-s border border-line-soft space-y-2 p-3">
    <summary className="font-bold cursor-pointer"><ShieldCheck size={15} className="inline text-info" aria-hidden="true"/> {w.title} · {view.installed_version} {waiting && <span className="text-warn-300"> · {w.queued}</span>}</summary>
    {view.steam?.target_build_id && view.steam.target_build_id!==view.steam.build_id && <div>{w.next} · {view.steam.target_build_id}</div>}
    {busy && <p role="status" className="text-warn-300">{w.busy}</p>}
    <p>{w.steps} {w.full}</p>
    {copy && <p className="text-info">{w.found}</p>}
    <div className="flex flex-wrap gap-2">
      <Button size="sm" disabled={busy || view.game_running} onClick={()=>openGameBuilds('freeze')}>1 · {w.freeze}</Button>
      <Button size="sm" kind={copy?'primary':undefined} onClick={()=>openGameBuilds('sessions')}>2 · {w.session}</Button>
      <Button size="sm" onClick={()=>openGameBuilds('ready')}>{w.review}</Button>
    </div>
    {view.steam && <p className="text-ink-3">{w.steam}</p>}
  </details>;
}
