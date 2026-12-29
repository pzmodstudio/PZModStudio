import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, LayoutDashboard } from 'lucide-react';
import type { AppProfile, HealthReport } from '../../types';
import { requestPinFocus } from '../../services/pins';
import { Button } from '../../theme/ui';
import { diagGroups } from '../../utils/diagGroups';
import { healthVerdict } from '../../utils/healthVerdict';
import { RefugeCrate, RefugeRadio } from '../refuge/RefugeAudio';
import type { BoardProps } from './HubBoard';
import { favoriteCards, hoursText } from './hubData';
import { useBrain, useSteamRunning } from './useHubData';
import { profileChoice, readRefuge, recentDays, refugeNoteKey, saveRefuge, workshopItems, type RefugeMode } from './refugeData';
import { refugeWords } from './refugeWords';
import './refuge.css';

type Props = Pick<BoardProps, 'paths' | 'mods' | 'profiles' | 'starred' | 'go' | 'onShowMod'> & {
  profile: AppProfile;
  report: HealthReport | null;
  checking: boolean;
  onBack: () => void;
};

function Profiles({ profile, profiles, go }: Pick<Props, 'profile' | 'profiles' | 'go'>) {
  const { t, i18n } = useTranslation();
  const words = refugeWords(i18n.language);
  const [selected, select] = useState(profile.id);
  const { shown, previous, next, canStep } = profileChoice(profile, profiles, selected);
  const open = () => {
    requestPinFocus('profile', shown.id);
    go('PROFILES');
  };
  return (
    <section className="rf-paper rf-profiles" aria-label={t('hub.card.profiles')}>
      <button data-tone="neutral" type="button" aria-label={words.prev} title={words.prev} disabled={!canStep} onClick={() => select(previous)}><ChevronLeft /></button>
      <button data-tone="neutral" type="button" title={words.openProfile + ' · ' + shown.name} onClick={open}>
        <small>{shown.id === profile.id ? words.active : words.preview}</small>
        <span aria-live="polite">{shown.name}</span>
      </button>
      <button data-tone="neutral" type="button" aria-label={words.next} title={words.next} disabled={!canStep} onClick={() => select(next)}><ChevronRight /></button>
    </section>
  );
}

function Papers({ paths, mods, starred, go, onShowMod }: Pick<Props, 'paths' | 'mods' | 'starred' | 'go' | 'onShowMod'>) {
  const { t, i18n } = useTranslation();
  const words = refugeWords(i18n.language);
  const active = useMemo(() => mods.filter(m => m.enabled).map(m => m.mod_id), [mods]);
  const { overview, period } = useBrain(paths, active, true);
  const days = recentDays(overview?.recent ?? [], new Date(), i18n.language);
  const peak = Math.max(1, ...days.map(d => d.count));
  const steam = useSteamRunning(paths, true);
  const items = useMemo(() => workshopItems(mods), [mods]);
  const favorites = useMemo(() => favoriteCards(starred, mods), [starred, mods]);
  const legend = words.bars + ' · ' + days.map(day => day.date + ' · ' + day.count).join(', ');
  return (
    <>
      <section className="rf-paper rf-week">
        <h2>{words.week}</h2>
        {overview && <div role="img" className="rf-bars" aria-label={legend} title={legend}>
          {days.map(day => <span key={day.date} title={day.date + ' · ' + day.count}><i style={{ height: (day.count / peak * 65) + '%' }} />{day.short}</span>)}
        </div>}
        <span>{period ? hoursText(period.minutes) : words.unavailable}</span>
      </section>
      <section className="rf-paper rf-favorites">
        <h2>{t('hub.card.favorites')}</h2>
        <div>
          {favorites.length ? favorites.map(c =>
            <button data-tone="neutral" type="button" key={c.key} title={c.name} onClick={() => onShowMod(c.modId)}>★ {c.name}</button>
          ) : <span>{words.empty}</span>}
        </div>
      </section>
      <section className="rf-paper rf-steam">
        <h2>Steam</h2>
        <span>{t(steam === null ? 'hub.accounts.checking' : steam ? 'hub.accounts.steamOn' : 'hub.accounts.steamOff')}</span>
        <button data-tone="neutral" type="button" onClick={() => go('BROWSE')} title={t('hub.accounts.items', { n: items }) + ' · ' + t('nav.browse')}>Workshop · {items}</button>
      </section>
    </>
  );
}

function Chalk({ go, report, checking, storageKey }: Pick<Props, 'go' | 'report' | 'checking'> & { storageKey: string }) {
  const { t, i18n } = useTranslation();
  const words = refugeWords(i18n.language);
  const [note, setNote] = useState(() => readRefuge(storageKey));
  const [failed, setFailed] = useState(false);
  const verdict = useMemo(() => report ? healthVerdict(diagGroups(report.issues).shown) : null, [report]);
  const status = checking || report?.partial || report?.incomplete?.length ? t('hub.accounts.checking') : !verdict ? words.unavailable :
    verdict.level === 'ok' ? words.clear :
      [verdict.counts.act ? words.pending + ' · ' + verdict.counts.act : '', verdict.counts.recommended ? words.suggested + ' · ' + verdict.counts.recommended : ''].filter(Boolean).join(' / ');
  return (
    <section className="rf-chalk">
      <h2>{t('hub.card.doctor')}</h2>
      <p role="status">{status}</p>
      <button data-tone="neutral" type="button" onClick={() => go('HEALTH', 'home')}>{words.inspect} →</button>
      <label>
        {words.note}
        <textarea aria-label={words.note} rows={3} maxLength={400} placeholder={words.noteHint} value={note} onChange={event => {
          const value = event.target.value;
          setNote(value);
          setFailed(!saveRefuge(storageKey, value));
        }} />
      </label>
      {failed && <small role="alert">{words.failed}</small>}
    </section>
  );
}

export function RefugeHome(props: Props) {
  const { i18n } = useTranslation();
  const words = refugeWords(i18n.language);
  const [mode, setMode] = useState<RefugeMode>('full');
  const [broken, setBroken] = useState(false);
  const storageKey = refugeNoteKey(props.paths.user_zomboid_dir, props.profile.id);
  return (
    <div data-help="hub.screen" data-look-tab="HOME" className="pz-refuge-home">
      <div className="pz-actions">
        <Button size="sm" tone="neutral" onClick={props.onBack}><LayoutDashboard size={15} />{words.back}</Button>
        <div className="pz-actions" role="group" aria-label={words.open}>
          {(['full', 'lite', 'bare'] as const).map(view => <Button size="sm" kind={mode === view ? 'primary' : 'pill'} key={view} aria-pressed={mode === view} onClick={() => setMode(view)}>{words[view]}</Button>)}
        </div>
      </div>
      {broken ? <p role="alert">{words.missing}</p> :
        <div className="rf-wrap">
          <div className="pz-refuge-scene" data-view={mode} role="region" aria-label={words.open}>
            <img className="rf-wall" alt="" src="/survival/refugio.webp" onError={() => setBroken(true)} />
            {mode !== 'bare' && <>
              <Profiles key={props.profile.id} profile={props.profile} profiles={props.profiles} go={props.go} />
              <Chalk key={storageKey} storageKey={storageKey} go={props.go} report={props.report} checking={props.checking} />
            </>}
            {mode === 'full' && <Papers {...props} />}
            <div className="rf-audio" hidden={mode === 'bare'}><RefugeRadio /></div>
            <div className="rf-crate" hidden={mode !== 'full'}><RefugeCrate mods={props.mods} onShowMod={props.onShowMod} paths={props.paths} /></div>
          </div>
        </div>}
    </div>
  );
}
