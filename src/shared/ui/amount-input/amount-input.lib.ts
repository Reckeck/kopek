import { cn } from '@/shared/lib/utils'

import { AMOUNT_TEXT_SIZE } from './amount-input.constants'
import type { AmountInputProps } from './amount-input.types'

type AmountSize = NonNullable<AmountInputProps['size']>

/**
 * The text classes of the amount for its size. The `inline` amount shares its row with a wallet name, so a long
 * number steps its font down instead of being cut at the field's edge; group separators count, they take room too.
 */
export function amountTextSize(size: AmountSize, display: string): string {
  if (size !== 'inline') return AMOUNT_TEXT_SIZE[size]
  return cn(AMOUNT_TEXT_SIZE.inline, display.length >= 9 ? 'text-lg' : display.length >= 7 && 'text-xl')
}
