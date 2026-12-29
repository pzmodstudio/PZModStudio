import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '@tauri-apps/api/core';
import { ask } from '../common/ask';
import { Button } from '../../theme/ui';

const words: Record<string,string> = {
en: 'Storage compatibility|Check active mods|Test|Run only the storage test in a separate game folder. Close the game at the menu, then check again.|Unavailable|Not tested|Waiting for evidence|Read and write verified|Test failed|No matching calls found.|See Companion Dogs|Manual review|Both tests required|Local fix available|Enabled|Changed. Disable before playing.|Enable|Disable|Studio backs up the list. Only this profile changes. The 42.22 fix uses separate Lua files. Workshop originals and previous data stay intact.|The test checks reading, writing and appending, not the entire mod.|Close the game and check again.|Checking…',
es: 'Compatibilidad de almacenamiento|Revisar mods activos|Probar|Se ejecutará solo la prueba de almacenamiento en una carpeta de juego aparte. Cerrá el juego en el menú y volvé a comprobar.|No disponible|Sin probar|Esperando resultados|Lectura y escritura verificadas|Falló la prueba|No se encontraron llamadas coincidentes.|Ver Companion Dogs|Revisión manual|Faltan pruebas en ambas versiones|Corrección local disponible|Activada|Hubo cambios. Desactivá antes de jugar.|Activar|Desactivar|Studio respalda la lista. Solo cambia este perfil. La corrección para 42.22 usa archivos separados en Lua. Se conservan el original de Workshop y los datos anteriores.|La prueba verifica lectura, escritura y anexado. No valida el mod completo.|Cerrá el juego y volvé a comprobar.|Comprobando…',
pt: 'Compatibilidade de armazenamento|Verificar mods ativos|Testar|Apenas o teste de armazenamento será executado em uma pasta de jogo separada. Feche o jogo no menu e verifique novamente.|Indisponível|Não testado|Aguardando resultados|Leitura e gravação verificadas|Falha no teste|Nenhuma chamada correspondente.|Ver Companion Dogs|Revisão manual|Ambos os testes necessários|Correção local disponível|Ativada|Houve mudanças. Desative antes de jogar.|Ativar|Desativar|O Studio salva um backup da lista. Só este perfil muda. A correção para 42.22 usa arquivos separados em Lua. O original da Oficina e os dados anteriores são preservados.|O teste verifica leitura, gravação e acréscimo de dados, não o mod inteiro.|Feche o jogo e verifique novamente.|Verificando…',
fr: 'Compatibilité du stockage|Vérifier les mods actifs|Tester|Seul le test de stockage sera lancé dans un dossier de jeu distinct. Fermez le jeu au menu puis vérifiez à nouveau.|Indisponible|Non testé|En attente de résultats|Lecture et écriture vérifiées|Échec du test|Aucun appel correspondant.|Voir Companion Dogs|Contrôle manuel|Deux tests requis|Correctif local disponible|Activé|Des changements ont eu lieu. Désactivez avant de jouer.|Activer|Désactiver|Studio sauvegarde la liste. Seul ce profil change. Le correctif 42.22 utilise des fichiers distincts dans Lua. Les originaux du Workshop et les données existantes sont conservés.|Le test vérifie la lecture, l’écriture et l’ajout de données, pas le mod entier.|Fermez le jeu puis vérifiez à nouveau.|Vérification…',
de: 'Speicherkompatibilität|Aktive Mods prüfen|Testen|Nur der Speichertest läuft in einem separaten Spielordner. Schließe das Spiel im Menü und prüfe erneut.|Nicht verfügbar|Ungetestet|Warte auf Ergebnisse|Lesen und Schreiben geprüft|Test fehlgeschlagen|Keine passenden Aufrufe gefunden.|Siehe Companion Dogs|Manuell prüfen|Beide Tests erforderlich|Lokale Korrektur verfügbar|Aktiv|Geändert. Vor dem Spielen deaktivieren.|Aktivieren|Deaktivieren|Studio sichert die Liste. Nur dieses Profil ändert sich. Die Korrektur für 42.22 verwendet separate Dateien in Lua. Workshop-Originale und bisherige Daten bleiben erhalten.|Der Test prüft Lesen, Schreiben und Anhängen, nicht die gesamte Mod.|Spiel schließen und erneut prüfen.|Prüfung läuft…',
ru: 'Совместимость хранилища|Проверить активные моды|Тест|В отдельной папке игры запустится только тест хранилища. Закройте игру в меню и повторите проверку.|Недоступно|Нет теста|Ожидание результата|Чтение и запись проверены|Ошибка теста|Подходящих вызовов нет.|См. Companion Dogs|Проверить вручную|Нужны оба теста|Доступно локальное исправление|Включено|Есть изменения. Отключите перед игрой.|Включить|Отключить|Studio сохранит копию списка. Изменится только этот профиль. Исправление для 42.22 использует отдельные файлы в Lua. Оригинал из Мастерской и старые данные сохранятся.|Тест проверяет чтение, запись и добавление данных, а не весь мод.|Закройте игру и повторите проверку.|Проверка…',
zh: '存储兼容性|检查启用的模组|测试|在单独的游戏文件夹中仅运行存储测试。到达主菜单后退出游戏，再次检查。|不可用|未测试|等待结果|已验证读写|测试失败|没有匹配的调用。|查看 Companion Dogs|手动检查|需要通过两项测试|可用本地修复|已启用|内容已更改，请在游戏前禁用。|启用|禁用|Studio 会备份列表。仅更改此配置。42.22 修复使用 Lua 文件夹中的独立文件。创意工坊原件和旧数据保持不变。|测试仅验证读取、写入和追加数据，不代表整个模组通过验证。|关闭游戏后重新检查。|正在检查…'
};
type Row = {id:string;name:string;files:string[];stamp:string;state:string};
type Report = {states:string[];rows:Row[]};
const labels = ['missing','unknown','pending','passed','failed','empty','special','review','wait','ready','on','stale'];

