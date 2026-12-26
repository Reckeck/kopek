<script setup lang="ts">
import { computed } from 'vue'

import { legDecimals } from '@/shared/lib/leg-decimals'

import Money from '../money/Money.vue'

/**
 * Sums in their own currencies side by side, «A · B», the first `limit` of them and «+N» for the rest. One line: the
 * caller names all of them in a title.
 */
const props = withDefaults(
  defineProps<{ sums: readonly { currency: string; amount: number }[]; limit?: number; signed?: boolean }>(),
  { limit: 2, signed: true },
)
const shown = computed(() => props.sums.slice(0, props.limit))
const hidden = computed(() => Math.max(0, props.sums.length - props.limit))
</script>

<template>
  <span class="inline-flex items-baseline gap-1.5 whitespace-nowrap" data-money-sums>
    <template v-for="(sum, index) in shown" :key="sum.currency">
      <span v-if="index > 0" aria-hidden="true">·</span>
      <Money :amount="sum.amount" :currency="sum.currency" :decimals="legDecimals(sum.amount)" :signed="props.signed" :convert="false" tiny />
    </template>
    <span v-if="hidden > 0" data-money-sums-more>+{{ hidden }}</span>
  </span>
</template>
