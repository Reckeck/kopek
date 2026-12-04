<script setup lang="ts">
import { computed } from 'vue'

import { Money } from '@/entities/currency'

import { type PlanFormula, formulaShares } from '../lib/sheets-view'

/**
 * The strip of «План месяца» (mockup): the income split into what is fixed, what is put aside and what is left for
 * flexible spending — the three sums of the formula income − fixed − put aside = flexible.
 */
const props = defineProps<{ formula: PlanFormula; currency: string }>()
const TONES = {
  fixed: 'bg-muted-foreground/40 text-foreground',
  savings: 'bg-primary/60 text-primary-foreground',
  flexible: 'bg-foreground/80 text-background',
} as const
const parts = computed(() => formulaShares(props.formula))
</script>

<template>
  <div class="grid gap-1.5" data-plan-formula>
    <div class="flex h-7 overflow-hidden rounded-lg">
      <div v-for="part in parts" :key="part.key" class="min-w-0" :class="TONES[part.key]" :style="{ width: `${part.percent}%` }" :data-formula-part="part.key" />
    </div>
    <ul class="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
      <li v-for="part in parts" :key="part.key">
        <i18n-t :keypath="`budgetSheets.plan.${part.key}`" tag="span">
          <template #amount><Money :amount="String(part.amount)" :currency="props.currency" :decimals="0" /></template>
        </i18n-t>
      </li>
    </ul>
  </div>
</template>
