import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { appArea, winClose, winFocus } from '../../services/windows';
import { DoctorBadge } from './DoctorBadge';

type Point={x:number;y:number};
const key='pz-doctor-avatar';
export function clampAvatar(p:Point,r:ReturnType<typeof appArea>){
  return {x:Math.max(r.x,Math.min(p.x,r.x+r.w-74)),y:Math.max(r.y,Math.min(p.y,r.y+r.h-76))};
}
function initial(){
  const r=appArea();
  try {
    const p=JSON.parse(localStorage.getItem(key) || '{}');
    if(Number.isFinite(p.x) && Number.isFinite(p.y))return clampAvatar(p,r);
  } catch {}
  return clampAvatar({x:r.x+r.w-95,y:r.y+r.h-112},r);
}

export function FloatingDoctor({id}:{id:string}) {
  const {t}=useTranslation();
  const [pos,place]=useState(initial);
  const drag=useRef<Point | undefined>(undefined);
  const moved=useRef(false);
  useEffect(()=>{
    const resize=()=>place(p=>clampAvatar(p,appArea()));
    window.addEventListener('resize',resize);
    const observer=new ResizeObserver(resize);
    const main=document.querySelector('.pz-main');
    if(main)observer.observe(main);
    return ()=>{window.removeEventListener('resize',resize);observer.disconnect();};
  },[]);
  return <div className="doc-float" data-window-keep style={{left:pos.x,top:pos.y}}>
    <button data-tone="go" type="button" title={t('doctorFlow.restore')} aria-label={t('doctorFlow.restore')}
      onPointerDown={e=>{
        if(e.button!==0)return;
        moved.current=false;
        drag.current={x:e.clientX-pos.x,y:e.clientY-pos.y};
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e=>{
        if(!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId))return;
        const x=e.clientX-drag.current.x,y=e.clientY-drag.current.y;
        if(!moved.current && Math.hypot(x-pos.x,y-pos.y)<5)return;
        moved.current=true;
        place(clampAvatar({x,y},appArea()));
      }}
      onPointerUp={()=>{drag.current=undefined;if(moved.current)localStorage.setItem(key,JSON.stringify(pos));}}
      onPointerCancel={()=>{drag.current=undefined;}}
      onClick={e=>{if(!moved.current||e.detail===0)winFocus(id);}}>
      <DoctorBadge/>
    </button>
    <button data-tone="neutral" type="button" title={t('doctor.close')} aria-label={t('doctor.close')} onClick={()=>winClose(id)}>×</button>
  </div>;
}
