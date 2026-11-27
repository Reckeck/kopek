<script setup lang="ts">
import { computed } from 'vue'

import { ProgressBar } from '@/shared/ui/progress-bar'

import { limitBarGeometry } from '../lib/budget-view'

/**
 * The bar of a limit (Budget boards 439638, 439319): under the limit a thin track with the spent share, past it the track is
 * scaled to the spent amount — the in-limit part in the normal colour, the limit mark, then the overrun in red. `pace` is the
 * «even pace» tick as a share of the limit (none without it); it is squeezed to stay on the in-limit part when over.
 */
const props = defineProps<{ spent: number; limit: number; warn: boolean; pace?: number; label?: string }>()
const geometry = computed(() => limitBarGeometry(props.spent, props.limit, props.warn))
const paceAt = computed(() => {
  if (props.pace === undefined) return null
  const share = Math.min(100, Math.max(0, props.pace))
  return geometry.value.limitAt === undefined ? share : (share * geometry.value.limitAt) / 100
})
</script>

<template>
  <div class="relative flex h-3.5 items-center" data-limit-bar :data-over="geometry.limitAt !== undefined || undefined">
    <ProgressBar v-if="geometry.limitAt === undefined" class="w-full" :value="geometry.value" :tone="geometry.tone" size="sm" :label="props.label" />
    <div
      v-else
      class="relative h-1.5 w-full overflow-hidden rounded-full bg-muted"
      role="progressbar"
      :aria-label="props.label"
      aria-valuemin="0"
      aria-valuemax="100"
      aria-valuenow="100"
    >
      <div class="absolute inset-0 rounded-full bg-primary" :style="{ transform: `translateX(${geometry.limitAt - 100}%)` }" data-limit-in />
      <div class="absolute inset-0 rounded-full bg-destructive" :style="{ transform: `translateX(${geometry.limitAt}%)` }" data-limit-over />
    </div>
    <div
      v-if="geometry.limitAt !== undefined"
      class="absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
      :style="{ left: `${geometry.limitAt}%` }"
      aria-hidden="true"
      data-limit-mark
    />
    <div
      v-if="paceAt !== null"
      class="absolute inset-y-0 w-0.75 -translate-x-1/2 rounded-full bg-muted-foreground"
      :style="{ left: `${paceAt}%` }"
      aria-hidden="true"
      data-pace-tick
    />
  </div>
</template>
