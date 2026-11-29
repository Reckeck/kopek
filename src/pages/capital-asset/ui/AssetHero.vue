<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatMonthKey, formatPct, formatQuantity } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { Card } from '@/shared/ui/card'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { ASSET_RANGES, type AssetRange, assetSeries, priceChange } from '../lib/asset-chart'
import { tradeMarks } from '../lib/asset-view'
import type { AssetView } from '../model/use-asset-view'
import AssetChart from './AssetChart.vue'

/**
 * The asset card (boards 383072, 1017793): «BTC · 0,0221», what it is worth now, its move over the month and the day;
 * the range switch and the chart of what the amount held was worth, with «вложено» and the numbered trades; the
 * trades spelled out under it. A pegged coin has no chart — only the figure.
 */
const props = defineProps<{ view: AssetView }>()
const { t, locale } = useI18n()
const isPhone = useIsPhone()
const range = ref<AssetRange>('year')

const totals = computed(() => props.view.totals.value)
const candles = computed(() => props.view.candles.data.value ?? [])
const points = computed(() => {
  const held = props.view.holdings.data.value?.rows[0]
  return assetSeries(candles.value, range.value, totals.value?.quantity ?? 0, Number(held?.price_base ?? 0))
})
const marks = computed(() => tradeMarks(props.view.trades.data.value ?? [], props.view.asset.value, points.value))
const month = computed(() => priceChange(candles.value, 30))
const day = computed(() => props.view.dayChange.value ?? priceChange(candles.value, 1))
const moves = computed(() => {
  const parts: string[] = []
  if (month.value !== null) parts.push(t('assetScreen.perMonth', { pct: formatPct(month.value, { signed: true, decimals: 1 }) }))
  if (day.value !== null) parts.push(t('assetScreen.perDay', { pct: formatPct(day.value, { signed: true, decimals: 1 }) }))
  return parts.join(' · ')
})
const tone = computed(() => ((month.value ?? day.value ?? 0) < 0 ? 'text-destructive' : 'text-success'))
const notes = computed(() =>
  marks.value.map((mark, index) => ({
    number: index + 1,
    text: t(`assetScreen.mark.${mark.kind}`, {
      month: formatMonthKey(mark.ts, { month: 'long' }, locale.value).toLowerCase(),
      amount: `${formatQuantity(mark.quantity, 8)} ${props.view.asset.value.symbol}`,
    }),
  })),
)
const pick = (value: unknown) => {
  if (ASSET_RANGES.includes(value as AssetRange)) range.value = value as AssetRange
}
</script>

<template>
  <Card flush class="grid min-w-0 grid-cols-1 gap-3 rounded-3xl p-5" data-tour="asset-hero" data-asset-hero>
    <div class="grid min-w-0 gap-0.5">
      <p class="truncate text-sm text-muted-foreground">
        {{ props.view.asset.value.symbol }}<template v-if="totals"> · {{ formatQuantity(totals.quantity, 8) }}</template>
      </p>
      <p class="figure" data-asset-value><Money :amount="totals?.value ?? 0" :currency="props.view.currency.value" :decimals="0" /></p>
      <p v-if="moves" class="truncate text-sm font-medium tabular-nums" :class="tone" data-asset-moves>{{ moves }}</p>
    </div>
    <template v-if="props.view.charted.value && points.length > 1">
      <ToggleGroup
        :model-value="range"
        type="single"
        variant="segmented"
        size="sm"
        :spacing="1"
        :aria-label="t('assetScreen.range')"
        class="justify-self-start"
        data-range-switch
        @update:model-value="pick"
      >
        <ToggleGroupItem v-for="value in ASSET_RANGES" :key="value" :value="value" class="px-2.5 text-xs" :data-range="value">
          {{ t(`accountScreen.history.ranges.${value}`) }}
        </ToggleGroupItem>
      </ToggleGroup>
      <AssetChart :points="points" :marks="marks" :invested="totals?.invested ?? null" :currency="props.view.currency.value" :height="isPhone ? 210 : 220" />
      <p v-if="notes.length" class="flex flex-wrap gap-x-3 text-2xs text-muted-foreground" data-asset-notes>
        <span v-for="note in notes" :key="note.number" class="inline-flex items-baseline gap-1">
          <span class="inline-grid size-4 place-items-center rounded-full border border-foreground/40 text-2xs leading-none">{{ note.number }}</span>
          <span>{{ note.text }}</span>
        </span>
      </p>
    </template>
  </Card>
</template>
