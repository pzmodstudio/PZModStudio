import React from 'react';
import { DoctorLab } from './DoctorLab';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, FileCode2, Play, Upload } from 'lucide-react';

export type GuideTab = 'reload' | 'check' | 'publish';

interface Props {
  id: string;
  name: string;
  lua?: string;
  project?: { path: string; content: string }[];
  created: { folder: string; id: string } | null;
  form: React.ReactNode;
  onTab: (tab: GuideTab) => void;
  onLaunchOnly: (modId: string) => void;
  onOpenFile: (rel: string) => void;
}

const modInfoOf = (id: string, name: string) => [`name=${name || 'My Mod'}`, `id=${id || 'MyMod'}`, 'modversion=0.1', 'poster=poster.png', 'versionMin=42.0.0'].join('\n');
const luaOf = (id: string, name: string) => `print("[${id || 'MyMod'}] ${(name || 'My Mod').replace(/"/g, '\\"')} loaded")`;
export const luaPath = (id: string) => `42/media/lua/client/${id || 'MyMod'}_Client.lua`;

const Step: React.FC<{ n: number; title: string; makes: string; why: string; done?: boolean; children?: React.ReactNode }> = ({ n, title, makes, why, done, children }) => (
  <li data-part="step" className="pz-card-flat border border-slate-800 bg-slate-950/60 p-3 flex gap-3">
    <span className={`w-6 h-6 shrink-0 rounded-full grid place-items-center text-[11px] font-bold ${done ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-200'}`} aria-hidden="true">
      {done ? <CheckCircle2 className="w-3.5 h-3.5" /> : n}
    </span>
    <div className="flex-1 min-w-0 flex flex-col gap-1.5">
      <div className="text-[13px] font-bold text-slate-100">{title}</div>
      <div className="text-[11px] text-slate-300">
        <span className="font-semibold text-amber-200">{makes}</span>
      </div>
      <p className="pz-quiet text-[11px] text-slate-400 leading-snug">{why}</p>
      {children}
    </div>
  </li>
);

export const NewModGuide: React.FC<Props> = ({ id, name, lua, project, created, form, onTab, onLaunchOnly, onOpenFile }) => {
  const { t } = useTranslation();
  const made = !!created;
  const modId = created?.id ?? id;
  const btn = 'pz-btn pz-pill-s flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer disabled:opacity-50';
  const code = 'pz-code font-mono text-[10.5px] text-slate-300 bg-black/40 border border-slate-800 rounded px-2 py-1.5 whitespace-pre-wrap break-all';
  return (
    <ol className="flex flex-col gap-2" aria-label={t('developer.guide.title')}>
      <Step n={1} done={made} title={t('developer.guide.s1')} makes={t('developer.guide.s1Makes')} why={t('developer.guide.s1Why')}>
        <pre className={code}>{modInfoOf(modId, name)}</pre>
        {form}
      </Step>
      {project?.length ? <Step n={2} done={made} title={t('projectDraft.title')} makes={t('projectDraft.file')} why={t('projectDraft.notice')}>
        {project.map((file,i)=><div className="flex gap-2 items-center flex-wrap" key={i}>
          <span className="font-mono break-all">{file.path}</span>
          {made && <button type="button" className={btn} data-tone="go" onClick={()=>onOpenFile(file.path)}>{t('developer.guide.openLua')}</button>}
        </div>)}
      </Step> : <Step n={2} done={made} title={t('developer.guide.s2')} makes={lua?.trim() ? luaPath(modId) : t('developer.guide.s2Makes', { file: luaPath(modId) })} why={t(lua?.trim() ? 'luaDraft.test' : 'developer.guide.s2Why')}>
        <pre className={code + ' max-h-52 overflow-auto'}>{lua?.trim() ? lua : luaOf(modId, name)}</pre>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" disabled={!made} onClick={() => onOpenFile(luaPath(modId))} className={btn} title={made ? undefined : t('developer.guide.makeFirst')}>
            <FileCode2 className="w-3 h-3" aria-hidden="true" /> {t('developer.guide.openLua')}
          </button>
        </div>
      </Step>}
      <Step n={3} title={t('developer.guide.s3')} makes={t('developer.guide.s3Makes')} why={t('developer.guide.s3Why')}>
        {created && <DoctorLab id={created.id} key={created.id} fresh />}
        <details><summary className="cursor-pointer">{t('developer.guide.classicTest')}</summary>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" disabled={!made} onClick={() => onLaunchOnly(modId)} className={btn} title={made ? undefined : t('developer.guide.makeFirst')}>
            <Play className="w-3 h-3" aria-hidden="true" /> {t('developer.guide.launchOnly')}
          </button>
          <button type="button" disabled={!made} onClick={() => onTab('reload')} className={btn}>
            {t('developer.tabs.reload')}
          </button>
        </div>
        </details>
      </Step>
      <Step n={4} title={t('developer.guide.s4')} makes={t('developer.guide.s4Makes')} why={t('developer.guide.s4Why')}>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" disabled={!made} onClick={() => onTab('check')} className={btn}>
            {t('developer.tabs.check')}
          </button>
        </div>
      </Step>
      <Step n={5} title={t('developer.guide.s5')} makes={t('developer.guide.s5Makes')} why={t('developer.guide.s5Why')}>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => onTab('publish')} className={btn}>
            <Upload className="w-3 h-3" aria-hidden="true" /> {t('developer.tabs.publish')}
          </button>
        </div>
      </Step>
    </ol>
  );
};
