import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '@tauri-apps/api/core';
import { Button } from '../../theme/ui';
import type { GuardianReview } from './GuardianPanel';
import { guardianWords } from './GuardianWords';

const labels: Record<string,string[]> = {
  en: ['Prepare a test profile','Excludes detected Java and native mods, their dependents and merge packages. The installation and launcher are shared. This does not isolate unsafe code. Use a new world.','Leave out','Create inactive profile','Created in Profiles','Could not create the profile. Check again.'],
  es: ['Preparar perfil de prueba','Se excluyen los mods Java y nativos detectados, sus dependientes y los paquetes de Merger. La instalación y el arranque se comparten. Esto no aísla código peligroso. Usá un mundo nuevo.','Quedan afuera','Crear perfil inactivo','Creado en Perfiles','No se pudo crear el perfil. Volvé a comprobar.'],
  pt: ['Preparar perfil de teste','Exclui mods Java e nativos detectados, seus dependentes e pacotes do Merger. A instalação e o inicializador são compartilhados. Isso não isola código perigoso. Use um mundo novo.','Ficam de fora','Criar perfil inativo','Criado em Perfis','Falha ao criar o perfil. Verifique novamente.'],
  fr: ['Préparer un profil de test','Exclut les mods Java et natifs détectés, leurs dépendants et les paquets de fusion. Installation et lanceur restent partagés. Le code dangereux n’est pas isolé. Utilisez un nouveau monde.','Exclusions','Créer un profil inactif','Créé dans Profils','Création impossible. Vérifiez à nouveau.'],
  de: ['Testprofil vorbereiten','Erkannte Java- und native Mods, davon abhängige Mods und Merge-Pakete werden ausgelassen. Installation und Launcher bleiben gemeinsam. Gefährlicher Code wird nicht isoliert. Nutze eine neue Welt.','Ausgeschlossen','Inaktives Profil erstellen','Unter Profile erstellt','Profil konnte nicht erstellt werden. Erneut prüfen.'],
  ru: ['Подготовить тестовый профиль','Исключаются обнаруженные Java-моды, моды с нативным кодом, зависимые моды и пакеты слияния. Установка и запуск общие. Опасный код не изолирован. Создайте новый мир.','Исключены','Создать неактивный профиль','Создан в профилях','Не удалось создать профиль. Повторите проверку.'],
  zh: ['准备测试配置','排除检测到的 Java 和原生模组、依赖它们的模组及合并包。安装和启动器仍然共用，无法隔离危险代码。请使用新世界。','排除项','创建未启用的配置','已在配置中创建','无法创建配置，请重新检查。'],
};

type Scope = {userZomboidDir:string; profileId:string; mods:string[]};
export function trialList(scope:Scope, review:GuardianReview, fresh:GuardianReview) {
  const skip = new Set(review.trialExcluded);
  if(!fresh.complete || !review.complete || !skip.size || !review.fingerprint ||
    fresh.profile_id!==scope.profileId || review.profile_id!==scope.profileId ||
    fresh.fingerprint!==review.fingerprint || JSON.stringify(review.trialExcluded)!==JSON.stringify(fresh.trialExcluded) ||
    [...skip].some(id=>!scope.mods.includes(id))) return null;
  return scope.mods.filter(id=>!skip.has(id));
}

export function GuardianTrial({scope,review}:{scope:Scope;review:GuardianReview}) {
  const {i18n}=useTranslation();
  const w=labels[i18n.language.split('-')[0]] ?? labels.en;
  const common=guardianWords(i18n.language);
  const [status,set]=useState<'idle'|'busy'|'error'|'done'>('idle');
  const [name,rename]=useState('Guardian · '+new Date().toLocaleString(i18n.language));
  const lock=useRef(false);
  const create=async()=>{
    if(lock.current||!name.trim()) return;
    lock.current=true;
    set('busy');
    try {
      const fresh=await invoke<GuardianReview>('guardian_review_cmd',{...scope,action:'review',expected:null});
      const ids=trialList(scope,review,fresh);
      if(!ids) throw Error('changed');
      await invoke('create_instance',{userZomboidDir:scope.userZomboidDir,name:name.trim(),description:w[0],activeModIds:ids,loadOrder:ids});
      set('done');
    }catch{lock.current=false;set('error');}
  };
  return <details className="mt-2 border-t border-line-soft pt-2">
    <summary className="cursor-pointer text-info">{w[0]}</summary>
    <p className="my-2">{w[1]}</p>
    <div className="max-h-32 overflow-auto break-words">{w[2]} ({review.trialExcluded?.length}) · {review.trialExcluded?.join(', ')}</div>
    {status==='done' ? <p role="status">{w[4]} · {name}</p> : <div className="mt-2 flex flex-wrap items-center gap-2">
      <input className="pz-input pz-field max-w-full px-2 py-1" disabled={status==='busy'} aria-label={w[0]} value={name} maxLength={80} onChange={e=>rename(e.target.value)}/>
      <Button tone="neutral" size="sm" disabled={!name.trim()||status==='busy'} onClick={()=>void create()}>{status==='busy'?common.busy:w[3]}</Button>
      {status === 'error' && <p role="alert">{w[5]}</p>}
    </div>}
  </details>;
}
