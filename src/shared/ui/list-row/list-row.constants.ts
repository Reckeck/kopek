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
  large: 'min-h-16',
  compact: 'min-h-11 py-1',
}

/** Title, subtitle and value type per size: the dense rows are Body 14 / Caption 12; `roomy` is 16 / 13, `large` is Body L 16 / Body 14. */
export const LIST_ROW_TEXT_CLASS: Record<ListRowSize, { title: string; subtitle: string; value: string }> = {
  default: { title: 'text-sm', subtitle: 'text-xs', value: 'text-sm' },
  withControl: { title: 'text-sm', subtitle: 'text-xs', value: 'text-sm' },
  roomy: { title: 'text-base', subtitle: 'text-caption', value: 'text-base' },
  large: { title: 'text-base', subtitle: 'text-sm', value: 'text-base' },
  compact: { title: 'text-sm', subtitle: 'text-xs', value: 'text-sm' },
}
