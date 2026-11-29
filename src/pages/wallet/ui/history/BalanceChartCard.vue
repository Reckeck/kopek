<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import {
  type ChartRange,
  type ChartSpan,
  formatChartSpan,
  isPeriod,
  spanDelta,
  spanIndexes,
  spanOperations,
} from '@/shared/lib/chart-span'
import { formatPct } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { storeColorById } from '@/shared/lib/store-tint'
import { Card } from '@/shared/ui/card'
import { ChartRangeSwitch, ChartSpanHead, ChartSpanLink } from '@/shared/ui/chart-span'

import { BALANCE_RANGES, type BalanceDay, type BalanceRange } from '../../lib/balance-chart'
import type { BalanceLine } from '../../lib/balance-line'
import AccountBalanceLine from '../AccountBalanceLine.vue'
import BalanceChart from './BalanceChart.vue'

/**
 * The balance box of «Account — balance history» (boards 442549 phone, 443248 desktop): on a phone the label, the
 * figure and the month's line as on the account page; on a desktop the label as the title and «52 000 ₽ · −49 400 ₽
 * за 30 дней» under it. Then the range switch (with «Период…») and the chart. A span dragged on the chart turns the
 * line into the change over it, with a link to the account's operations of those days.
 */
const props = defineProps<{
  label: string
  amount: string | number
  currency?: string
  line: BalanceLine
  days: BalanceDay[]
  storeId: string
}>()
const range = defineModel<ChartRange<BalanceRange>>('range', { required: true })
const span = defineModel<ChartSpan | null>('span', { default: null })
const { t, locale } = useI18n()
const isPhone = useIsPhone()

const change = computed(() => {
  const first = props.days[0]
  const last = props.days.at(-1)
  return first && last ? last.value - first.value : null
})
const over = computed(() =>
  isPeriod(range.value)
    ? t('chartSpan.over', { range: formatChartSpan(range.value, locale.value) })
    : t(`accountScreen.history.over.${range.value}`),
)
const items = computed(() => BALANCE_RANGES.map((value) => ({ value, label: t(`accountScreen.history.ranges.${value}`) })))
const spanned = computed(() => {
  const ends = spanIndexes(
    props.days.map((day) => day.date),
    span.value,
  )
  if (!span.value || !ends) return null
  const delta = spanDelta(
    props.days.map((day) => day.value),
    ends.first,
    ends.last,
  )
  return {
    ...delta,
    label: formatChartSpan(span.value, locale.value),
    to: spanOperations(span.value, { scope: { store_ids: [props.storeId], include_children: true } }),
  }
})
</script>

<template>
  <Card flush class="grid min-w-0 grid-cols-1 gap-3 rounded-xl p-5" data-balance-history data-tour="account-history">
    <div v-if="isPhone" class="grid gap-0.5">
      <p class="truncate text-sm text-muted-foreground">{{ props.label }}</p>
      <p class="figure"><Money :amount="props.amount" :currency="props.currency" :decimals="0" /></p>
      <ChartSpanHead v-if="spanned" :label="spanned.label" class="h-5 text-sm text-muted-foreground" @clear="span = null">
        <Money :amount="spanned.amount" :currency="props.currency" :decimals="0" signed />
        <template v-if="spanned.pct !== null"> ({{ formatPct(spanned.pct, { signed: true, decimals: 1 }) }})</template>
      </ChartSpanHead>
      <AccountBalanceLine v-else :line="props.line" :currency="props.currency" />
    </div>
    <div v-else class="grid gap-0.5">
      <h2 class="truncate text-base font-medium">{{ props.label }}</h2>
      <ChartSpanHead v-if="spanned" :label="spanned.label" class="h-4 text-xs text-muted-foreground" @clear="span = null">
        <Money :amount="props.amount" :currency="props.currency" :decimals="0" /> ·
        <Money :amount="spanned.amount" :currency="props.currency" :decimals="0" signed />
      </ChartSpanHead>
      <p v-else class="truncate text-xs text-muted-foreground tabular-nums">
        <Money :amount="props.amount" :currency="props.currency" :decimals="0" />
        <template v-if="change !== null">
          · <Money :amount="change" :currency="props.currency" :decimals="0" signed />
          {{ over }}
        </template>
      </p>
    </div>
    <ChartRangeSwitch
      :model-value="range"
      :items="items"
      class="mt-2 justify-self-start"
      :label="t('accountScreen.history.range')"
      attr="data-balance-range-item"
      data-balance-range
      @update:model-value="(value) => (range = value as ChartRange<BalanceRange>)"
    />
    <BalanceChart v-model:span="span" :days="props.days" :currency="props.currency" :color="storeColorById(props.storeId)" />
    <ChartSpanLink v-if="spanned" :to="spanned.to" class="-my-1" />
  </Card>
</template>
