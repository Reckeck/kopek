<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { pluralForm } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { Card } from '@/shared/ui/card'

import { RESULT_CHART } from '../lib/result-chart'
import type { ResultStats } from '../lib/result-stats'
import ResultBars from './ResultBars.vue'

/**
 * The chart card of a filter result. Phone (board 409005): «46 операций · такси», the sum as the figure,
 * «в среднем 835 ₽ за операцию · 3 490 ₽ в месяц». Computer (board 409535): «46 операций · такси · 2026»
 * as the title, «38 420 ₽ · в среднем 3 490 ₽ в месяц» under it. The bars under both.
 */
const props = defineProps<{ stats: ResultStats; currency?: string; conditions: string; period: string | null }>()
const emit = defineEmits<{ pick: [key: string] }>()
const { t, locale } = useI18n()
const phone = useIsPhone()

const count = computed(() => t(`filter.result.count.${pluralForm(props.stats.count, locale.value)}`, { count: props.stats.count }))
const title = computed(() => [count.value, props.conditions, ...(phone.value || !props.period ? [] : [props.period])].filter(Boolean).join(' · '))
</script>

<template>
  <Card flush class="grid gap-3 p-5" data-tx-result data-tour="tx-result">
    <div v-if="phone" class="grid min-w-0 gap-0.5">
      <p class="truncate text-sm text-muted-foreground">{{ title }}</p>
      <p class="figure truncate"><Money :amount="Math.abs(props.stats.sum)" :currency="props.currency" :decimals="0" /></p>
      <i18n-t keypath="txResult.perOpMonth" tag="p" class="text-sm text-muted-foreground">
        <template #perOp><Money :amount="Math.abs(props.stats.perOp)" :currency="props.currency" :decimals="0" /></template>
        <template #perMonth><Money :amount="Math.abs(props.stats.perMonth)" :currency="props.currency" :decimals="0" /></template>
      </i18n-t>
    </div>
    <div v-else class="grid min-w-0 gap-1">
      <h2 class="truncate text-base font-medium">{{ title }}</h2>
      <p class="text-xs text-muted-foreground">
        <Money :amount="Math.abs(props.stats.sum)" :currency="props.currency" :decimals="0" /> ·
        <i18n-t keypath="txResult.perMonth" tag="span">
          <template #amount><Money :amount="Math.abs(props.stats.perMonth)" :currency="props.currency" :decimals="0" /></template>
        </i18n-t>
      </p>
    </div>
    <ResultBars
      :months="props.stats.months"
      :average="Math.abs(props.stats.perMonth)"
      :currency="props.currency"
      :height="phone ? RESULT_CHART.phone : RESULT_CHART.desktop"
      @pick="emit('pick', $event)"
    />
  </Card>
</template>
