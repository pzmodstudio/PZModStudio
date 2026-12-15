import React, { useEffect, useState } from 'react';
import { Check, Eye, EyeOff, ImagePlus, Lock, Pencil, Sparkles, StickyNote, Tags, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ModGroup, ModInfo, ModMeta, STUDIO_LINK_MOD_ID } from '../../types';
import { StudioPathsUI } from '../settings/SettingsModule';
import { TauriService } from '../../services/tauri';
import { isStudioGroup } from '../../utils/studioMods';
import { GROUP_COLORS, GROUP_COLOR_KEYS, groupActions } from '../../utils/groupPanel';
import studioLogo from '../../../src-tauri/icons/128x128.png';
import { ask } from '../common/ask';

/** Group pictures already read (file name -> data URL): a file name changes with its picture. */
const imageCache = new Map<string, string>();

/** A group's picture as something an <img> shows: the Studio's logo for its own group, null without one. */
export const useGroupImage = (paths: StudioPathsUI, group: Pick<ModGroup, 'name' | 'locked' | 'image'> | null | undefined): string | null => {
  const studio = isStudioGroup(group);
  const file = !studio ? group?.image ?? null : null;
  const [url, setUrl] = useState<string | null>(() => (file ? imageCache.get(file) ?? null : null));
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const known = imageCache.get(file);
    if (known) {
      setUrl(known);
      return;
    }
    let live = true;
    void TauriService.modGroupImage(paths, file)
      .then((u) => {
        imageCache.set(file, u);
        if (live) setUrl(u);
      })
      .catch(() => live && setUrl(null));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, paths.user_zomboid_dir]);
  return studio ? studioLogo : url;
};

/** The small rounded picture of a group heading (nothing when the group has none). */
export const GroupThumb: React.FC<{ paths: StudioPathsUI; group: ModGroup }> = ({ paths, group }) => {
  const url = useGroupImage(paths, group);
  return url ? <img src={url} alt="" className="w-5 h-5 rounded object-cover shrink-0 border border-slate-700/70" /> : null;
};

type OnMeta = (change: () => Promise<ModMeta>, done?: string) => Promise<boolean>;
type T = (key: string, o?: Record<string, unknown>) => string;

/** A picture chosen for the group (the panel's button and the heading's menu). */
export const pickGroupImage = async (paths: StudioPathsUI, group: Pick<ModGroup, 'name'>, onMeta: OnMeta, t: T): Promise<void> => {
  const file = await TauriService.pickOpenFile(t('modList.groupPanel.imageFilter'), 'png,jpg,jpeg,webp,gif');
  if (!file) return;
  await onMeta(() => TauriService.setModGroupImage(paths, group.name, file), t('modList.groupPanel.imageSet', { name: group.name }));
};

/** The group deleted once the player confirms (its mods stay). */
export const deleteGroupConfirmed = async (paths: StudioPathsUI, group: Pick<ModGroup, 'name'>, onMeta: OnMeta, t: T): Promise<void> => {
  if (!(await ask({ body: t('dialogs.meta.deleteGroupConfirm', { name: group.name }), danger: true }))) return;
  void onMeta(() => TauriService.deleteModGroup(paths, group.name), t('modList.groupPanel.deleted', { name: group.name }));
};

interface Props {
  paths: StudioPathsUI;
  group: ModGroup;
  /** Its mods in the list, in load order. */
  members: ModInfo[];
  onSelectMod: (id: string) => void;
  onToggleMod: (id: string) => void;
  onSetAll: (on: boolean) => void;
  onSetHidden: (hidden: boolean) => void;
  /** Every change that hands back the notes and groups (rename, note, picture, colour, delete). */
  onMeta: OnMeta;
  onClose: () => void;
  /** Changes when the heading's menu asks to rename: the name field opens. */
  renameRequest?: number;
}

