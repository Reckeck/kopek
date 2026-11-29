import type { FILTER_SWITCHES } from '../transaction-filter.constants'

type SwitchField = (typeof FILTER_SWITCHES)[number]['field']

/** Whether a line of the filter is on: «Только без категории» is the category `""`, the rest are flags. */
export function switchOn(filter: TxFilter, field: SwitchField): boolean {
  return field === 'no_category' ? filter.category === '' : Boolean(filter[field])
}

/** The filter with that line turned on or off; turning «без категории» off clears the category. */
export function withSwitch(filter: TxFilter, field: SwitchField, on: boolean): TxFilter {
  if (field === 'no_category') return { ...filter, category: on ? '' : filter.category === '' ? null : filter.category }
  // «Создано автоматически» and «Вручную» exclude each other: turning one on turns the other off.
  const other =
    on && field === 'auto_only' ? { manual_only: false } : on && field === 'manual_only' ? { auto_only: false } : {}
  return { ...filter, ...other, [field]: on }
}
