/** The input of an item as the core stores it: the edit form's base and the model of `Refresh` (an item carries an id on top). */
export function utilityInputOf(item: UtilityItem): UtilityInput {
  return {
    name: item.name,
    active: item.active,
    kind: item.kind,
    currency: item.currency,
    property_id: item.property_id,
    store_id: item.store_id,
    category: item.category,
  }
}

/** The units a meter usually counts in (Q89): offered under «Единица», any other text is fine too. */
export const METER_UNITS = ['кВт·ч', 'м³', 'Гкал', 'ед.'] as const

/** A unit that is only a number (`157.50`) is a price typed in the wrong row (Q89). */
export const unitIssue = (unit: string): boolean => /^[\s\d.,+-]+$/.test(unit.trim()) && /\d/.test(unit)
