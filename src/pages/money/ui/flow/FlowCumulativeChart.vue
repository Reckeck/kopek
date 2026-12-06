<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { chartColors } from '@/shared/lib/chart-theme'
import { Chart } from '@/shared/lib/echarts'
import { useReportBasisStore } from '@/shared/store'
import { ChartLegend, type ChartLegendItem } from '@/shared/ui/chart-legend'
import { Skeleton } from '@/shared/ui/skeleton'

import { cumulativeDrawn, cumulativeNow, cumulativeOption } from '../../lib/cumulative-chart'

/**
 * Q2a «Am I spending more than usual?»: the answer in words first (today's running total and how far it is from the
 * usual month by the same day), then the two growing lines with the limit. Without a baseline the usual line is
 * absent and the caption says «мало истории»; with fewer than three lived days the sentence stands alone.
 */
const props = defineProps<{ days: readonly CumDay[] | null; limit: number | null; currency: string; running: boolean; usualMonths: number }>()
const { t } = useI18n()
const reading = useReportBasisStore()

const now = computed(() => (props.days ? cumulativeNow(props.days) : null))
const drawn = computed(() => props.days !== null && cumulativeDrawn(props.days))
const labels = computed(() => ({ actual: t('monthFlow.chart.actual'), usual: t('monthFlow.chart.usual'), limit: t('monthFlow.chart.limit') }))
const option = computed(() =>
  cumulativeOption(chartColors(), { days: props.days ?? [], limit: props.limit, currency: props.currency, today: props.running, labels: labels.value }),
)
const legend = computed<ChartLegendItem[]>(() => [
  { label: labels.value.actual, tone: 'actual', line: true },
  ...(props.usualMonths > 0 ? [{ label: labels.value.usual, tone: 'reference' as const, dashed: true }] : []),
  ...(props.limit !== null ? [{ label: labels.value.limit, tone: 'over' as const, dashed: true }] : []),
])
</script>

<template>
  <section class="grid min-w-0 gap-2" data-flow-chart data-tour="flow-chart">
    <Skeleton v-if="!props.days" class="h-40 w-full rounded-md md:h-48" />
    <template v-else>
      <p v-if="now" class="text-sm" data-flow-chart-now>
        <i18n-t :keypath="props.running ? 'monthFlow.chart.today' : 'monthFlow.chart.total'" tag="span">
          <template #day>{{ now.day }}</template>
          <template #spent><Money class="font-medium" :amount="now.spent" :currency="props.currency" :decimals="0" /></template>
        </i18n-t>
        <template v-if="now.delta !== null && Math.abs(now.delta) >= 1">
          —
          <i18n-t :keypath="now.delta > 0 ? 'monthFlow.chart.more' : 'monthFlow.chart.less'" tag="span" :class="now.delta > 0 ? 'text-destructive' : 'text-success'">
            <template #amount><Money :amount="Math.abs(now.delta)" :currency="props.currency" :decimals="0" /></template>
          </i18n-t>
        </template>
      </p>
      <p v-else class="text-sm text-muted-foreground">{{ t('monthFlow.chart.none') }}</p>
      <div v-if="drawn" class="h-40 min-w-0 md:h-48" data-flow-chart-plot>
        <Chart :option="option" class="h-full w-full" role="img" :aria-label="t('monthFlow.chart.title')" />
      </div>
      <ChartLegend v-if="drawn" :items="legend" />
      <p class="text-xs text-muted-foreground" data-flow-chart-caption>
        {{ t('monthFlow.chart.title') }} · {{ t(`reportBasis.${reading.basis}`) }}<template v-if="props.usualMonths === 0"> · {{ t('monthFlow.chart.noBaseline') }}</template>
        <template v-else> · {{ t('monthFlow.chart.baseline', { count: props.usualMonths }) }}</template>
      </p>
    </template>
  </section>
</template>
