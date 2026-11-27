<script setup lang="ts">
import type { HTMLAttributes } from 'vue'

import { cn } from '@/shared/lib/utils'

/**
 * A desktop page reads top to bottom in ONE column (owner, 27.11; Q26): `--container-column` wide (~960 px), the same
 * at 1920, lined up with the title. The right side belongs only to the detail panel (`#panel`, a `DetailPanel`) that
 * opens on a selection; the column narrows when the window cannot hold both. A phone is one column anyway.
 */
const props = defineProps<{ columnClass?: HTMLAttributes['class'] }>()
defineSlots<{ default(): unknown; panel?(): unknown }>()
</script>

<template>
  <div class="flex items-start gap-6" data-page-columns>
    <div :class="cn('grid min-w-0 max-w-column flex-1 grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6', props.columnClass)" data-page-column>
      <slot />
    </div>
    <slot name="panel" />
  </div>
</template>
