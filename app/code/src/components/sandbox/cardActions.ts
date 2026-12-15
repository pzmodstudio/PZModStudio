const NOTHING_TO_DO = /^Nothing to do(:|\.| to play)/;

export const saysNothingToDo = (card: { recommended_action?: string | null }): boolean => NOTHING_TO_DO.test((card.recommended_action ?? '').trim());
