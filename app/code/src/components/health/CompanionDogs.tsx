import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '@tauri-apps/api/core';
import { ask } from '../common/ask';
import { Button } from '../../theme/ui';

const words: Record<string,string[]> = {
  en: ['42.22 lacks getModStorage. A local patch can use the older Lua folder for settings and performance logs.','Enable compatibility','Disable patch','Studio backs up the mod list and changes this profile only. Workshop and existing frozen sessions stay intact. The patch has no scripts on 42.23 or later.','Enabled for 42.22.','Files or dependencies changed. Disable the patch before playing.','Another copy would conflict. Nothing was changed.','Check failed. Close the game and check again.'],
  es: ['La 42.22 carece de getModStorage. Un parche local puede usar la carpeta Lua anterior para los ajustes y registros de rendimiento.','Activar compatibilidad','Desactivar parche','Studio respalda la lista y cambia solo este perfil. Conserva el original de Workshop y las sesiones congeladas existentes. El parche no carga scripts en 42.23 o posterior.','Activo para 42.22.','Cambiaron archivos o dependencias. Desactivá el parche antes de jugar.','Otra copia entraría en conflicto. No se cambió nada.','Falló la comprobación. Cerrá el juego y volvé a comprobar.'],
  pt: ['A versão 42.22 não tem getModStorage. Uma correção local pode usar a antiga pasta Lua para configurações e registros de desempenho.','Ativar compatibilidade','Desativar correção','O Studio salva uma cópia da lista e altera apenas este perfil. O Workshop e as sessões congeladas existentes ficam intactos. A correção não carrega scripts a partir da 42.23.','Ativa na 42.22.','Arquivos ou dependências mudaram. Desative a correção antes de jogar.','Outra cópia causaria conflito. Nada mudou.','Falha na verificação. Feche o jogo e verifique novamente.'],
  fr: ['La version 42.22 ne dispose pas de getModStorage. Un correctif local peut utiliser l’ancien dossier Lua pour les réglages et journaux de performances.','Activer la compatibilité','Désactiver le correctif','Studio sauvegarde la liste et modifie uniquement ce profil. Le Workshop et les sessions gelées existantes restent intacts. Le correctif ne charge aucun script à partir de la 42.23.','Actif en 42.22.','Les fichiers ou dépendances ont changé. Désactivez le correctif avant de jouer.','Une autre copie créerait un conflit. Aucun changement.','Échec de la vérification. Fermez le jeu et réessayez.'],
  de: ['In 42.22 fehlt getModStorage. Ein lokaler Patch kann Einstellungen und Leistungsprotokolle im bisherigen Lua-Ordner speichern.','Kompatibilität aktivieren','Patch deaktivieren','Studio sichert die Liste und ändert nur dieses Profil. Workshop und bestehende eingefrorene Sitzungen bleiben unverändert. Ab 42.23 lädt der Patch keine Skripte.','Aktiv für 42.22.','Dateien oder Abhängigkeiten wurden geändert. Deaktiviere den Patch vor dem Spielen.','Eine andere Kopie würde einen Konflikt verursachen. Nichts geändert.','Prüfung fehlgeschlagen. Schließe das Spiel und prüfe erneut.'],
  ru: ['В 42.22 нет getModStorage. Локальное исправление может использовать прежнюю папку Lua для настроек и журналов производительности.','Включить совместимость','Отключить исправление','Studio сохранит копию списка и изменит только этот профиль. Workshop и существующие замороженные сеансы останутся без изменений. Начиная с 42.23 исправление не загружает скрипты.','Активно для 42.22.','Файлы или зависимости изменились. Отключите исправление перед игрой.','Другая копия вызовет конфликт. Изменений нет.','Ошибка проверки. Закройте игру и повторите проверку.'],
  zh: ['42.22 缺少 getModStorage。本地补丁可使用原有的 Lua 文件夹保存设置和性能日志。','启用兼容补丁','禁用补丁','Studio 会备份模组列表，仅更改此配置。创意工坊原件和已有的冻结会话保持不变。42.23 及以上版本不加载补丁脚本。','已为 42.22 启用。','文件或依赖项已更改。请在游戏前禁用补丁。','另一个副本会产生冲突。未进行更改。','检查失败。请关闭游戏后重新检查。']
};

export function CompanionDogs({profile,stamp,changed}:{profile:string;stamp:unknown;changed:()=>void}) {
  const {i18n,t}=useTranslation();
  const [ready,enable,disable,detail,on,stale,conflict,failed]=words[i18n.language.split('-')[0]] ?? words.en;
  const [state,setState]=useState('');
  const [busy,setBusy]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    let live=true;
    invoke<string>('companion_dogs_cmd',{profile,action:'check'}).then(s=>{if(live)setState(s)},()=>{if(live)setState('failed')});
    return ()=>{live=false};
  },[profile,stamp,retry]);
  if(!state)return null;
  const title='Companion Dogs · 42.22.2';
  const action=state==='ready'?enable:disable;
  const message=({ready,on,stale,conflict,off:ready}[state] ?? failed);
  const apply=async()=>{
    setBusy(true);
    try{
      if(!await ask({title,body:message+'\n\n'+detail,confirm:action}))return;
      const result=await invoke<string>('companion_dogs_cmd',{profile,action:state==='ready'?'enable':'disable'});
      setState(result);
      if(result==='on'||result==='off'){changed();setRetry(v=>v+1)}
    }catch{setState('failed')}finally{setBusy(false)}
  };
  return <section className="pz-card pz-card-s space-y-2 p-3 text-sm">
    <strong>{title}</strong>
    <p role="status" className={state==='stale'?'text-warn':'text-ink-1'}>{message}</p>
    <div className="flex flex-wrap gap-2">
      {['ready','on','stale'].includes(state) && <Button size="sm" disabled={busy} onClick={()=>void apply()}>{action}</Button>}
      <Button size="sm" disabled={busy} onClick={()=>setRetry(v=>v+1)}>{t('fz.refresh')}</Button>
    </div>
  </section>;
}
