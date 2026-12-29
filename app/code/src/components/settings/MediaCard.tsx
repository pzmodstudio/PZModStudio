import { customizeLayers } from '../../theme/appearance';
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderInput, FolderOpen, ImageIcon, Loader2, Play, Trash2, Undo2 } from 'lucide-react';
import { Button, Heading, Panel } from '../../theme/ui';
import { TauriService } from '../../services/tauri';
import { GALLERY_KINDS, MediaBinFile, MediaFile, MediaInfo, MediaKind, MediaService, canRemoveMedia, mediaUse } from '../../services/media';
import { formatBytes } from '../../utils/bytes';
import { useAppearance } from '../../theme/useAppearance';
import { ask } from '../common/ask';
import type { StudioPathsUI } from './SettingsModule';

/** One kept file: a thumbnail (or a play button for a sound), what uses it, and Use / Remove. */
const Thumb: React.FC<{ kind: MediaKind; file: MediaFile; onUse?: () => void; onRemove: () => void }> = ({ kind, file, onUse, onRemove }) => {
  const { t } = useTranslation();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void MediaService.dataUrl(kind, file.name).then(
      (u) => live && setUrl(u),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [kind, file.name]);
  const uses = file.used_by.map((u) => {
    const m = mediaUse(u);
    return m.what === 'unknown' ? u : t(`media.use_${m.what}`, { name: m.name });
  });
  const play = () => url && void new Audio(url).play().catch(() => undefined);
  return (
    <div className="pz-card w-28 shrink-0 border border-slate-800 bg-slate-950/50 p-1.5 space-y-1 text-[10px]">
      {kind === 'sounds' ? (
        <button type="button" onClick={play} disabled={!url} className="w-full h-14 rounded bg-slate-900 flex items-center justify-center text-slate-300 hover:text-amber-300 cursor-pointer" aria-label={t('appearance.soundsTry')}>
          <Play className="w-5 h-5" aria-hidden="true" />
        </button>
      ) : url ? (
        <img src={url} alt="" className="w-full h-14 rounded object-cover bg-slate-900" />
      ) : (
        <div className="w-full h-14 rounded bg-slate-900" />
      )}
      <div className="truncate text-slate-300" title={`${file.original || file.name} · ${formatBytes(file.bytes)}`}>
        {file.original || file.name}
      </div>
      {uses.length > 0 ? (
        <div className="truncate text-emerald-300" title={uses.join(', ')}>
          {t('media.inUse', { what: uses.join(', ') })}
        </div>
      ) : !file.studio_made ? (
        <div className="text-slate-500">{t('media.yours')}</div>
      ) : null}
      <div className="flex flex-wrap gap-1">
        {onUse && !file.used_by.includes('background') && (
          <button type="button" onClick={onUse} className="px-1.5 py-0.5 rounded border border-amber-700/60 text-amber-200 hover:bg-amber-900/30 cursor-pointer">
            {t('media.useBackground')}
          </button>
        )}
        {canRemoveMedia(file) && (
          <button type="button" onClick={onRemove} className="px-1.5 py-0.5 rounded border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer" aria-label={t('media.remove')}>
            <Trash2 className="w-3 h-3 inline" aria-hidden="true" /> {t('media.remove')}
          </button>
        )}
      </div>
    </div>
  );
};

/**
 * Settings > Appearance: the Studio's media folder. Where it is (open, move), how big, what each
 * folder holds in one line, what was chosen before (reuse, remove to the bin), and the bin.
 */
