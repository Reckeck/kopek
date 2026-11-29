<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatChartSpan, spanDelta, spanIndexes, spanOperations } from '@/shared/lib/chart-span'
import { formatMonthKey } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { useChartSpan } from '@/shared/lib/use-chart-span'
import { Card } from '@/shared/ui/card'
import { ChartSpanHead, ChartSpanLink } from '@/shared/ui/chart-span'

import { CATEGORY_CHART } from '../../lib/category-chart'
import type { CategoryView } from '../../model/use-category-view'
import CategoryChart from './CategoryChart.vue'

/**
 * The month of a category: on a phone (475463) the tinted box — «Кафе · ноябрь», what it spent, «из 8 000 ₽ ·
 * превышение 1 800 ₽», the «сверх лимита» mark — over the burn-up; on a desktop (476072) a card titled the same, with
 * «9 800 ₽ из 8 000 ₽ · лимит пройден 16-го» under it and the chart's legend. Days dragged on the chart read as what
 * they spent («2 300 ₽ за 3–12 ноя»), with a link to the category's operations of those days.
 */
const props = defineProps<{ view: CategoryView }>()
const { t, locale } = useI18n()
const isPhone = useIsPhone()
const { span } = useChartSpan()
const spanned = computed(() => {
  const burn = props.view.burn.value
  const ends = spanIndexes(
    burn.map((day) => day.date),
    span.value,
  )
  if (!span.value || !ends) return null
  const { amount } = spanDelta(
    burn.map((day) => day.spent),
    ends.first,
    ends.last,
    0,
  )
  return { amount, label: formatChartSpan(span.value, locale.value), to: spanOperations(span.value, { category: props.view.category.value }) }
})

const monthName = computed(() => formatMonthKey(props.view.month, { month: 'long' }).toLowerCase())
const over = computed(() => props.view.over.value > 0)
const LEGEND = [
  { key: 'spent', mark: 'border-t-2 border-chart-over' },
  { key: 'even', mark: 'border-t-[1.5px] border-dashed border-strong' },
] as const
</script>

<template>
  <section
    v-if="isPhone"
    class="grid min-w-0 gap-3 rounded-xl p-5"
    :class="over ? 'bg-destructive-soft' : 'bg-success-soft'"
    data-tour="category-chart"
    data-category-hero
  >
    <div class="flex items-start justify-between gap-2">
      <div class="grid min-w-0 gap-0.5">
        <p class="truncate text-sm text-muted-foreground">{{ props.view.name.value }} · {{ monthName }}</p>
        <p class="figure truncate"><Money :amount="props.view.spent.value" :currency="props.view.spentCurrency.value" :decimals="0" /></p>
        <ChartSpanHead v-if="spanned" :label="spanned.label" class="h-5 text-sm text-muted-foreground" @clear="span = null">
          <Money :amount="spanned.amount" :currency="props.view.spentCurrency.value" :decimals="0" />
        </ChartSpanHead>
        <p v-else class="min-h-5 text-sm" :class="over ? 'text-destructive' : 'text-muted-foreground'">
          <template v-if="props.view.limit.value !== null">
            {{ t('budgetScreen.of') }} <Money :amount="props.view.limit.value" :currency="props.view.spentCurrency.value" :decimals="0" />
            <template v-if="over">
              · {{ t('budgetCategory.overBy') }} <Money :amount="props.view.over.value" :currency="props.view.spentCurrency.value" :decimals="0" />
            </template>
          </template>
          <template v-else>{{ t('budgetCategory.noLimit') }}</template>
        </p>
      </div>
      <span v-if="over" class="shrink-0 px-2 py-0.75 text-xs font-medium text-destructive">{{ t('budgetCategory.overLimit') }}</span>
    </div>
    <CategoryChart v-model:span="span" :view="props.view" :height="CATEGORY_CHART.phone" />
    <ChartSpanLink v-if="spanned" :to="spanned.to" class="-my-1" />
  </section>
  <Card v-else class="grid min-w-0 gap-3" data-tour="category-chart" data-category-hero>
    <div class="grid gap-1">
      <h3 class="text-base font-medium">{{ props.view.name.value }} · {{ monthName }}</h3>
      <ChartSpanHead v-if="spanned" :label="spanned.label" class="h-4 text-xs text-muted-foreground" @clear="span = null">
        <Money :amount="spanned.amount" :currency="props.view.spentCurrency.value" :decimals="0" />
      </ChartSpanHead>
      <p v-else class="min-h-4 text-xs text-muted-foreground">
        <Money :amount="props.view.spent.value" :currency="props.view.spentCurrency.value" :decimals="0" />
        <template v-if="props.view.limit.value !== null">
          {{ ` ${t('budgetScreen.of')} ` }}<Money :amount="props.view.limit.value" :currency="props.view.spentCurrency.value" :decimals="0" />
        </template>
        <template v-if="props.view.crossed.value">
          {{ ' · ' }}{{ t('budgetCategory.crossed', { day: Number(props.view.crossed.value.date.slice(8)) }) }}
        </template>
      </p>
    </div>
    <CategoryChart v-model:span="span" :view="props.view" :height="CATEGORY_CHART.desktop" />
    <ChartSpanLink v-if="spanned" :to="spanned.to" class="-my-1" />
    <ul class="flex flex-wrap gap-x-3.5 gap-y-1 text-2xs font-medium text-muted-foreground">
      <li v-for="item in LEGEND" :key="item.key" class="flex h-4 items-center gap-1.5">
        <span class="w-3.5" :class="item.mark" aria-hidden="true" />{{ t(`budgetCategory.legend.${item.key}`) }}
      </li>
    </ul>
  </Card>
</template>
