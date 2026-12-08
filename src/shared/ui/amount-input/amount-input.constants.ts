import { CONTROL_HEIGHT, FIELD_SURFACE } from '../control-size'

import type { AmountInputProps } from './amount-input.types'

type AmountSize = NonNullable<AmountInputProps['size']>

/** A form field: the shared field look and a height of the control scale. */
const field = (size: 'default' | 'sm') =>
  `${FIELD_SURFACE} ${CONTROL_HEIGHT[size]} focus-within:border-foreground/55 has-[[aria-invalid=true]]:border-destructive`

/**
 * The frame of the field per size. `hero` / `box` are the one amount a dialog is about (quick add, the operation
 * editor), not form fields. `inline`: no frame of its own, the right half of an exchange box (board 462813).
 */
export const AMOUNT_BOX_SIZE: Record<AmountSize, string> = {
  default: field('default'),
  sm: field('sm'),
  hero: 'h-16 justify-center rounded-md border border-transparent px-1',
  box: 'h-16 rounded-xl border-2 border-foreground px-2 focus-within:ring-1 focus-within:ring-ring',
  inline: `${CONTROL_HEIGHT.default} rounded-md border border-transparent`,
}

/** The digits per size. The phone hero: the number and its currency sit together in the middle (board 533927). */
export const AMOUNT_TEXT_SIZE: Record<AmountSize, string> = {
  default: '',
  sm: '',
  // The size as Tailwind's own classes, so `cn` drops the input's base `text-sm` (a custom `text-hero` would lose to it).
  hero: 'w-auto max-w-full flex-none text-center text-[3rem] leading-[3.25rem] font-medium tabular-nums [field-sizing:content] min-w-[1ch]',
  box: 'text-3xl font-medium',
  inline: 'px-1 text-right text-2xl font-medium',
}

/** The currency after the amount per size. */
export const AMOUNT_SUFFIX_SIZE: Record<AmountSize, string> = {
  default: '',
  sm: '',
  hero: 'pl-1 text-[1.75rem] leading-9 font-medium text-muted-foreground',
  box: 'pr-3 text-xl text-muted-foreground',
  inline: 'text-sm text-muted-foreground',
}
