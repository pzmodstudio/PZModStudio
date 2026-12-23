import React from 'react';
import { useTranslation } from 'react-i18next';
import { Layers, Package } from 'lucide-react';
import { AppInstance, ModErrorStat, ModInfo } from '../../types';
import { Tip, TipBody } from '../common/Tip';
import { RichText } from '../common/RichText';
import { MoreDetails } from '../common/MoreDetails';

export const HEAVY_SHARE = 5;

interface RowChipsProps {
  mod: ModInfo;
  simple: boolean;
  errorStat?: ModErrorStat;
  indexKnows: boolean;
  loadMs?: number;
  gameShare?: number;
  showEveryMod: boolean;
  activeProfile: AppInstance | null;
  usedBy: string[];
  inActiveProfile: boolean;
  missingShown: boolean;
  isClosedPackage: boolean;
  isOpenedPackage: boolean;
  isBridge: boolean;
}

const Chip: React.FC<{ tint: string; tip?: React.ReactNode; title?: string; icon?: React.ReactNode; children: React.ReactNode }> = ({ tint, tip, title, icon, children }) => {
  const chip = (
    <span className="pz-row-chip" data-chip="stat" data-tint={tint} title={title}>
      {icon}
      <span>{children}</span>
    </span>
  );
  return tip ? <Tip className="min-w-0" content={tip}>{chip}</Tip> : chip;
};

export const RowChips: React.FC<RowChipsProps> = (p) => {
  const { t } = useTranslation();
  const { mod, simple, errorStat: stat } = p;
  const out: React.ReactNode[] = [];

  if (p.isOpenedPackage) {
    out.push(
      <Chip key="draft" tint="amber" icon={<Package aria-hidden="true" />} tip={<TipBody title={t('modList.row.openDraftHead', { id: mod.mod_id })} tone="amber"><RichText text={t('modList.row.openDraftBody')} /></TipBody>}>
        {t('modList.row.openDraft')}
      </Chip>,
    );
  }

  if (mod.not_installed && !p.missingShown) {
    out.push(
      <Chip key="missing" tint="red" tip={<TipBody title={t('modList.row.notInstalled')} tone="red"><RichText text={t('modList.row.notInstalledBody')} /></TipBody>}>
        {t('modList.row.notInstalled')}
      </Chip>,
    );
  }

  if (stat && (stat.exceptions > 0 || stat.warnings > 0) && !p.indexKnows) {
    const threw = stat.exceptions > 0;
    const line = stat.last_exception ?? stat.last_warning ?? '';
    out.push(
      <Chip
        key="errors"
        tint={threw ? 'red' : 'slate'}
        tip={
          <TipBody title={threw ? t('modList.row.errorsHead', { count: stat.exceptions }) : t('modList.row.warningsHead', { count: stat.warnings })} tone={threw ? 'red' : 'amber'} footnote={t('modList.row.fromConsoleNote')}>
            <div className="flex flex-col gap-1.5">
              <div>
                {threw ? t('modList.row.errorsTitle', { count: stat.exceptions }) : t('modList.row.warningsTitle', { count: stat.warnings })}
                {threw && stat.warnings > 0 ? t('modList.row.alsoWarnings', { count: stat.warnings }) : ''}
              </div>
              {line && <MoreDetails label={t('modList.row.lastLineLabel')}>{line}</MoreDetails>}
              {line.includes('require(') && <RichText text={t('modList.row.requireHint')} />}
            </div>
          </TipBody>
        }
      >
        {threw ? t('modList.row.threw', { count: stat.exceptions }) : t('modList.row.warn', { count: stat.warnings })}
      </Chip>,
    );
  }

  if (mod.loadable_on_installed_build === false && !mod.enabled) {
    out.push(
      <Chip key="build" tint="amber" tip={<TipBody title={t('modList.row.notForBuild')} tone="amber"><RichText text={t('modList.row.notForBuildTitle')} /></TipBody>}>
        {t('modList.row.notForBuild')}
      </Chip>,
    );
  }

  if (p.isClosedPackage) {
    out.push(
      <Chip key="pkg" tint="emerald" icon={<Package aria-hidden="true" />} tip={<TipBody title={t('modList.row.packagedHead', { id: mod.mod_id })} tone="emerald">{t('modList.row.packagedBody')}</TipBody>}>
        {t('modList.row.packaged')}
      </Chip>,
    );
  }

  if (p.isBridge) {
    out.push(
      <Chip key="bridge" tint="cyan" icon={<Package aria-hidden="true" />} tip={<TipBody title={t('modList.row.bridge')} tone="cyan">{t('modList.row.bridgeTitle')}</TipBody>}>
        {t('modList.row.bridge')}
      </Chip>,
    );
  }

  const ms = simple ? undefined : p.loadMs;
  if (ms !== undefined && ms >= 1000) {
    const time = `${(ms / 1000).toFixed(1)} s`;
    out.push(
      <Chip
        key="load"
        tint="amber"
        tip={
          <TipBody title={t('modList.row.loadsInHead', { time })} tone="amber" footnote={<RichText text={t('modList.row.loadTimeHow', { min: 1000 })} foldAt={140} />}>
            <RichText text={t('modList.row.loadTimeBody', { time: t('modList.row.seconds', { n: (ms / 1000).toFixed(1) }) })} />
          </TipBody>
        }
      >
        {t('modList.row.loadsIn', { time })}
      </Chip>,
    );
  }

  const pct = simple ? undefined : p.gameShare;
  if (pct !== undefined && pct >= HEAVY_SHARE) {
    const shown = pct.toFixed(pct < 10 ? 1 : 0);
    out.push(
      <Chip
        key="share"
        tint="amber"
        tip={
          <TipBody title={t('modList.row.gameTimeHead', { pct: shown })} tone="amber" footnote={<RichText text={t('modList.row.gameTimeHow', { min: HEAVY_SHARE })} foldAt={140} />}>
            <RichText text={t('modList.row.gameTimeBody', { pct: shown })} />
          </TipBody>
        }
      >
        {t('modList.row.gameTime', { pct: shown })}
      </Chip>,
    );
  }

  const { activeProfile, inActiveProfile: here, usedBy } = p;
  if (activeProfile && (p.showEveryMod || (!simple && !here)) && !(simple && !here)) {
    const others = usedBy.filter((name) => name !== activeProfile.name);
    const title = here
      ? t('modList.row.inThisProfile') + (others.length ? t('modList.row.andIn', { names: others.join(', ') }) : '')
      : others.length
        ? t('modList.row.usedBy', { names: others.join(', ') })
        : t('modList.row.noProfileYet');
    out.push(
      <Chip key="profiles" tint={here ? 'emerald' : 'slate'} title={title} icon={<Layers aria-hidden="true" />}>
        {here ? (others.length && !simple ? `✓ +${others.length}` : '✓') : usedBy.length ? usedBy.length : '0'}
      </Chip>,
    );
  }

  return <>{out}</>;
};
