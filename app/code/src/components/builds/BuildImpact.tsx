import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '@tauri-apps/api/core';
import { Button } from '../../theme/ui';
import type { GameBuildsView } from './gameBuilds';

const words: Record<string,string> = {
  "en": "Doctor · Compare builds|Compare|Comparing…|Choose a frozen build|Check these rules|Changes are clues, not proof of a broken rule. Only mapped dependencies are checked. Review the code and test in game before confirming.|Classes|Lua and data|Method signatures|Added|Removed|Changed|Classes without a specific rule|Could not read both builds. Check the folders and try again after updates finish.|No mapped changes detected.|Translations|Scripts|Filter by name|Installed",
  "es": "Doctor · Comparar versiones|Comparar|Comparando…|Elegí una versión congelada|Reglas para revalidar|Los cambios son indicios. Solo se revisan las dependencias registradas. Revisá el código y probá en el juego antes de confirmar una incompatibilidad.|Clases|Lua y datos|Firmas de métodos|Agregadas|Eliminadas|Modificadas|Clases sin regla específica|No se pudieron leer ambas versiones. Revisá las carpetas y reintentá cuando terminen las actualizaciones.|Sin cambios detectados en las dependencias registradas.|Traducciones|Scripts|Filtrar por nombre|Instalada",
  "pt": "Doctor · Comparar versões|Comparar|Comparando…|Escolha uma versão congelada|Revalidar regras|Mudanças são indícios. Só verificamos dependências mapeadas. Revise o código e teste no jogo antes de confirmar uma incompatibilidade.|Classes|Lua e dados|Assinaturas de métodos|Adicionadas|Removidas|Alteradas|Classes sem regra específica|Falha ao ler as versões. Confira as pastas e tente após as atualizações.|Nenhuma mudança mapeada detectada.|Traduções|Scripts|Filtrar por nome|Instalada",
  "fr": "Doctor · Comparer les versions|Comparer|Comparaison…|Choisir une version figée|Règles à revérifier|Ces changements sont des indices. Seules les dépendances répertoriées sont vérifiées. Relisez le code et testez en jeu avant de confirmer une incompatibilité.|Classes|Lua et données|Signatures des méthodes|Ajouts|Suppressions|Modifications|Classes sans règle spécifique|Lecture impossible. Vérifiez les dossiers et réessayez après les mises à jour.|Aucun changement détecté parmi les dépendances connues.|Traductions|Scripts|Filtrer par nom|Installée",
  "de": "Doctor · Versionen vergleichen|Vergleichen|Vergleich läuft…|Gesicherte Version auswählen|Regeln erneut prüfen|Änderungen sind Hinweise. Nur erfasste Abhängigkeiten werden geprüft. Vor einer Bestätigung den Code prüfen und im Spiel testen.|Klassen|Lua und Daten|Methodensignaturen|Hinzugefügt|Entfernt|Geändert|Klassen ohne eigene Regel|Lesefehler. Ordner prüfen und nach dem Update erneut versuchen.|Keine Änderungen an erfassten Abhängigkeiten erkannt.|Übersetzungen|Skripte|Nach Name filtern|Installiert",
  "ru": "Доктор · Сравнение версий|Сравнить|Сравнение…|Выберите замороженную версию|Правила для перепроверки|Изменения лишь указывают на возможную проблему. Проверены только известные зависимости. Проверьте код и протестируйте в игре.|Классы|Lua и данные|Сигнатуры методов|Добавлено|Удалено|Изменено|Классы без отдельного правила|Не удалось прочитать версии. Проверьте папки и повторите после обновления.|Изменений известных зависимостей не обнаружено.|Переводы|Скрипты|Фильтр по имени|Установлено",
  "zh": "医生 · 比较版本|比较|正在比较…|选择冻结版本|需要复核的规则|变更仅供参考。只检查已记录的依赖项。请先检查代码并在游戏中测试，再确认是否不兼容。|类|Lua 和数据|方法签名|新增|移除|修改|无对应专用规则的类|无法读取两个版本。请检查目录并在更新结束后重试。|已记录的依赖项未发现变化。|翻译|脚本|按名称筛选|已安装"
};

