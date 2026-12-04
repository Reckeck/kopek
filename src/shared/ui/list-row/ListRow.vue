<script setup lang="ts">
import { cn } from '@/shared/lib/utils'

import { IconBadge } from '@/shared/ui/icon-badge'

import { LIST_ROW_SIZE_CLASS, LIST_ROW_TEXT_CLASS, LIST_ROW_TONE_CLASS } from './list-row.constants'
import type { ListRowProps } from './list-row.types'

/**
 * A row of a list of things (a wallet, a contact): icon circle, title with a
 * subtitle under it, and a value at the end in ink, positive or negative.
 * A `#leading` slot takes another mark (a person's initials), a `#subtitle` slot a line with amounts in it.
 * 56 px tall (64 px with `size="withControl"` or the larger `roomy`); the owner makes it a link or a button by wrapping it,
 * and the wrapper wears the hover and focus: `<Interactive as-child kind="row"><RouterLink :to><ListRow … /></RouterLink></Interactive>`
 * (or `interactiveVariants({ kind: 'row' })` as the class of a `Button`).
 */
const props = withDefaults(defineProps<ListRowProps>(), { subtitle: undefined, icon: undefined, value: undefined, tone: 'ink', size: 'default', wrapSubtitle: false })
/** `title`: the title with links in it (an entity it names); its text stays `title` for the menus. */
defineSlots<{ value?(): unknown; leading?(): unknown; subtitle?(): unknown; title?(): unknown }>()
</script>

<template>
  <div :class="cn('flex items-center gap-3 py-2', LIST_ROW_SIZE_CLASS[props.size])">
    <slot name="leading"><IconBadge v-if="props.icon" :icon="props.icon" size="md" data-list-row-icon /></slot>
    <div class="min-w-0 flex-1">
      <p :class="cn('truncate font-medium', LIST_ROW_TEXT_CLASS[props.size].title)" data-list-row-title><slot name="title">{{ props.title }}</slot></p>
      <p
        v-if="props.subtitle || $slots.subtitle"
        :class="cn(!props.wrapSubtitle && 'truncate', 'text-muted-foreground', LIST_ROW_TEXT_CLASS[props.size].subtitle)"
        data-list-row-subtitle
      >
        <slot name="subtitle">{{ props.subtitle }}</slot>
      </p>
    </div>
    <div
      v-if="props.value || $slots.value"
      :class="cn('shrink-0 whitespace-nowrap text-right font-medium tabular-nums', LIST_ROW_TEXT_CLASS[props.size].value, LIST_ROW_TONE_CLASS[props.tone])"
      data-list-row-value
    >
      <slot name="value">{{ props.value }}</slot>
    </div>
  </div>
</template>
