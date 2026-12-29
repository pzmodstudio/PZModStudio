import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { Button } from '../../theme/ui';
import { followChanges, progress, receiptTarget, receipts, ticket, type Progress } from '../../services/doctorFollowThrough';
import { DoctorMemory } from '../../services/doctorMemory';
import type { Check } from '../../services/didItWork';
import type { Scope } from './doctorActions';

type Labels = Record<Progress | 'title' | 'question' | 'error' | 'tested', string>;
const labels: Record<string, Labels> = {
  en: { title: 'Follow-up in this profile', suggested: 'Suggested', applied: 'Applied', awaiting: 'Awaiting your test result', resolved: 'You reported it worked', persistent: 'You reported it still happens', inconclusive: 'Inconclusive', undone: 'Undone', question: 'When you tried the same thing in this profile, did it work?', error: 'Could not save the follow-up. Try again.', tested: 'I tested this change' },
  es: { title: 'Seguimiento en este perfil', suggested: 'Sugerencia', applied: 'Cambio aplicado', awaiting: 'Falta el resultado de tu prueba', resolved: 'Confirmaste que funcionó', persistent: 'Indicás que el problema sigue', inconclusive: 'Sin conclusión', undone: 'Cambio deshecho', question: 'Cuando volviste a probar lo mismo en este perfil, ¿funcionó?', error: 'No se pudo guardar el seguimiento. Volvé a intentar.', tested: 'Probé este cambio' },
  pt: { title: 'Acompanhamento neste perfil', suggested: 'Sugestão', applied: 'Alteração aplicada', awaiting: 'Aguardando o resultado do seu teste', resolved: 'Você confirmou que funcionou', persistent: 'Você indicou que o problema continua', inconclusive: 'Sem conclusão', undone: 'Alteração desfeita', question: 'Quando você repetiu a mesma ação neste perfil, funcionou?', error: 'Não foi possível salvar o acompanhamento. Tente de novo.', tested: 'Testei esta alteração' },
  de: { title: 'Nachverfolgung in diesem Profil', suggested: 'Vorschlag', applied: 'Angewendet', awaiting: 'Dein Testergebnis fehlt noch', resolved: 'Laut dir hat es funktioniert', persistent: 'Laut dir besteht das Problem weiterhin', inconclusive: 'Unklar', undone: 'Rückgängig gemacht', question: 'Hat es beim erneuten Versuch in diesem Profil funktioniert?', error: 'Speichern fehlgeschlagen. Versuche es erneut.', tested: 'Ich habe diese Änderung getestet' },
  fr: { title: 'Suivi dans ce profil', suggested: 'Suggestion', applied: 'Modification appliquée', awaiting: 'En attente du résultat de votre test', resolved: 'Vous confirmez que cela fonctionne', persistent: 'Vous signalez que le problème persiste', inconclusive: 'Résultat incertain', undone: 'Modification annulée', question: 'Quand vous avez réessayé la même chose dans ce profil, cela a-t-il fonctionné ?', error: 'Impossible d’enregistrer le suivi. Réessayez.', tested: 'J’ai testé cette modification' },
  ru: { title: 'Проверка изменений в этом профиле', suggested: 'Предложение', applied: 'Изменение применено', awaiting: 'Ожидается результат вашей проверки', resolved: 'Вы подтвердили, что всё работает', persistent: 'По вашим словам, проблема осталась', inconclusive: 'Результат неясен', undone: 'Изменение отменено', question: 'Получилось ли повторить это действие в этом профиле без ошибки?', error: 'Не удалось сохранить результат. Попробуйте ещё раз.', tested: 'Я проверил изменение' },
  zh: { title: '此配置的更改跟踪', suggested: '建议', applied: '已应用', awaiting: '等待你的测试结果', resolved: '你已确认问题解决', persistent: '你反馈问题仍然存在', inconclusive: '尚无定论', undone: '已撤销', question: '在此配置下重试相同操作后，是否正常了？', error: '无法保存跟踪记录，请重试。', tested: '我已测试此更改' },
};

export const followLabels = (locale: string) => labels[locale.split('-')[0]] ?? labels.en;

export function DoctorFollowThrough({ scope, paths, checks }: { scope: Scope; paths: StudioPathsUI; checks: Check[] }) {
  const { t, i18n } = useTranslation();
  const text = followLabels(i18n.language);
  const list = useSyncExternalStore(followChanges, () => receipts(scope));
  const [review, setReview] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const steps = checks.filter(c => c.target.kind === 'step' && !c.target.extra?.receipt && c.answer);
  if (!list.length && !steps.length) return null;
  return <details className="text-xs">
    <summary className="cursor-pointer font-bold">{text.title} ({list.length + steps.length})</summary>
    <div className="max-h-60 overflow-y-auto">
      {list.map(r => {
        const check = checks.find(c => c.target.kind === 'step' && c.target.extra?.receipt === ticket(r));
        const reviewing = review === r.folder;
        const state = progress(check?.answer ?? '', true, reviewing || !!check, r.undone);
        return <div key={r.folder} className="py-2 border-b border-line-soft flex flex-wrap items-center gap-2">
          <strong>{text[state]}</strong>
          <span>{new Date(r.at * 1000).toLocaleString(i18n.language)} · {r.label}</span>
          {!r.undone && (!check || check.answer) && (!reviewing ?
            <Button type="button" size="sm" tone="neutral" disabled={busy} onClick={() => { setReview(r.folder); setFailed(false); }}>{text.tested}</Button> :
            <>
              <p className="w-full">{text.question}</p>
              {(['yes', 'no', 'unsure'] as const).map(a => <Button type="button" key={a} size="sm" disabled={busy} onClick={async () => {
                setBusy(true);
                const ok = await DoctorMemory.answer(paths, check?.target ?? receiptTarget(scope.id, r), a);
                setBusy(false);
                setFailed(!ok);
                if (ok) setReview('');
              }}>{t('pilot.' + a)}</Button>)}
              <Button type="button" size="sm" disabled={busy} onClick={() => setReview('')}>{t('doctor.close')}</Button>
              {failed && <span role="alert">{text.error}</span>}
            </>)}
        </div>;
      })}
      {steps.map(c => <p key={c.id} className="py-2">
        <strong>{text[progress(c.answer, true, false)]}</strong> · {new Date(c.at * 1000).toLocaleString(i18n.language)} · {c.target.title ?? c.target.mod_id}
      </p>)}
    </div>
  </details>;
}
