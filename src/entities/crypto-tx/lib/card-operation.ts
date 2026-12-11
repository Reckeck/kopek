/**
 * Whether the source itself described the operation as a card purchase or its refund: the engine writes those under
 * `card:` / `card-refund:` ids. Any other operation with a purchase has one the user attached.
 */
export const isCardOperation = (id: string): boolean => id.startsWith('card:') || id.startsWith('card-refund:')
