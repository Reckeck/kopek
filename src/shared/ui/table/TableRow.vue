<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from '@/shared/lib/utils'
import { interactiveVariants } from '@/shared/ui/interactive'

const props = defineProps<{
  class?: HTMLAttributes['class']
}>()
</script>

<template>
  <tr
    data-slot="table-row"
    :class="cn(interactiveVariants({ kind: 'row' }), 'data-[state=selected]:bg-muted border-b', props.class)"
  >
    <slot />
  </tr>
</template>