export function StorageFamily({profile,changed}:{profile:string;changed:()=>void}) {
  const {i18n}=useTranslation();
  const w=(words[i18n.language.split('-')[0]] ?? words.en).split('|');
  const label=(s:string)=>w[labels.indexOf(s)+4];
  const [report,setReport]=useState<Report>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  const run=async(action:string,row?:Row)=>{
    setBusy(true);
    setError(false);
    try{
      if(action!=='scan'){
        const title=row?.id ?? (action==='legacy'?'42.22.2':'42.23.0');
        if(!await ask({title,body:row?w[18]:w[3],confirm:row?w[action==='enable'?16:17]:w[2]}))return;
        await invoke('storage_family_cmd',{profile,action,target:action==='disable'?row?.name:row?.id,stamp:row?.stamp});
        if(row)changed();
      }
      setReport(await invoke<Report>('storage_family_cmd',{profile,action:'scan'}));
    }catch{setError(true)}finally{setBusy(false)}
  };
  return <details className="pz-card pz-card-s space-y-2 p-3 text-sm">
    <summary className="cursor-pointer font-semibold">{w[0]} · getModStorage</summary>
    <p>{w[19]}</p>
    <Button size="sm" disabled={busy} onClick={()=>void run('scan')}>{busy?w[21]:w[1]}</Button>
    {error && <p role="alert" className="text-warn">{w[20]}</p>}
    {report && <div className="space-y-2" aria-live="polite">
      {report.states.map((s,i)=><div className="flex flex-wrap items-center gap-2" key={i}>
        <strong>{i?'42.23.0':'42.22.2'}</strong>{label(s)}
        {s!=='missing' && <Button size="sm" disabled={busy} onClick={()=>void run(i?'current':'legacy')}>{w[2]}</Button>}
      </div>)}
      {!report.rows.length && report.states[0]!=='missing' && <p>{w[9]}</p>}
      {report.rows.map(row=><div key={row.id} className="space-y-1 break-all">
        <strong>{row.id}</strong> · {label(row.state)}
        {row.files.map(f=><div key={f} className="text-xs text-ink-1">{f}</div>)}
        {['ready','on','stale'].includes(row.state) && <Button size="sm" disabled={busy || error} onClick={()=>void run(row.state==='ready'?'enable':'disable',row)}>{w[row.state==='ready'?16:17]}</Button>}
      </div>)}
    </div>}
  </details>;
}
