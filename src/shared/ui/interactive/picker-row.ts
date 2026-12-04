import { cn } from '@/shared/lib/utils'

import { interactiveVariants } from './interactive.variants'

/**
 * A form line that opens a picker (`<Button variant="row" :class="PICKER_ROW">`): the name on the left, the value and
 * `›` on the right. The line has no padding of its own, so the tint grows 8 px past the text on both sides and the text
 * stays where it was. An open picker does not keep the tint.
 */
export const PICKER_ROW = cn(
  interactiveVariants({ kind: 'row', bleed: true }),
  'h-auto min-h-11 justify-between gap-3 py-3 text-left font-normal data-[state=open]:bg-transparent',
)
