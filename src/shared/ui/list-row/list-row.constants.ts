import { MONEY_FLOW_CLASS } from '@/shared/lib/money-flow'

import type { ListRowSize, ListRowTone } from './list-row.types'

/** Ink and positive are the `money-flow` expense and income colours; negative is the only extra. */
export const LIST_ROW_TONE_CLASS: Record<ListRowTone, string> = {
  ink: MONEY_FLOW_CLASS.expense,
  positive: MONEY_FLOW_CLASS.income,
  negative: 'text-money-expense',
}

export const LIST_ROW_SIZE_CLASS: Record<ListRowSize, string> = {
  default: 'min-h-14',
  withControl: 'min-h-16',
  roomy: 'min-h-16',
}

/** Title, subtitle and value text per size: only `roomy` reads larger. */
export const LIST_ROW_TEXT_CLASS: Record<ListRowSize, { title: string; subtitle: string; value: string }> = {
  default: { title: 'text-sm', subtitle: 'text-xs', value: 'text-sm' },
  withControl: { title: 'text-sm', subtitle: 'text-xs', value: 'text-sm' },
  roomy: { title: 'text-base', subtitle: 'text-caption', value: 'text-base' },
}