/** The right pane when a group heading is selected: its picture, note, mods and what can be done with it. */
export const GroupPanel: React.FC<Props> = ({ paths, group, members, onSelectMod, onToggleMod, onSetAll, onSetHidden, onMeta, onClose, renameRequest }) => {
  const { t } = useTranslation();
  const studio = isStudioGroup(group);
  const image = useGroupImage(paths, group);
  const actions = groupActions(group, members);
  const can = (a: string) => actions.includes(a as never);
  const onCount = members.filter((m) => m.enabled).length;
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  useEffect(() => {
    setNoteDraft(null);
    setNameDraft(null);
  }, [group.name]);
  useEffect(() => {
    if (renameRequest && !studio) setNameDraft(group.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renameRequest]);
  const playerNote = studio ? '' : group.note ?? '';
  const studioNote = studio ? t('studioMods.groupNote') : group.studio_note ?? '';
  const accent = group.color ? GROUP_COLORS[group.color] : undefined;

  const pickImage = () => pickGroupImage(paths, group, onMeta, t);
  const rename = async () => {
    const to = (nameDraft ?? '').trim();
    if (!to || to === group.name) {
      setNameDraft(null);
      return;
    }
    if (await onMeta(() => TauriService.renameModGroup(paths, group.name, to), t('modList.groupPanel.renamed', { name: to }))) setNameDraft(null);
  };
  const del = () => deleteGroupConfirmed(paths, group, onMeta, t);

  const smallBtn = 'text-[11px] px-2 py-1 rounded-md border flex items-center gap-1 cursor-pointer transition';

  return (
    <div data-help="modlist.groups" className={`pz-panel pz-surface-glass col-span-12 lg:col-span-4 flex flex-col overflow-hidden shadow border-l-4 ${accent ? accent.edge : 'border-l-transparent'}`}>
      {/* The picture as a cover; without one, a plain band with the default icon. */}
      <div className="relative shrink-0">
        {image ? (
          <img src={image} alt="" className={`w-full h-32 ${studio ? 'object-contain bg-slate-950/80 p-3' : 'object-cover'}`} />
        ) : (
          <div className="w-full h-16 bg-slate-950/60 flex items-center justify-center">
            <Tags className="w-7 h-7 text-slate-600" />
          </div>
        )}
        <button data-tone="neutral" onClick={onClose} title={t('modList.groupPanel.close')} aria-label={t('modList.groupPanel.close')} className="pz-btn pz-btn-icon absolute top-2 right-2 p-1 bg-slate-950/80 text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Header: name, counts, marks. */}
        <div className="space-y-1.5">
          {nameDraft !== null ? (
            <div className="flex items-center gap-1.5">
              <input
                autoFocus
                value={nameDraft}
                maxLength={80}
                onChange={(e) => setNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void rename();
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setNameDraft(null);
                  }
                }}
                className="pz-input flex-1 min-w-0 px-2 py-1 rounded-md bg-slate-950 border border-slate-700 text-sm text-slate-100"
              />
              <button onClick={() => void rename()} title={t('modList.groupPanel.save')} className="p-1 rounded text-emerald-300 hover:bg-slate-800 cursor-pointer"><Check className="w-4 h-4" /></button>
              <button onClick={() => setNameDraft(null)} title={t('modList.groupPanel.cancel')} className="p-1 rounded text-slate-400 hover:bg-slate-800 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
          ) : (
            <h3 className="pz-section-title text-base font-bold text-slate-100 break-words">{group.name}</h3>
          )}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-400">{t('modList.groupBy.count', { on: onCount, count: members.length })}</span>
            {group.hidden && <span className="flex items-center gap-0.5 text-slate-400"><EyeOff className="w-3 h-3" />{t('modList.hide.hiddenMark')}</span>}
            {group.by_studio && !studio && <span className="px-1.5 py-px rounded bg-violet-900/50 text-violet-200 border border-violet-700/50 flex items-center gap-0.5"><Sparkles className="w-3 h-3" />{t('modList.groupPanel.byStudio')}</span>}
            {studio && <span title={t('modList.groupPanel.lockedTitle')} className="px-1.5 py-px rounded bg-slate-800 text-slate-300 border border-slate-700 flex items-center gap-0.5"><Lock className="w-3 h-3" />{t('modList.groupPanel.locked')}</span>}
          </div>
        </div>

        {/* Actions: only what does something for this group. */}
        <div className="flex flex-wrap gap-1.5">
          {can('rename') && nameDraft === null && (
            <button onClick={() => setNameDraft(group.name)} className={`${smallBtn} border-slate-700 text-slate-200 hover:bg-slate-800`}><Pencil className="w-3 h-3" />{t('modList.groupPanel.rename')}</button>
          )}
          {can('hide') && <button onClick={() => onSetHidden(true)} title={t('modList.hide.hideGroupTitle')} className={`${smallBtn} border-slate-700 text-slate-200 hover:bg-slate-800`}><EyeOff className="w-3 h-3" />{t('modList.hide.hideGroup')}</button>}
          {can('show') && <button onClick={() => onSetHidden(false)} className={`${smallBtn} border-slate-700 text-slate-200 hover:bg-slate-800`}><Eye className="w-3 h-3" />{t('modList.hide.showGroup')}</button>}
          {can('allOn') && <button onClick={() => onSetAll(true)} className={`${smallBtn} border-emerald-800/70 text-emerald-300 hover:bg-emerald-950/50`}>{t('modList.groupBy.allOn')}</button>}
          {can('allOff') && <button onClick={() => onSetAll(false)} className={`${smallBtn} border-slate-700 text-slate-300 hover:bg-slate-800`}>{t('modList.groupBy.allOff')}</button>}
          {(can('addImage') || can('changeImage')) && (
            <button onClick={() => void pickImage()} title={t('modList.groupPanel.imageTitle')} className={`${smallBtn} border-slate-700 text-slate-200 hover:bg-slate-800`}>
              <ImagePlus className="w-3 h-3" />{can('changeImage') ? t('modList.groupPanel.changeImage') : t('modList.groupPanel.addImage')}
            </button>
          )}
          {can('removeImage') && (
            <button onClick={() => void onMeta(() => TauriService.clearModGroupImage(paths, group.name))} className={`${smallBtn} border-slate-700 text-slate-300 hover:bg-slate-800`}>
              <X className="w-3 h-3" />{t('modList.groupPanel.removeImage')}
            </button>
          )}
          {can('delete') && (
            <button onClick={del} title={t('modList.groupPanel.deleteTitle')} className={`${smallBtn} border-red-900/60 text-red-300 hover:bg-red-950/40`}><Trash2 className="w-3 h-3" />{t('modList.groupPanel.delete')}</button>
          )}
        </div>

        {/* Colour: a few swatches of the app's palette (none for the Studio's group). */}
        {can('color') && (
          <div className="flex items-center gap-2">
            <span className="pz-quiet text-[11px] text-slate-400">{t('modList.groupPanel.color')}</span>
            {GROUP_COLOR_KEYS.map((k) => (
              <button
                key={k}
                onClick={() => void onMeta(() => TauriService.setModGroupColor(paths, group.name, group.color === k ? null : k))}
                title={t(`modList.groupPanel.color_${k}`)}
                aria-label={t(`modList.groupPanel.color_${k}`)}
                aria-pressed={group.color === k}
                className={`w-4 h-4 rounded-full cursor-pointer ${GROUP_COLORS[k].swatch} ${group.color === k ? 'ring-2 ring-offset-2 ring-offset-slate-900 ring-slate-100' : 'opacity-70 hover:opacity-100'}`}
              />
            ))}
            {group.color && (
              <button onClick={() => void onMeta(() => TauriService.setModGroupColor(paths, group.name, null))} className="text-[11px] text-slate-400 hover:text-slate-200 underline cursor-pointer">{t('modList.groupPanel.noColor')}</button>
            )}
          </div>
        )}

        {/* Notes: the player's (editable here) and the Studio's, apart. */}
        {studioNote && (
          <div className="pz-card-flat border border-violet-800/50 bg-violet-950/30 p-2.5">
            <div className="pz-label text-[10px] font-bold uppercase tracking-wide text-violet-300 mb-1">{t('modList.groupPanel.studioNote')}</div>
            <p className="text-xs text-violet-100 whitespace-pre-wrap break-words">{studioNote}</p>
          </div>
        )}
        {!studio && (
          <div className="pz-card-flat border border-slate-800 bg-slate-950/50 p-2.5">
            <div className="flex items-center justify-between mb-1">
              <span className="pz-label text-[10px] font-bold uppercase tracking-wide text-sky-300 flex items-center gap-1"><StickyNote className="w-3 h-3" />{t('modList.groupPanel.note')}</span>
              {noteDraft === null && (
                <button onClick={() => setNoteDraft(playerNote)} className="text-[11px] text-slate-400 hover:text-sky-300 flex items-center gap-1 cursor-pointer">
                  <Pencil className="w-3 h-3" />{playerNote ? t('modList.groupPanel.editNote') : t('modList.groupPanel.addNote')}
                </button>
              )}
            </div>
            {noteDraft !== null ? (
              <div className="space-y-1.5">
                <textarea
                  autoFocus
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation();
                      setNoteDraft(null);
                    }
                  }}
                  rows={4}
                  maxLength={500}
                  className="pz-input w-full px-2.5 py-2 bg-slate-950 border border-slate-700 text-xs text-slate-100 resize-none"
                />
                <div className="flex justify-end gap-1.5">
                  <button data-tone="neutral" onClick={() => setNoteDraft(null)} className="pz-btn px-2.5 py-1 rounded-md border border-slate-700 text-[11px] text-slate-300 hover:bg-slate-800 cursor-pointer">{t('modList.groupPanel.cancel')}</button>
                  <button data-tone="go"
                    onClick={() => void onMeta(() => TauriService.setModGroupNote(paths, group.name, noteDraft)).then((ok) => ok && setNoteDraft(null))}
                    className="pz-btn pz-btn-primary px-2.5 py-1 rounded-md bg-emerald-700 text-[11px] text-white hover:bg-emerald-600 cursor-pointer"
                  >
                    {t('modList.groupPanel.save')}
                  </button>
                </div>
              </div>
            ) : playerNote ? (
              <p className="text-xs text-sky-100 whitespace-pre-wrap break-words">{playerNote}</p>
            ) : (
              <p className="pz-quiet text-xs text-slate-500">{t('modList.groupPanel.noNote')}</p>
            )}
          </div>
        )}

        {/* Its mods, in load order: a click shows the mod, the switch turns it on or off. */}
        <div>
          <div className="pz-label text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1">{t('modList.groupPanel.members', { count: members.length })}</div>
          {members.length === 0 ? (
            <p className="pz-quiet text-xs text-slate-500">{t('modList.groupPanel.noMembers')}</p>
          ) : (
            <ul className="space-y-0.5">
              {members.map((m) => {
                const locked = m.mod_id === STUDIO_LINK_MOD_ID && m.enabled;
                return (
                  <li key={m.mod_id} className="flex items-center gap-2 px-2 py-1 rounded-md hover:bg-slate-800/60">
                    <button onClick={() => onSelectMod(m.mod_id)} title={m.mod_id} className="flex-1 min-w-0 text-left text-xs text-slate-200 truncate cursor-pointer">
                      {m.name || m.mod_id}
                    </button>
                    {!locked && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={m.enabled}
                        aria-label={m.enabled ? t('modList.groupPanel.switchOff', { name: m.name || m.mod_id }) : t('modList.groupPanel.switchOn', { name: m.name || m.mod_id })}
                        onClick={() => onToggleMod(m.mod_id)}
                        className={`pz-toggle w-8 h-4 shrink-0 p-0.5 flex items-center transition cursor-pointer ${m.enabled ? 'bg-emerald-500 justify-end' : 'bg-slate-700 justify-start'}`}
                      >
                        <span className="w-3 h-3 rounded-full bg-white shadow" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {members.length > 0 && <p className="pz-quiet mt-1 text-[10px] text-slate-500">{t('modList.groupPanel.membersHint')}</p>}
        </div>
      </div>
    </div>
  );
};
