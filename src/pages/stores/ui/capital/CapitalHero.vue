<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { type ChartSpan, formatChartSpan, isPeriod, spanDelta, spanIndexes, spanOperations } from '@/shared/lib/chart-span'
import { formatMonthKey, formatPct } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { Card } from '@/shared/ui/card'
import { ChartLegend } from '@/shared/ui/chart-legend'
import { ChartSpanHead, ChartSpanLink } from '@/shared/ui/chart-span'

import type { ChartRange } from '@/shared/lib/chart-span'

import type { CapitalMonth, CapitalRange } from '../../lib/capital-chart'
import type { CapitalMark } from '../../lib/capital-marks'
import type { CapitalChange } from '../../lib/capital-classes'
import CapitalAtDate from './CapitalAtDate.vue'
import CapitalChart from './CapitalChart.vue'
import CapitalRangeSwitch from './CapitalRangeSwitch.vue'

/**
 * The «Капитал» card (boards 441287 phone, 441799 desktop): the label, the figure and its change over the chart's
 * range — the words follow the range (Q37: «за месяц» under a 1Г chart misled); the range switch (under the figure on
 * a phone, at the right on a desktop); the chart with its legend and notes. The shares moved into «Из чего состоит».
 */
const props = defineProps<{
  total: number
  change: CapitalChange | null
  months: CapitalMonth[]
  marks: CapitalMark[]
  currency?: string
  /** The day the figures are read at; `live` is today's. */
  at: { date: string; today: string; live: boolean }
}>()
const emit = defineEmits<{ pickAt: [day: string | null]; resetAt: [] }>()
const range = defineModel<ChartRange<CapitalRange>>('range', { required: true })
/** A span dragged on the chart: the change then reads for it, with a link to its operations (all accounts). */
const span = defineModel<ChartSpan | null>('span', { default: null })
const { t, locale } = useI18n()
const isPhone = useIsPhone()

const legend = computed(() => [
  { label: t('capitalScreen.legend.capital'), tone: 'actual' as const, line: true },
  ...(props.months.some((month) => month.yearAgo !== null)
    ? [{ label: t('capitalScreen.legend.yearAgo'), tone: 'reference' as const, dashed: true }]
    : []),
])
const spanned = computed(() => {
  const ends = spanIndexes(
    props.months.map((month) => month.month),
    span.value,
  )
  if (!span.value || !ends) return null
  const delta = spanDelta(
    props.months.map((month) => month.value),
    ends.first,
    ends.last,
  )
  return { ...delta, label: formatChartSpan(span.value, locale.value), to: spanOperations(span.value) }
})
const changeLabel = computed(() =>
  isPeriod(range.value)
    ? t('capitalScreen.change.period', { span: formatChartSpan(range.value, locale.value) })
    : t(`capitalScreen.change.${range.value}`),
)
const notes = computed(() =>
  props.marks.map((mark, index) => ({
    number: index + 1,
    month: formatMonthKey(mark.month, { month: 'long' }, locale.value).toLowerCase(),
    mark,
  })),
)
</script>

<template>
  <Card flush class="grid min-w-0 grid-cols-1 gap-3 rounded-3xl p-5" data-tour="wealth-head" data-net-worth>
    <div class="flex items-start justify-between gap-3">
      <div class="grid min-w-0 gap-0.5">
        <p class="text-sm text-muted-foreground">{{ t('capitalScreen.title') }}</p>
        <CapitalAtDate
          :date="props.at.date"
          :today="props.at.today"
          :live="props.at.live"
          class="-ml-1"
          @pick="(day) => emit('pickAt', day)"
          @reset="emit('resetAt')"
        />
        <p class="figure" data-net-worth-total><Money :amount="props.total" :currency="props.currency" :decimals="0" /></p>
        <ChartSpanHead
          v-if="spanned"
          :label="spanned.label"
          class="h-5 text-sm font-medium"
          :class="spanned.amount < 0 ? 'text-destructive' : 'text-success'"
          @clear="span = null"
        >
          <Money :amount="spanned.amount" :currency="props.currency" :decimals="0" signed />
          <template v-if="spanned.pct !== null"> ({{ formatPct(spanned.pct, { signed: true, decimals: 1 }) }})</template>
        </ChartSpanHead>
        <p v-else-if="props.change" class="truncate text-sm font-medium tabular-nums" :class="props.change.amount < 0 ? 'text-destructive' : 'text-success'">
          <Money :amount="props.change.amount" :currency="props.currency" :decimals="0" signed />
          <template v-if="props.change.pct !== null"> ({{ formatPct(props.change.pct, { signed: true, decimals: 1 }) }})</template>
          {{ changeLabel }}
        </p>
      </div>
      <CapitalRangeSwitch v-if="!isPhone" v-model="range" class="shrink-0" />
    </div>
    <CapitalRangeSwitch v-if="isPhone" v-model="range" class="justify-self-start" />
    <CapitalChart v-model:span="span" :months="props.months" :marks="props.marks" :currency="props.currency" :height="isPhone ? 210 : 250" />
    <ChartSpanLink v-if="spanned" :to="spanned.to" class="-my-1" />
    <ChartLegend :items="legend" class="pt-1.5" />
    <p v-if="notes.length" class="flex flex-wrap gap-x-3 text-2xs text-muted-foreground" data-capital-notes>
      <span v-for="note in notes" :key="note.number" class="inline-flex items-baseline gap-1">
        <span class="inline-grid size-4 place-items-center rounded-full border border-foreground/40 text-2xs leading-none">{{ note.number }}</span>
        <span>
          {{ note.month }}: {{ t(`capitalScreen.mark.${note.mark.kind}`) }}
          <Money :amount="note.mark.delta" :currency="props.currency" :decimals="0" signed />
        </span>
      </span>
    </p>
  </Card>
</template>
