<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatMonthKey } from '@/shared/lib/format'

import { flexibleAverage, structureScale } from '../../lib/budget-page'
import BudgetBlock from './BudgetBlock.vue'

/**
 * «Из чего состоят траты»: six months as stacked columns — fixed, flexible, put aside — with the income as a tick
 * over each; the shown month carries its flexible forecast as an outline.
 */
const props = defineProps<{ overview: BudgetOverview }>()
const { t } = useI18n()

const scale = computed(() => structureScale(props.overview.structure))
const average = computed(() => flexibleAverage(props.overview.structure))
const pct = (value: number) => `${(value / scale.value.top) * 100}%`
const label = (month: string) => formatMonthKey(month, { month: 'short' }).replace('.', '')
const LEGEND = [
  { key: 'fixed', swatch: 'bg-muted-foreground/50' },
  { key: 'flexible', swatch: 'bg-foreground/80' },
  { key: 'putAside', swatch: 'bg-success' },
] as const
</script>

<template>
  <BudgetBlock
    :title="t('budgetPage.structure.title')"
    :hint="t('budgetPage.structure.hint')"
    class="h-full"
    body-class="grid-rows-[auto_1fr_auto_auto]"
    data-budget-structure
    data-tour="budget-structure"
  >
    <div class="relative min-h-44" role="img" :aria-label="t('budgetPage.structure.title')">
      <div class="absolute inset-x-0 top-0 bottom-5 flex gap-3">
        <div v-for="bar in scale.bars" :key="bar.month" class="relative flex h-full flex-1 flex-col-reverse" :data-structure-month="bar.month">
          <div class="w-full bg-muted-foreground/50" :style="{ height: pct(bar.fixed) }" />
          <div class="w-full bg-foreground/80" :style="{ height: pct(bar.flexible) }" />
          <div class="w-full bg-success" :style="{ height: pct(bar.putAside) }" />
          <div v-if="bar.forecast" class="w-full border border-dashed border-strong" :style="{ height: pct(bar.forecast) }" data-structure-forecast />
          <div class="pointer-events-none absolute inset-x-[-0.25rem] border-t-2 border-foreground/70" :style="{ bottom: pct(bar.income) }" />
        </div>
      </div>
      <div class="absolute inset-x-0 bottom-0 flex gap-3 text-2xs text-muted-foreground">
        <span v-for="bar in scale.bars" :key="bar.month" class="flex-1 text-center" :class="bar.current && 'font-medium text-foreground'">{{ label(bar.month) }}</span>
      </div>
    </div>
    <ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <li v-for="item in LEGEND" :key="item.key" class="flex items-center gap-1.5">
        <span class="size-2.5 rounded-sm" :class="item.swatch" aria-hidden="true" />{{ t(`budgetPage.structure.${item.key}`) }}
      </li>
      <li class="flex items-center gap-1.5"><span class="w-3.5 border-t-2 border-foreground/70" aria-hidden="true" />{{ t('budgetPage.structure.income') }}</li>
    </ul>
    <p v-if="average !== null" class="text-xs text-muted-foreground">
      <i18n-t keypath="budgetPage.structure.note" tag="span">
        <template #amount><Money :amount="Math.round(average)" :currency="props.overview.currency" :decimals="0" /></template>
      </i18n-t>
    </p>
  </BudgetBlock>
</template>
