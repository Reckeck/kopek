import type { MoneyInputSize } from './money-input.types'

/** The currency segment keeps one width per size, so another currency never moves the amount (rule 17). */
export const MONEY_CURRENCY_WIDTH: Record<MoneyInputSize, string> = {
  default: 'min-w-20',
  sm: 'min-w-18',
  hero: 'min-w-24',
  box: 'min-w-26',
  inline: 'min-w-20',
}

/** The segment's padding and text per size: it fills the field's height at its right edge, behind a divider. */
export const MONEY_CURRENCY_CHIP: Record<MoneyInputSize, string> = {
  default: 'px-3 text-sm',
  sm: 'px-2.5 text-xs',
  hero: 'px-4 text-base',
  box: 'px-4 text-base',
  inline: 'px-2.5 text-sm',
}
