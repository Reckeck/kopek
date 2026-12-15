<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatMonthKey, formatMonthOf, formatPct } from '@/shared/lib/format'
import { LinesChart } from '@/shared/ui/lines-chart'

import { changeLine, countKey, crossesYears } from '../../lib/personal-inflation'
import { monthTicks } from '../../lib/reports-view'
import PersonalInflationOfficial from './PersonalInflationOfficial.vue'

/**
 * The figure of «Моя инфляция» with the span it is over (never a yearly rate), how much of the spending it speaks for,
 * the official one beside it and the line of the change month by month.
 */
const props = defineProps<{ figure: PersonalInflationFigure; official: InflationReading | null }>()
const { t, locale } = useI18n()

const pct = (value: string | number) => formatPct(value, { decimals: 1, signed: true })
const months = computed(() => props.figure.points.map((point) => point.month))
const monthsText = computed(() =>
  t(countKey('personalInflation.months', props.figure.span_months, locale.value), { count: props.figure.span_months }),
)
const span = computed(() => {
  const { first_month: first, last_month: last } = props.figure
  const years = crossesYears(first, last)
  return t('personalInflation.span', {
    months: monthsText.value,
    from: formatMonthOf(first) + (years ? ` ${first.slice(0, 4)}` : ''),
    to: formatMonthKey(last, { month: 'long' }) + (years ? ` ${last.slice(0, 4)}` : ''),
  })
})
const covered = computed(() =>
  t(countKey('personalInflation.covered', props.figure.products_counted, locale.value), {
    count: props.figure.products_counted,
    pct: formatPct(props.figure.covered_pct, { decimals: 0 }),
  }),
)
const series = computed(() => [
  { key: 'prices', label: t('personalInflation.line'), values: changeLine(props.figure.points), tone: 'actual' as const },
])
</script>

<template>
  <div class="grid gap-4" data-personal-figure>
    <div class="grid gap-x-6 gap-y-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div class="grid content-start gap-1">
        <p class="text-xs text-muted-foreground">{{ t('personalInflation.mine') }}</p>
        <p class="figure" data-personal-change>{{ pct(props.figure.change_pct) }}</p>
        <p class="text-sm" data-personal-span>{{ span }}</p>
        <p class="text-sm text-muted-foreground" data-personal-covered>{{ covered }}</p>
      </div>
      <PersonalInflationOfficial v-if="props.official" :official="props.official" />
    </div>
    <p v-if="props.official && props.figure.span_months !== 12" class="text-xs text-muted-foreground" data-personal-spans-differ>
      {{ t('personalInflation.spansDiffer', { months: monthsText }) }}
    </p>
    <div class="grid gap-2">
      <p class="text-sm font-medium">{{ t('personalInflation.chart') }}</p>
      <LinesChart
        :series="series"
        :ticks="monthTicks(months)"
        :rest-index="months.length - 1"
        :heading-of="(index: number) => formatMonthKey(months[index] ?? '')"
        :value-text="pct"
        :alt="`${pct(props.figure.change_pct)} ${span}`"
      />
    </div>
  </div>
</template>