export const MediaCard: React.FC<{ paths?: StudioPathsUI }> = ({ paths }) => {
  const { t } = useTranslation();
  const [look, saveLook] = useAppearance();
  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [openKind, setOpenKind] = useState<MediaKind | null>(null);
  const [files, setFiles] = useState<MediaFile[]>([]);
  const [bin, setBin] = useState<MediaBinFile[]>([]);
  const [showBin, setShowBin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const refresh = useCallback(async () => {
    try {
      setInfo(await MediaService.info(paths));
      setBin(await MediaService.bin());
    } catch (e) {
      setNotice({ ok: false, text: String(e) });
    }
  }, [paths]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useEffect(() => {
    if (openKind) void MediaService.list(openKind).then(setFiles, () => setFiles([]));
  }, [openKind, info]);

  const act = async (fn: () => Promise<string | null | void>) => {
    setNotice(null);
    try {
      const text = await fn();
      if (text) setNotice({ ok: true, text });
    } catch (e) {
      setNotice({ ok: false, text: String(e).replace(/^(in_use|taken):\s*/, '') });
    }
    await refresh();
  };

  const move = async () => {
    if (!paths || !info) return;
    const chosen = await TauriService.pickFolder(info.folder);
    if (!chosen) return;
    setBusy(true);
    await act(async () => {
      const plan = await MediaService.movePlan(paths, chosen);
      if (plan.unchanged) return t('media.movedSame', { folder: plan.to });
      if (plan.refused) throw plan.refused;
      if (!(await ask({ title: t('media.moveTitle'), body: t('media.moveConfirm', { from: plan.from, to: plan.to, size: formatBytes(plan.bytes), files: plan.files }), confirm: t('media.move') }))) return null;
      const out = await MediaService.move(paths, chosen);
      return out.old_left ? t('media.movedOldLeft', { folder: out.to, why: out.old_left }) : t('media.moved', { folder: out.to, size: formatBytes(out.bytes) });
    });
    setBusy(false);
  };

  const applyBackground = (f: MediaFile) =>
    act(async () => {
      await TauriService.appearanceBackgroundSet(f.path);
      saveLook(customizeLayers(look, { bgImage: true, bgStamp: Date.now() }));
      return null;
    });

  const emptyBin = async () => {
    if (!(await ask({ title: t('media.emptyBin'), body: t('media.emptyBinConfirm', { files: info?.bin_files ?? 0, size: formatBytes(info?.bin_bytes ?? 0) }), confirm: t('media.emptyBin'), danger: true }))) return;
    await act(async () => t('media.emptied', { count: await MediaService.emptyBin() }));
  };

  const kinds = info?.kinds ?? [];
  return (
    <Panel data-help="settings.look.media" className="p-4 space-y-3">
      <Heading as="h2" className="text-sm">
        {t('media.title')}
      </Heading>
      <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('media.blurb')}</p>
      {info && (
        <div className="pz-body flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
          <span className="font-mono text-slate-200 break-all">{info.folder}</span>
          <span className="text-slate-500">
            {t('media.size', { size: formatBytes(info.bytes), files: info.files })}
            {!info.chosen && ` ${t('media.defaultFolder')}`}
          </span>
          <Button kind="quiet" size="sm" onClick={() => void MediaService.openFolder()}>
            <FolderOpen className="w-3 h-3" aria-hidden="true" /> {t('media.open')}
          </Button>
          {paths && (
            <Button kind="quiet" size="sm" disabled={busy} onClick={() => void move()}>
              {busy ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" /> : <FolderInput className="w-3 h-3" aria-hidden="true" />} {t('media.moveButton')}
            </Button>
          )}
        </div>
      )}
      <ul className="space-y-1">
        {kinds.map((k) => {
          const gallery = GALLERY_KINDS.includes(k.kind);
          const open = openKind === k.kind;
          return (
            <li key={k.kind} className="text-[11px]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!gallery || k.files === 0}
                  aria-expanded={open}
                  onClick={() => setOpenKind(open ? null : k.kind)}
                  className="font-bold text-slate-200 enabled:hover:text-amber-200 enabled:cursor-pointer disabled:cursor-default"
                >
                  {gallery && k.files > 0 ? (open ? '▾ ' : '▸ ') : '· '}
                  {t(`media.kind_${k.kind}`)}
                </button>
                <span className="text-slate-400">{t(`media.what_${k.kind}`)}</span>
                <span className="text-slate-500">{k.files > 0 ? t('media.kindSize', { files: k.files, size: formatBytes(k.bytes) }) : t('media.empty')}</span>
                <button type="button" onClick={() => void MediaService.openFolder(k.kind)} className="text-slate-500 hover:text-slate-200 cursor-pointer" aria-label={t('media.open')} title={k.dir}>
                  <FolderOpen className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
              {open && (
                <div className="mt-1.5 mb-2 flex gap-2 overflow-x-auto pb-1">
                  {files.map((f) => (
                    <Thumb
                      key={f.name}
                      kind={k.kind}
                      file={f}
                      onUse={k.kind === 'backgrounds' ? () => void applyBackground(f) : undefined}
                      onRemove={() =>
                        void act(async () => {
                          await MediaService.remove(k.kind, f.name);
                          return t('media.removed', { name: f.original || f.name });
                        })
                      }
                    />
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {info && (info.unused > 0 || info.bin_files > 0) && (
        <div className="pz-quiet flex flex-wrap items-center gap-2 text-[11px] text-slate-400 border-t border-slate-800/70 pt-2">
          {info.unused > 0 && (
            <>
              <span>{t('media.unused', { count: info.unused })}</span>
              <Button kind="quiet" size="sm" onClick={() => void act(async () => t('media.tidied', { count: await MediaService.tidy() }))}>
                <ImageIcon className="w-3 h-3" aria-hidden="true" /> {t('media.tidy')}
              </Button>
            </>
          )}
          {info.bin_files > 0 && (
            <>
              <button type="button" onClick={() => setShowBin(!showBin)} className="hover:text-slate-200 cursor-pointer" aria-expanded={showBin}>
                {showBin ? '▾ ' : '▸ '}
                {t('media.bin', { files: info.bin_files, size: formatBytes(info.bin_bytes) })}
              </button>
              <Button kind="quiet" size="sm" onClick={() => void emptyBin()}>
                <Trash2 className="w-3 h-3" aria-hidden="true" /> {t('media.emptyBin')}
              </Button>
            </>
          )}
        </div>
      )}
      {showBin && bin.length > 0 && (
        <ul className="pz-body space-y-1 text-[11px] text-slate-300">
          {bin.map((b) => (
            <li key={b.id} className="flex items-center gap-2">
              <span className="text-slate-500">{t(`media.kind_${b.kind}`)}</span>
              <span className="font-mono truncate">{b.name}</span>
              <span className="text-slate-500">{formatBytes(b.bytes)}</span>
              <button type="button" onClick={() =>
                  void act(async () => {
                    await MediaService.restore(b.id);
                    return null;
                  })
                } className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-slate-700 hover:bg-slate-800 cursor-pointer">
                <Undo2 className="w-3 h-3" aria-hidden="true" /> {t('media.putBack')}
              </button>
            </li>
          ))}
        </ul>
      )}
      {notice && <p className={`text-[11px] ${notice.ok ? 'text-emerald-300' : 'text-rose-300'}`}>{notice.text}</p>}
    </Panel>
  );
};
