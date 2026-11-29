<script setup lang="ts">
import type { HTMLAttributes } from 'vue'

import { cn } from '@/shared/lib/utils'

/**
 * A desktop page reads top to bottom in ONE column (owner, 27.11; Q26) that fills the page container to its right
 * edge, lined up with the title and the top bar (owner, 28.11: no empty strip on the right). The right side is shared
 * only with the detail panel (`#panel`, a `DetailPanel`) that opens on a selection; the column narrows to make room for
 * it. A phone is one column anyway.
 */
const props = defineProps<{ columnClass?: HTMLAttributes['class'] }>()
defineSlots<{ default(): unknown; panel?(): unknown }>()
</script>

<template>
  <div class="flex items-start gap-6" data-page-columns>
    <div :class="cn('grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6', props.columnClass)" data-page-column>
      <slot />
    </div>
    <slot name="panel" />
  </div>
</template>
