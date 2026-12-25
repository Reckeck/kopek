<script setup lang="ts">
import { cn } from '@/shared/lib/utils'

/**
 * A row of actions meant as ONE line (Q23): equal columns that share the container's width, never a wrap.
 * Children are `Button`s with a background (filled primary, `outline`, `destructive`): a `ghost` one among filled
 * neighbours reads as a stray label (owner, 28.11). Order follows the boards (Q56): the primary action first, the
 * secondary ones after it; «Удалить» is `destructive` (soft red fill, red text, trash icon) and stands where the board
 * puts it — first in a confirmation («Удалить · Отмена»), after the primary elsewhere.
 * Text is cut with an ellipsis before it would wrap.
 * Too many or too long labels for the width: use `stack` (the first button full width, the rest in a row below)
 * or move the extras into a «⋯» menu instead of letting the row wrap.
 */
/**
 * A `Button` is `inline-flex` and wraps its label in `span.contents`, so a bare `text-overflow` never reaches the text and a
 * centred label is cropped on both edges. The label becomes a block that may shrink and ends in «…»;
 * its icon stays inline before the text with an 8 px gap. Children take `px-2` (height unchanged) so short words hold at 360.
 */
const LABEL_TRUNCATES =
  '[&>*>span:first-child]:block [&>*>span:first-child]:min-w-0 [&>*>span:first-child]:truncate [&_svg]:inline [&_svg]:align-middle [&_svg]:mr-2'

const props = withDefaults(defineProps<{ stack?: boolean; class?: string }>(), { stack: false, class: undefined })
</script>

<template>
  <div
    :class="
      cn(
        'grid min-w-0 gap-2 [&>*]:min-w-0 [&>*]:!px-2 [&>*]:overflow-hidden [&>*]:whitespace-nowrap [&_svg]:shrink-0',
        LABEL_TRUNCATES,
        props.stack ? 'grid-cols-2 [&>:first-child]:col-span-2 [&>:nth-child(2):last-child]:col-span-2' : 'grid-flow-col auto-cols-fr',
        props.class,
      )
    "
    data-button-row
    :data-button-row-stack="props.stack || undefined"
  >
    <slot />
  </div>
</template>
