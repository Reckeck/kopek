import type { PeriodPreset } from '@/shared/lib/period'

export const FILTER_KINDS: TxKind[] = [
  'payment',
  'topup',
  'transfer',
  'convert',
  'trade_spot',
  'trade_futures',
  'defi',
  'asset_sell',
  'adjustment',
]

/** The period chips at the top of the filter (board 06 «Фильтр») and their label keys. */
export const FILTER_PERIODS: { preset: PeriodPreset; label: string }[] = [
  { preset: 'thisMonth', label: 'filter.chip.thisMonth' },
  { preset: 'lastMonth', label: 'filter.chip.lastMonth' },
  { preset: 'last3', label: 'filter.chip.last3' },
  { preset: 'thisYear', label: 'filter.chip.thisYear' },
  { preset: 'all', label: 'period.preset.all' },
]

type SwitchField =
  | 'auto_only'
  | 'manual_only'
  | 'debt_only'
  | 'with_attachments'
  | 'hide_internal'
  | 'unpriced'
  | 'with_fee'
  | 'no_category'
  | 'card_purchases'

/**
 * The on/off lines of the filter: the board's four first, then the ones the board has no line for.
 * `no_category` is not a field: it is `category: ""` (see `filter-switches.ts`).
 */
export const FILTER_SWITCHES: { field: SwitchField; label: string }[] = [
  { field: 'hide_internal', label: 'filter.hideInternalLong' },
  { field: 'no_category', label: 'filter.noCategory' },
  { field: 'with_attachments', label: 'filter.withFiles' },
  { field: 'auto_only', label: 'filter.autoWritten' },
  { field: 'manual_only', label: 'filter.manualOnly' },
  { field: 'debt_only', label: 'filter.debtOnly' },
  { field: 'unpriced', label: 'filter.unpriced' },
  { field: 'with_fee', label: 'filter.withFee' },
  // Shown with the crypto module only: only it brings card purchases (purchases-journal J3).
  { field: 'card_purchases', label: 'filter.cardPurchases' },
]
