import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BuildsApi, errText } from './buildsApi';
import { JudgedBuild, foreignNotice, judgeOptionLabel, judgedNote } from './judged';

/** Which build Diagnostics is checking the Zomboid folder for, and the switch when there are two. */
export const JudgedBuildBar: React.FC<{ judged: JudgedBuild; onChanged: () => void }> = ({ judged, onChanged }) => {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const label = judgeOptionLabel(judged.build, t);
  const note = judgedNote(judged, t);
  const foreign = foreignNotice(judged.steam_foreign, t);
  const pick = (key: string) => {
    setError(null);
    BuildsApi.setJudged(key).then(onChanged, (e) => setError(errText(e)));
  };
  return (
    <div className="flex flex-col gap-0.5 text-[11px]">
      <div className="flex flex-wrap items-center gap-1.5 font-mono">
        {judged.options.length > 1 ? (
          <label className="flex items-center gap-1.5 px-2 py-0.5 rounded border border-slate-700 text-slate-300">
            {t('judge.checkingFor')}
            <select
              value={judged.build.key}
              onChange={(e) => pick(e.target.value)}
              className="bg-slate-900 text-slate-200 rounded px-1 cursor-pointer"
              aria-label={t('judge.switch')}
            >
              {judged.options.map((o) => (
                <option key={o.key} value={o.key}>
                  {judgeOptionLabel(o, t)}{o.plays ? '' : ` — ${t('judge.previewShort')}`}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <span className="px-2 py-0.5 rounded border border-slate-700 text-slate-300">{t('judge.checking', { build: label })}</span>
        )}
      </div>
      {note && <p className="text-amber-300">{note}</p>}
      {foreign && <p className="text-amber-300">{foreign}</p>}
      {error && <p className="text-red-300">{error}</p>}
    </div>
  );
};
