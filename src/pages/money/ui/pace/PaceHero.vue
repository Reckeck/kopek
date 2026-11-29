<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { formatDayMonth } from '@/shared/lib/format'
import { EntityLink } from '@/shared/ui/entity-link'

import type { PaceView } from '../../model/use-pace-view'
import PaceChart from './PaceChart.vue'

/**
 * The pace box (boards 475205, 996696): left to the month's end and the even share that ends it at zero, the
 * «в темпе» mark, the burn-down chart, its legend and what the numbered marks are.
 */
const props = defineProps<{ view: PaceView }>()
const { t } = useI18n()

const LEGEND = [
  { key: 'left', mark: 'border-t-2 border-chart-actual' },
  { key: 'plan', mark: 'border-t-[1.5px] border-dashed border-strong' },
  { key: 'forecast', mark: 'border-t-2 border-dashed border-chart-actual' },
] as const
const categoryName = (key: string | null) => (key ? categoryKeyLabel(key, props.view.categories.data.value, t) : '')
</script>

<template>
  <section class="grid min-w-0 gap-3 rounded-xl bg-success-soft p-5" data-tour="pace-chart" data-pace-hero>
    <div class="flex items-start justify-between gap-2">
      <div class="grid min-w-0 gap-0.5">
        <p class="truncate text-sm text-muted-foreground">{{ t('budgetScreen.leftUntil', { date: formatDayMonth(props.view.monthEnd.value) }) }}</p>
        <p class="figure truncate">
          <Money v-if="props.view.left.value !== null" :amount="props.view.left.value" :currency="props.view.currency.value" :decimals="0" />
          <template v-else>—</template>
        </p>
        <p class="text-sm text-muted-foreground">
          <template v-if="props.view.perDay.value !== null">
            <Money :amount="props.view.perDay.value" :currency="props.view.currency.value" :decimals="0" /> {{ t('budgetScreen.perDayToZero') }}
          </template>
          <template v-else>&nbsp;</template>
        </p>
      </div>
      <span class="shrink-0 px-2 py-0.75 text-xs font-medium" :class="props.view.onPace.value ? 'text-success' : 'text-warning'">
        {{ t(props.view.onPace.value ? 'budgetScreen.onPace' : 'budgetScreen.offPace') }}
      </span>
    </div>
    <PaceChart :view="props.view" />
    <ul class="flex flex-wrap gap-x-3.5 gap-y-1 text-2xs font-medium text-muted-foreground">
      <li v-for="item in LEGEND" :key="item.key" class="flex h-4 items-center gap-1.5">
        <span class="w-3.5" :class="item.mark" aria-hidden="true" />{{ t(`budgetPace.legend.${item.key}`) }}
      </li>
    </ul>
    <p v-if="props.view.markers.value.length" class="flex flex-wrap gap-x-2 gap-y-1 text-2xs font-medium text-tertiary" data-pace-markers>
      <span v-for="marker in props.view.markers.value" :key="marker.index" class="inline-flex items-center gap-1">
        <span class="inline-flex size-3.5 items-center justify-center rounded-full border border-current text-[0.5625rem]" aria-hidden="true">
          {{ marker.index }}
        </span>
        {{ t('budgetPace.markerDay', { day: Number(marker.date.slice(8)) }) }}
        <EntityLink v-if="marker.category" :target="{ kind: 'category', id: marker.category }" :label="categoryName(marker.category)" plain :menu="false" />
        <Money :amount="marker.amount" :currency="props.view.currency.value" :decimals="0" />
      </span>
    </p>
  </section>
</template>
