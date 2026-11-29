import type { MoneyInputSize } from './money-input.types'

/** The currency chip keeps one width per size, so another currency never moves the amount (rule 17). */
export const MONEY_CURRENCY_WIDTH: Record<MoneyInputSize, string> = {
  default: 'min-w-20',
  lg: 'min-w-22',
  hero: 'min-w-24',
  box: 'min-w-26',
  inline: 'min-w-20',
}

/** The chip's height and text per size: it sits inside the field's border with a margin, in the field's rhythm. */
export const MONEY_CURRENCY_CHIP: Record<MoneyInputSize, string> = {
  default: 'h-7 px-2 text-xs',
  lg: 'h-9 px-2.5 text-sm',
  hero: 'h-10 px-3 text-base',
  box: 'h-10 px-3 text-base',
  inline: 'h-8 px-2 text-sm',
}
