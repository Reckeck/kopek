<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonthShort, formatQuantity } from '@/shared/lib/format'
import { LinesChart } from '@/shared/ui/lines-chart'
import { ListRow } from '@/shared/ui/list-row'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { pointPrice, priceChart } from '../lib/price-chart'

/** Rows of the history shown, the latest first; the chart draws all of them. */
const ROWS = 12

/**
 * «Цены» of a product (purchase-items W2.5): one currency at a time (a switch when it was bought in several), a small
 * line of what one cost — per unit when a quantity was said — and the purchases under it, the latest first.
 */
const props = defineProps<{ history: ProductPriceHistory[]; unit?: string }>()
const { t } = useI18n()
const currency = ref(props.history[0]?.currency ?? '')
watch(
  () => props.history,
  (next) => {
    if (!next.some((entry) => entry.currency === currency.value)) currency.value = next[0]?.currency ?? ''
  },
)
const shown = computed(() => props.history.find((entry) => entry.currency === currency.value))
const chart = computed(() => priceChart(shown.value, t('product.price'), formatDayMonthShort))
const rows = computed(() => [...(shown.value?.points ?? [])].reverse().slice(0, ROWS))
const code = computed(() => currency.value.toUpperCase())
const valueText = (value: number) => `${formatQuantity(value, 2)} ${code.value}`
const subtitle = (point: ProductPricePoint) =>
  [point.place, point.quantity ? `${formatQuantity(point.quantity)}${props.unit ? ` ${props.unit}` : ''}` : null]
    .filter(Boolean)
    .join(' · ')
</script>

<template>
  <section class="grid gap-3" data-product-history>
    <div class="flex min-h-8 items-center justify-between gap-3">
      <h3 class="text-xs font-medium uppercase tracking-wide text-muted-foreground">{{ t('product.history') }}</h3>
      <ToggleGroup
        v-if="props.history.length > 1"
        type="single"
        variant="segmented"
        :spacing="1"
        :model-value="currency"
        :aria-label="t('product.currency')"
        @update:model-value="(value) => value && (currency = String(value))"
      >
        <ToggleGroupItem v-for="entry in props.history" :key="entry.currency" :value="entry.currency">
          {{ entry.currency.toUpperCase() }}
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
    <LinesChart
      v-if="chart"
      class="h-28"
      :series="chart.series"
      :ticks="chart.ticks"
      :rest-index="chart.dates.length - 1"
      :heading-of="(index) => formatDayMonthShort(chart?.dates[index] ?? '')"
      :value-text="valueText"
      :alt="t('product.chartAlt', { count: chart.dates.length })"
      data-product-chart
    />
    <div class="divide-y divide-border">
      <ListRow
        v-for="point in rows"
        :key="`${point.tx_id}-${point.date}`"
        :title="formatDayMonthShort(point.date)"
        :subtitle="subtitle(point) || undefined"
        data-product-point
      >
        <template #value>
          <span class="grid text-right tabular-nums">
            <Money :amount="point.price" :currency="code" />
            <span v-if="point.unit_price" class="text-xs text-muted-foreground">
              <Money :amount="pointPrice(point)" :currency="code" />{{ props.unit ? ` / ${props.unit}` : '' }}
            </span>
          </span>
        </template>
      </ListRow>
    </div>
  </section>
</template>
