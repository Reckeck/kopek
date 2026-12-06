<script setup lang="ts">
import { Money } from '@/entities/currency'

import { useBasisWas } from '../model/use-basis-was'

/**
 * «old → new» over a figure the flip of the month's reading has just changed (budget rework W3d). It lies over the
 * figure for a moment (the host is `relative` and places it by class), so nothing around it moves.
 */
const props = defineProps<{ amount: string | number | null | undefined; currency: string }>()
const was = useBasisWas(() => props.amount)
</script>

<template>
  <span
    v-if="was !== null"
    :class="[
      'basis-was pointer-events-none absolute z-10 flex items-center gap-1.5 rounded-md border border-border bg-popover',
      'px-2 py-1 text-xs font-normal whitespace-nowrap text-muted-foreground tabular-nums shadow-sm',
    ]"
    aria-hidden="true"
    data-basis-was
  >
    <Money :amount="was" :currency="props.currency" :decimals="0" />
    <span>→</span>
    <Money class="font-medium text-foreground" :amount="props.amount ?? 0" :currency="props.currency" :decimals="0" />
  </span>
</template>
