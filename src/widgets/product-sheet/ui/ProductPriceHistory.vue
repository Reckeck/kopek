<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, useRoute } from 'vue-router'

import { Money } from '@/entities/currency'
import { lacksQuantity } from '@/entities/product'
import { entityLocation } from '@/shared/lib/entity-link'
import { formatDayMonthShort, formatQuantity } from '@/shared/lib/format'
import { unitPriceDecimals } from '@/shared/lib/unit-price'
import { Button } from '@/shared/ui/button'
import { interactiveVariants } from '@/shared/ui/interactive'
import { LinesChart } from '@/shared/ui/lines-chart'
import { ListRow } from '@/shared/ui/list-row'
import { Tabs } from '@/shared/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { priceChart } from '../lib/price-chart'

/** Rows «Показать ещё» adds. */
const MORE_ROWS = 50

/**
 * «Цены» of a product (purchase-items W2.5): one currency at a time (a switch when it was bought in several), a small
 * line of what one cost — per unit when a quantity was said — and the purchases under it, the latest first. A purchase
 * opens its operation; the ones that do not say how much was bought of a product sold by weight are marked and can be
 * shown alone (W3.8), since that is where it is fixed.
 */
const props = defineProps<{ history: ProductPriceHistory[]; unit?: string }>()
const currency = defineModel<string>('currency', { required: true })
const lacking = defineModel<boolean>('lacking', { required: true })
const limit = defineModel<number>('limit', { required: true })
const emit = defineEmits<{ leave: [] }>()
const { t } = useI18n()
const route = useRoute()
const shown = computed(() => props.history.find((entry) => entry.currency === currency.value) ?? props.history[0])
const chart = computed(() => priceChart(shown.value, t('product.price'), formatDayMonthShort))
const latest = computed(() => [...(shown.value?.points ?? [])].reverse())
const gaps = computed(() => latest.value.filter((point) => lacksQuantity(point, props.unit)))
/** With every purchase a gap, or none, there is nothing to choose between. */
const ways = computed(() =>
  gaps.value.length && gaps.value.length < latest.value.length
    ? [
        { value: 'all', label: t('product.purchases.all') },
        { value: 'lacking', label: t('product.purchases.lacking', { count: gaps.value.length }) },
      ]
    : [],
)
const quantityText = (point: ProductPricePoint) =>
  point.quantity ? `${formatQuantity(point.quantity)}${props.unit ? ` ${props.unit}` : ''}` : null
const listed = computed(() => (lacking.value && gaps.value.length ? gaps.value : latest.value))
const rows = computed(() =>
  listed.value.slice(0, limit.value).map((point, at) => {
    const about = [point.place, quantityText(point)].filter(Boolean).join(' · ')
    const lacks = lacksQuantity(point, props.unit)
    return {
      key: `${point.tx_id}-${at}`,
      id: point.tx_id,
      date: formatDayMonthShort(point.date),
      about: about && lacks ? `${about} · ` : about,
      lacks,
      price: point.price,
      unitPrice: point.unit_price,
      unitDecimals: unitPriceDecimals(point.unit_price ?? 0),
    }
  }),
)
const more = computed(() => Math.min(MORE_ROWS, listed.value.length - rows.value.length))
const code = computed(() => (shown.value?.currency ?? '').toUpperCase())
const valueText = (value: number) => `${formatQuantity(value, unitPriceDecimals(value))} ${code.value}`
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
        :model-value="shown?.currency"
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
    <div v-if="gaps.length" class="grid gap-2" data-product-lacking>
      <Tabs
        v-if="ways.length"
        :model-value="lacking ? 'lacking' : 'all'"
        :tabs="ways"
        look="segmented"
        :aria-label="t('product.purchases.label')"
        @update:model-value="(way: string) => (lacking = way === 'lacking')"
      />
      <p class="text-xs text-muted-foreground">{{ t('product.purchases.lackingHint') }}</p>
    </div>
    <div class="divide-y divide-border">
      <RouterLink
        v-for="row in rows"
        :key="row.key"
        :to="entityLocation({ kind: 'tx', id: row.id }, route.query)"
        class="flex items-center gap-2"
        :class="interactiveVariants({ kind: 'row', bleed: true })"
        data-product-point
        @click="emit('leave')"
      >
        <ListRow class="min-w-0 flex-1" :title="row.date">
          <template v-if="row.about || row.lacks" #subtitle>
            {{ row.about }}<span v-if="row.lacks" class="text-warning" data-product-point-lacking>{{ t('product.purchases.without') }}</span>
          </template>
          <template #value>
            <span class="grid text-right tabular-nums">
              <Money :amount="row.price" :currency="code" />
              <span v-if="row.unitPrice" class="text-xs text-muted-foreground">
                <Money :amount="row.unitPrice" :currency="code" :decimals="row.unitDecimals" />{{ props.unit ? ` / ${props.unit}` : '' }}
              </span>
            </span>
          </template>
        </ListRow>
        <ChevronRight class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </RouterLink>
    </div>
    <Button v-if="more > 0" type="button" variant="ghost" class="justify-self-start" data-product-more @click="limit += more">
      {{ t('ui.showMore', { count: more }) }}
    </Button>
  </section>
</template>
