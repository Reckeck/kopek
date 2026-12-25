<script setup lang="ts">
import { cn } from '@/shared/lib/utils'
import { Scroller } from '@/shared/ui/scroller'

/**
 * The part of a detail panel that may scroll (a list, a long form's fields): it takes the height left by the parts
 * around it, which stay put. The panel itself never scrolls as a whole; content wraps only what can grow.
 */
const props = defineProps<{ class?: string }>()
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col" data-detail-panel-scroll>
    <Scroller :class="cn('relative min-h-0 flex-1 overscroll-contain', props.class)"><slot /></Scroller>
  </div>
</template>
