import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../theme/ui';
import { localAliases, readLearn, reviseAlias, type Alias } from '../../wiki/wikiLearn';
import { wikiPages } from '../../wiki/wikiPages';
import { fold } from '../../utils/searchFold';
import { settingSpots } from '../quick/quickEntries';

const copy: Record<string, string[]> = {
  en: ['Learned synonyms', 'After a search finds nothing, Studio can remember the next page or setting opened on this PC. These shortcuts affect search only.', 'Filter by phrase or destination', 'No learned synonyms yet.', 'No matches.', 'Destination unavailable', 'Change', 'Forget', 'Save', 'Cancel', 'Undo', 'Saved locally.', 'Could not save. Check the current destination and try again.'],
  es: ['Sinónimos aprendidos', 'Si una búsqueda no da resultados, Studio puede recordar la página o el ajuste que abrís después en esta PC. Estos atajos solo afectan las búsquedas.', 'Filtrar por frase o destino', 'Todavía no hay sinónimos aprendidos.', 'Sin coincidencias.', 'Destino no disponible', 'Cambiar', 'Olvidar', 'Guardar', 'Cancelar', 'Deshacer', 'Guardado en esta PC.', 'No se pudo guardar. Revisá el destino actual y volvé a intentar.'],
  pt: ['Sinônimos aprendidos', 'Após uma busca sem resultados, o Studio pode lembrar a página ou o ajuste aberto em seguida neste computador. Esses atalhos afetam apenas as buscas.', 'Filtrar por frase ou destino', 'Ainda não há sinônimos aprendidos.', 'Sem resultados.', 'Destino indisponível', 'Alterar', 'Esquecer', 'Salvar', 'Cancelar', 'Desfazer', 'Salvo neste computador.', 'Não foi possível salvar. Confira o destino atual e tente novamente.'],
  fr: ['Synonymes appris', 'Après une recherche sans résultat, le Studio peut mémoriser la page ou le réglage ouvert ensuite sur ce PC. Ces raccourcis concernent uniquement la recherche.', 'Filtrer par expression ou destination', 'Aucun synonyme appris.', 'Aucun résultat.', 'Destination indisponible', 'Modifier', 'Oublier', 'Enregistrer', 'Annuler', 'Annuler la modification', 'Enregistré sur ce PC.', 'Échec de l’enregistrement. Vérifiez la destination et réessayez.'],
  de: ['Gelernte Synonyme', 'Nach einer erfolglosen Suche kann sich Studio die nächste Seite oder Einstellung auf diesem PC merken. Diese Verknüpfungen beeinflussen nur die Suche.', 'Nach Begriff oder Ziel filtern', 'Noch keine Synonyme gelernt.', 'Keine Treffer.', 'Ziel nicht verfügbar', 'Ändern', 'Vergessen', 'Speichern', 'Abbrechen', 'Rückgängig', 'Lokal gespeichert.', 'Speichern fehlgeschlagen. Prüfe das aktuelle Ziel und versuche es erneut.'],
  ru: ['Запомненные синонимы', 'После безрезультатного поиска Studio может запомнить следующую открытую страницу или настройку на этом ПК. Эти связи влияют только на поиск.', 'Фильтр по фразе или цели', 'Пока нет запомненных синонимов.', 'Нет совпадений.', 'Цель недоступна', 'Изменить', 'Забыть', 'Сохранить', 'Отмена', 'Отменить изменение', 'Сохранено на этом ПК.', 'Не удалось сохранить. Проверьте текущую цель и повторите попытку.'],
  zh: ['已学习的同义词', '搜索无结果时，Studio 可以在本机记住随后打开的页面或设置。这些关联仅影响搜索。', '按短语或目标筛选', '尚未学习任何同义词。', '无匹配项。', '目标不可用', '更改', '忘记', '保存', '取消', '撤销', '已保存在本机。', '无法保存。请检查当前目标并重试。'],
};

function AliasList({ words }: { words: string[] }) {
  const { t, i18n } = useTranslation();
  const [, intro, filter, empty, none, unavailable, change, forget, save, cancel, undo, saved, error] = words;
  const [rows, refresh] = useState(() => localAliases(readLearn()));
  const [search, searchFor] = useState('');
  const [draft, edit] = useState<Alias | null>(null);
  const [last, remember] = useState<{ query: string; from: string; to?: string } | null>(null);
  const [status, report] = useState('');
  const targets = new Map([
    ...wikiPages(i18n.language).map(p => [p.id, t('wiki.shelf.' + p.part) + ' › ' + p.title] as const),
    ...settingSpots(t, false).map(s => ['setting:' + s.id, s.where + ' › ' + s.label] as const),
  ]);
  const visible = rows.filter(r => fold(r.query + ' ' + (targets.get(r.target) ?? '')).includes(fold(search)));
  const apply = (query: string, from?: string, to?: string, reverting = false) => {
    const ok = reviseAlias(query, from, to);
    if (ok) remember(!reverting && from ? { query, from, to } : null);
    report(ok ? saved : error);
    refresh(localAliases(readLearn()));
    edit(null);
  };
  return <div className="space-y-2 pt-2">
    <p>{intro}</p>
    <div className="flex flex-wrap items-center gap-2">
      {rows.length > 0 && <input className="pz-input max-w-full w-80" aria-label={filter} placeholder={filter} value={search} onChange={e => { searchFor(e.target.value); edit(null); }} />}
      <span role="status">{status}</span>
      {last && <Button type="button" tone="neutral" size="sm" onClick={() => apply(last.query, last.to, last.from, true)}>{undo} · {last.query}</Button>}
    </div>
    {!visible.length && <p>{rows.length ? none : empty}</p>}
    <ul className="max-h-72 overflow-auto divide-y divide-line-soft">
      {visible.map(r => <li key={r.query} className="flex flex-wrap gap-2 py-2 items-center">
        <strong className="break-words max-w-full">{r.query}</strong> →
        {draft?.query === r.query ? <>
          <select className="pz-input min-w-0 flex-1 max-w-full" aria-label={r.query} value={draft.target} onChange={e => edit({ query: r.query, target: e.target.value })}>
            {!targets.has(r.target) && <option disabled value={r.target}>{unavailable}</option>}
            {Array.from(targets, ([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
          <Button type="button" tone="neutral" size="sm" disabled={draft.target === r.target || !targets.has(draft.target)} onClick={() => apply(r.query, r.target, draft.target)}>{save}</Button>
          <Button type="button" tone="neutral" size="sm" onClick={() => edit(null)}>{cancel}</Button>
        </> : <>
          <span className="flex-1">{targets.get(r.target) ?? unavailable}</span>
          <Button type="button" tone="neutral" size="sm" onClick={() => edit(r)}>{change}</Button>
          <Button type="button" tone="neutral" size="sm" onClick={() => apply(r.query, r.target)}>{forget}</Button>
        </>}
      </li>)}
    </ul>
  </div>;
}

export function AliasReview() {
  const { i18n } = useTranslation();
  const [open, toggle] = useState(false);
  const words = copy[i18n.language.split('-')[0]] ?? copy.en;
  return <details className="pz-card p-3 shrink-0 text-sm" onToggle={e => toggle(e.currentTarget.open)}>
    <summary className="cursor-pointer font-bold">{words[0]}</summary>
    {open && <AliasList words={words} />}
  </details>;
}
