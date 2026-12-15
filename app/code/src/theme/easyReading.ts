import { TextLook, defaultText } from './text';

export const EASY_READING: Pick<TextLook, 'size' | 'contrast' | 'weight'> = { size: 125, contrast: 'high', weight: 'bold' };

export const easyReadingOn = (t: TextLook): boolean => t.size > defaultText().size || t.contrast === 'high' || t.weight === 'bold';
