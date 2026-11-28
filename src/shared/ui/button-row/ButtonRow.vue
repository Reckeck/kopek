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
const props = withDefaults(defineProps<{ stack?: boolean; class?: string }>(), { stack: false, class: undefined })
</script>

<template>
  <div
    :class="
      cn(
        'grid min-w-0 gap-2 [&>*]:min-w-0 [&>*]:overflow-hidden [&>*]:text-ellipsis [&>*]:whitespace-nowrap [&_svg]:shrink-0',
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
