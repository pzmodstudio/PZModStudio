import type React from 'react';
import i18next from 'i18next';
import { Newspaper, Globe, HelpCircle, Layers, Library, Puzzle, Stethoscope } from 'lucide-react';
import type { WinKind } from '../../utils/windows';

/** The same icons as the pins of each kind. */
export const KIND_ICON: Record<WinKind, React.ElementType> = { news: Newspaper, mod: Puzzle, workshop: Globe, collection: Library, profile: Layers, help: HelpCircle, diagnosis: Stethoscope };

export const kindName = (kind: WinKind): string => (kind === 'news' ? i18next.t('hub.card.news') : kind === 'help' ? i18next.t('help.title') : kind === 'diagnosis' ? i18next.t('modDiagnosis.kind') : i18next.t(`nav.pins.kind.${kind}`));
