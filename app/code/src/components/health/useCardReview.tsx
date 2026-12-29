import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { HealthIssue, HealthReport } from '../../types';
import { findingResult, type FindingResult } from '../../utils/refreshFindings';
import type { HealthChanges } from '../../utils/healthChanges';

type Words = Record<FindingResult | 'label' | 'checking', string>;
const words: Record<string, Words> = {
  en: { label: 'Recheck this recommendation', checking: 'Reviewing this recommendation…', same: 'Checked just now.', updated: 'Recommendation updated.', gone: 'This notice no longer applies.', scan: 'Based on the last scan. Use Check again above for a full check.', failed: 'Could not refresh this recommendation. Try again later.' },
  es: { label: 'Volver a comprobar esta recomendación', checking: 'Revisando la recomendación…', same: 'Recién comprobado.', updated: 'Recomendación actualizada.', gone: 'Este aviso ya no corresponde.', scan: 'Basado en el último análisis. Usá el botón de arriba para volver a comprobar todo.', failed: 'No se pudo actualizar la recomendación. Volvé a intentarlo más tarde.' },
  pt: { label: 'Verificar esta recomendação novamente', checking: 'Revisando a recomendação…', same: 'Verificação concluída.', updated: 'Recomendação atualizada.', gone: 'Este aviso não se aplica mais.', scan: 'Com base na última análise. Use o botão acima para verificar tudo.', failed: 'Não foi possível atualizar esta recomendação. Tente novamente mais tarde.' },
  fr: { label: 'Revérifier cette recommandation', checking: 'Vérification de la recommandation…', same: 'Vérification terminée.', updated: 'Recommandation mise à jour.', gone: 'Cet avis ne s’applique plus.', scan: 'D’après la dernière analyse. Utilisez le bouton en haut pour tout revérifier.', failed: 'Impossible de mettre à jour cette recommandation. Réessayez plus tard.' },
  de: { label: 'Diese Empfehlung erneut prüfen', checking: 'Empfehlung wird geprüft…', same: 'Gerade geprüft.', updated: 'Empfehlung aktualisiert.', gone: 'Dieser Hinweis gilt nicht mehr.', scan: 'Stand der letzten Prüfung. Für eine vollständige Prüfung die Schaltfläche oben verwenden.', failed: 'Empfehlung konnte nicht aktualisiert werden. Bitte später erneut versuchen.' },
  ru: { label: 'Проверить рекомендацию ещё раз', checking: 'Проверка рекомендации…', same: 'Проверено.', updated: 'Рекомендация обновлена.', gone: 'Это уведомление больше не актуально.', scan: 'По данным последней проверки. Для полной проверки нажмите кнопку вверху.', failed: 'Не удалось обновить рекомендацию. Повторите попытку позже.' },
  zh: { label: '重新检查此建议', checking: '正在检查此建议…', same: '刚刚检查过。', updated: '建议已更新。', gone: '此提醒已不再适用。', scan: '依据上次扫描结果。请使用上方按钮进行完整检查。', failed: '无法更新此建议，请稍后再试。' },
};

type Review = () => Promise<HealthReport | null>;

export function useCardReview(review: Review, checking: boolean, target: string, changes: HealthChanges | null) {
  const { i18n } = useTranslation();
  const text = words[i18n.language.split('-')[0]] ?? words.en;
  const [active, setActive] = useState<string | null>(null);
  const [result, setResult] = useState<FindingResult | null>(null);
  const busy = useRef(false);
  const generation = useRef(0);
  const lastChanges = useRef<HealthChanges | null>(null);

  useEffect(() => {
    const id = ++generation.current;
    setActive(null);
    setResult(null);
    busy.current = false;
    return () => { generation.current = id + 1; };
  }, [target, checking]);

  useEffect(() => {
    if (!result) return;
    const timer = window.setTimeout(() => setResult(null), 5000);
    return () => window.clearTimeout(timer);
  }, [result]);

  useEffect(() => {
    if (checking || active || !changes || changes === lastChanges.current) return;
    if (!changes.list && !changes.build && !changes.played && !changes.updated.length) return;
    lastChanges.current = changes;
    const id = generation.current;
    busy.current = true;
    setActive('refresh');
    void review().then((report) => { if (generation.current === id && !report) setResult('scan'); }).catch(() => { if (generation.current === id) setResult('failed'); }).finally(() => {
      if (generation.current === id) {
        busy.current = false;
        setActive(null);
      }
    });
  }, [review, changes, active, checking]);

  const button = (key: string, evaluate: () => Promise<FindingResult>) => {
    const selected = key === active;
    const run = async () => {
      if (checking || busy.current) return;
      const id = generation.current;
      busy.current = true;
      setResult(null);
      setActive(key);
      try {
        const status = await evaluate();
        if (id === generation.current) setResult(status);
      } catch {
        if (id === generation.current) setResult('failed');
      } finally {
        if (id === generation.current) {
          busy.current = false;
          setActive(null);
        }
      }
    };
    return (
      <button type="button" data-tone="neutral" data-object="finding-recheck" title={text.label} aria-label={text.label} aria-busy={selected} disabled={checking || active !== null} onClick={() => void run()}
        className="pz-btn pz-pill-s self-start shrink-0 p-1.5 text-ink-3 hover:text-ink-1 disabled:opacity-60 cursor-pointer">
        <RefreshCw aria-hidden="true" className={`w-3.5 h-3.5 ${selected ? 'animate-spin' : ''}`} />
      </button>
    );
  };
  const findings = (issues: HealthIssue[]) => button(JSON.stringify(issues.map((i) => [i.code, i.mod_id, i.message])), async () => findingResult(issues, await review()));
  const notice = active || result ? (
    <div role="status" className={`fixed bottom-4 right-4 z-50 max-w-[85%] flex items-center gap-2 rounded-lg bg-surface-up border border-line-soft px-3 py-2 text-xs shadow-lg pointer-events-none ${result === 'gone' ? 'text-good-300' : 'text-ink-1'}`}>
      {result === 'gone' && <CheckCircle2 aria-hidden="true" className="w-4 h-4" />}
      {active ? text.checking : result && text[result]}
    </div>
  ) : null;
  return { findings, button, notice };
}
