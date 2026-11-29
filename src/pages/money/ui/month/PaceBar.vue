<script setup lang="ts">
import { ProgressBar, type ProgressTone } from '@/shared/ui/progress-bar'

/**
 * The bar of a limit on the Budget boards (439638, 439319): a thin track with what is spent and the
 * «even pace» tick — where spending would stand today if it went evenly over the period (none without `pace`).
 */
const props = defineProps<{ value: number; tone: ProgressTone; pace?: number; label?: string }>()
</script>

<template>
  <div class="relative flex h-3.5 items-center" data-pace-bar>
    <ProgressBar class="w-full" :value="props.value" :tone="props.tone" size="sm" :label="props.label" />
    <div
      v-if="props.pace !== undefined"
      class="absolute inset-y-0 w-0.75 -translate-x-1/2 rounded-full bg-muted-foreground"
      :style="{ left: `${props.pace}%` }"
      aria-hidden="true"
      data-pace-tick
    />
  </div>
</template>
