import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { getWins, winMinimise } from '../../services/windows';
import { Minimize2, Compass, MousePointer2, FolderPlus, Map, ShieldCheck, ArrowUpRight } from 'lucide-react';
import type { ActiveTab } from '../../types';
import { Button } from '../../theme/ui';
import { goTo, SCREEN_LABEL } from '../common/goTo';
import { flashTarget } from '../common/goToFlash';
import { openWikiSearch } from '../../wiki/wikiEvents';
import { AskDoctor } from './AskDoctor';

type Props = ComponentProps<typeof AskDoctor> & { tab: ActiveTab; developer: boolean; profile?: { name: string; id: string } | null };

export function Companion({ tab, developer, profile, ...props }: Props) {
  const { t } = useTranslation();
  const [point, toggle] = useState(false);
  const [label, describe] = useState('');
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!point) return;
    let last: HTMLElement | null = null;
    let clear: (() => void) | undefined;
    const hover = (event: PointerEvent) => {
      if (body.current?.closest('[hidden]')) { toggle(false); return; }
      if (!(event.target instanceof Element)) return;
      if (event.target.closest('[data-window-layer]')) return;
      const el = event.target.closest<HTMLElement>('button, [data-help], [data-goto], [role="tab"], summary');
      if (!el?.closest('.pz-main') || el === last) return;
      clear?.();
      last = el;
      describe((el.getAttribute('aria-label') || el.title || el.innerText || '').trim().slice(0, 85));
      clear = flashTarget(el, 2500);
    };
    const stop = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); toggle(false); }
    };
    document.addEventListener('pointerover', hover);
    window.addEventListener('keydown', stop, true);
    return () => {
      clear?.();
      document.removeEventListener('pointerover', hover);
      window.removeEventListener('keydown', stop, true);
      describe('');
    };
  }, [point, tab]);
  async function dev(id: string) {
    const item = await goTo({screen:'DEVELOPER', target:'devtab.' + id});
    if (item?.isConnected && !item.matches(':disabled')) item.click();
  }
  return <div ref={body} className="doc-shell text-sm">
    <div className="doc-context">
      <Compass size={16} className="shrink-0 text-ink-3" />
      <strong>{t(SCREEN_LABEL[tab])}</strong>
      <span className="truncate text-xs text-ink-3">{profile?.name}</span>
      <Button size="sm" type="button" tone={point ? 'good' : 'neutral'} className="ml-auto shrink-0" aria-pressed={point} onClick={() => toggle(!point)}><MousePointer2 size={14}/>{t('companion.point')}</Button>
      <Button type="button" size="sm" tone="neutral" title={t('doctorFlow.minimise')} aria-label={t('doctorFlow.minimise')} onClick={()=>{
        const win=getWins().wins.find(w=>w.kind==='doctor');
        if(win){ toggle(false);winMinimise(win.id); }
      }}><Minimize2 size={15}/></Button>
    </div>
    {point && <div className="pz-card border border-line-soft p-3 text-xs">{t('companion.pointing')}<strong className="block mt-1">{label}</strong>{label && <Button size="sm" type="button" tone="neutral" onClick={() => openWikiSearch(label)}>Wiki ↗</Button>}</div>}
    <AskDoctor {...props} workshop={
      <div className="mt-3 grid gap-2">
        {!developer && <p className="text-xs">{t('wikiLab.temporary')}</p>}
        {(['new','maps','check'] as const).map((id,i) => {
          const Icon = [FolderPlus, Map, ShieldCheck][i];
          return <Button key={id} type="button" tone="neutral" className="flex gap-2 items-center" onClick={() => void dev(id)}>
            <Icon size={16}/>{id === 'new' ? t('companion.create') : t('developer.tabs.' + id)}<ArrowUpRight className="ml-auto" size={14}/>
          </Button>;
        })}
        {(['HEALTH','MONITOR'] as const).map(screen => <Button key={screen} type="button" tone="neutral" kind="quiet" onClick={() => void goTo({screen})}>{t(SCREEN_LABEL[screen])} ↗</Button>)}
      </div>
    } floating scope={profile ? { id:profile.id, name:profile.name, dir:props.paths.user_zomboid_dir } : undefined}/>
  </div>;
}