type Delta = { added:string[]; removed:string[]; changed:string[] };
type Report = {
  classes:Delta; media:Delta; added_methods:string[]; removed_methods:string[]; unmapped:string[];
  review:{rules:string; sources:string[]}[];
};

export function BuildImpact({view}:{view:GameBuildsView}) {
  const {i18n} = useTranslation();
  const [title,compare,waiting,choose,check,note,classes,media,methods,plus,minus,changed,unknown,error,none,translations,scripts,filter,installed] =
    (words[i18n.language.split('-')[0]] ?? words.en).split('|');
  const [frozen,setFrozen] = useState(view.frozen[0]?.dir ?? '');
  const [state,setState] = useState<Report|'busy'|'error'>();
  const [query,setQuery] = useState('');
  const run = async () => {
    setState('busy');
    setQuery('');
    try { setState(await invoke<Report>('doctor_build_impact_cmd',{frozen})); }
    catch { setState('error'); }
  };
  const names:Record<string,string> = {'@methods':methods,'@classes':classes,'@lua':'Lua','@translations':translations,'@scripts':scripts};
  const list = (label:string,items:string[]) => {
    const shown = query ? items.filter(s=>s.toLowerCase().includes(query.toLowerCase())) : items;
    return <details className="text-ink-2">
      <summary className="cursor-pointer">{label} · {query && shown.length + ' / '}{items.length}</summary>
      <pre className="max-h-52 overflow-auto whitespace-pre-wrap break-all text-[11px]">{shown.join('\n')}</pre>
    </details>;
  };
  const group = (label:string,d:Delta) => <section>
    <strong>{label}</strong>
    {list(plus,d.added)}{list(minus,d.removed)}{list(changed,d.changed)}
  </section>;
  return <details className="pz-card pz-card-s p-3 space-y-2 border border-line-soft">
    <summary className="cursor-pointer font-bold text-info">{title}</summary>
    <div className="flex flex-wrap gap-2 items-center">
      <select aria-label={choose} className="bg-surface-base text-ink-1 max-w-full p-1" disabled={state==='busy'} value={frozen} onChange={e=>{setFrozen(e.target.value);setState(undefined);}}>
        {view.frozen.map(f=><option key={f.dir} value={f.dir}>{f.version} · {f.branch} · {f.dir}</option>)}
      </select>
      <span>→ {installed} {view.installed_version}</span>
      <Button size="sm" disabled={!frozen || state==='busy'} onClick={()=>void run()}>{state==='busy'?waiting:compare}</Button>
    </div>
    <p className="text-ink-3">{note}</p>
    {state==='error' && <p role="alert" className="text-bad">{error}</p>}
    {typeof state==='object' && <>
      <strong aria-live="polite">{state.review.length ? check + ' · ' + state.review.reduce((n,r)=>n+r.rules.split(' ').length,0) : none}</strong>
      {state.review.map(row=><div className="border-l-2 border-line-hi pl-2 break-words" key={row.rules}>
        <div className="font-mono text-ink-1">{row.rules.split(' ').join(' · ')}</div>
        <div className="text-ink-3">{row.sources.map(s=>names[s] ?? s).join(' · ')}</div>
      </div>)}
      <input type="search" value={query} onChange={e=>setQuery(e.target.value)} aria-label={filter} placeholder={filter} className="bg-surface-base p-1 w-full text-ink-1" />
      <div className="grid gap-2 sm:grid-cols-2">{group(classes,state.classes)}{group(media,state.media)}</div>
      <strong>{methods}</strong>
      {list(plus,state.added_methods)}{list(minus,state.removed_methods)}{list(unknown,state.unmapped)}
    </>}
  </details>;
}
