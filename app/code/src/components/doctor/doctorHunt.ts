import { BisectSession } from '../../types';
import { TauriService } from '../../services/tauri';
import { DoctorAction, DoctorCard, DoctorCtx, acts, nav, showMod, toggle } from './doctorCard';

const huntCard = (ctx: DoctorCtx, sess: BisectSession | null): DoctorCard => {
  const { t, paths } = ctx;
  if (!sess) return { text: t('doctorChat.huntNone') };
  if (sess.phase === 'Done') {
    const c = sess.culprit ? ctx.mods.find((x) => x.mod_id === sess.culprit) : undefined;
    const other = ctx.mods.find((x) => x.mod_id === sess.pair_with)?.name ?? sess.pair_with;
    return {
      text: c ? (sess.pair_with ? t('doctorChat.huntDonePair', { mod: c.name, other }) : t('doctorChat.huntDone', { mod: c.name })) : t('doctorChat.huntDoneNone'),
      advice: sess.note ?? undefined,
      actions: acts(showMod(ctx, c), c ? toggle(ctx, c, false) : null),
      source: 'bisect',
    };
  }
  const answer = (label: string, still: boolean) =>
    nav(label, () => {
      void TauriService.bisectAnswer(paths, still)
        .then((next) => {
          ctx.onModsChanged?.();
          ctx.show(huntCard(ctx, next));
        })
        .catch((err) => ctx.show({ text: t('doctorChat.failed', { reason: String(err) }) }));
    });
  return {
    text: t('doctorChat.huntStep', { round: sess.round, trial: sess.trial.length, candidates: sess.candidates.length, left: sess.launches_left }),
    advice: t('doctorChat.huntHow'),
    actions: [
      nav(t('doctorChat.huntPlay'), () => void TauriService.launchSandbox({ pz_install_dir: paths.pz_install_dir, user_zomboid_dir: paths.user_zomboid_dir, test_mode: 'NORMAL' })),
      answer(t('doctorChat.huntStill'), true),
      answer(t('doctorChat.huntGone'), false),
      nav(t('doctorChat.huntStop'), () => {
        void TauriService.bisectStop(paths, null).then(() => {
          ctx.onModsChanged?.();
          ctx.show({ text: t('doctorChat.huntStopped') });
        });
      }),
    ],
    source: 'bisect',
  };
};

const startCard = (ctx: DoctorCtx): DoctorCard => ({
  text: ctx.t('doctorChat.huntOffer', { count: ctx.mods.filter((m) => m.enabled).length }),
  actions: [false, true].map(
    (flaky): DoctorAction => ({
      label: ctx.t(flaky ? 'doctorChat.huntStartFlaky' : 'doctorChat.huntStart'),
      kind: 'change',
      run: async () => {
        const started = await TauriService.bisectStart(ctx.paths, ctx.modsNow(), { flaky });
        ctx.onModsChanged?.();
        ctx.show(huntCard(ctx, started));
        return ctx.t('doctorChat.done');
      },
    }),
  ),
  source: 'bisect',
});

export const huntOffer = (ctx: DoctorCtx): DoctorAction =>
  nav(ctx.t('doctorChat.chips.hunt'), () => {
    void TauriService.bisectState(ctx.paths)
      .catch(() => null)
      .then((sess) => ctx.show(sess && sess.phase !== 'Done' ? huntCard(ctx, sess) : startCard(ctx)));
  });
