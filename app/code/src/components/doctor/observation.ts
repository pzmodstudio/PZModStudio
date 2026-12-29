import type { TranslatedErrorCard } from '../../types';
import type { FeedbackTarget } from '../../services/doctorMemory';

type Signal = Pick<TranslatedErrorCard, 'code' | 'raw_error' | 'log'>;

export function symptom({ code, raw_error: line, log }: Signal) {
  if (log === 'server') return null;
  if (code === 'java_mod_error') {
    if (line.includes('[VSH] error in VSHOutlineRenderer.drawWorld')) return 'outline';
    if (line.includes('[FishingView][java] wider fish spots switched off')) return 'fishing';
  }
  if (code === 'java_mod_warn') {
    if (line.includes('[ViewpointThrow][warn] 3D effects unavailable')) return 'throwing';
    if (line.includes('[TrueWeathers][warn] snow on players:')) return 'snow';
    if (line.includes('[TrueWeathers][warn] vehicle glass:') && line.includes('rain on vehicle glass off')) return 'glass';
  }
  if (code === 'java_shader_failed' && line.includes('[Viewpoint]') && line.includes('light.frag')) return 'lighting';
  if (code === 'door_npc' && line.includes('IsoDoor.ToggleDoorActual') && line.includes('ThumpState')) return 'door';
  return null;
}

export function observation(card: Signal, modId: string): FeedbackTarget | null {
  const issue = symptom(card);
  if (!issue) return null;
  return { kind: 'observation', code: issue, mod_id: modId, key: 'gameplay:' + (card.log ?? 'game') + ':' + issue, extra: { diagnostic: card.code ?? '', yes: 'symptom_seen', no: 'symptom_not_seen', unsure: 'not_tested' } };
}
