import type { PrimitiveProps } from 'reka-ui'
import type { HTMLAttributes } from 'vue'

import type { InteractiveVariants } from './interactive.variants'

export type InteractiveKind = NonNullable<InteractiveVariants['kind']>

export interface InteractiveProps extends PrimitiveProps {
  kind?: InteractiveKind
  /** `text` only: underline on hover instead of turning the text ink. */
  underline?: boolean
  /** `row` only: a row with `px-0` — the tint extends 8 px past the text on both sides, nothing moves. */
  bleed?: boolean
  class?: HTMLAttributes['class']
}
