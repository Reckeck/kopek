<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatMonthKey } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { Card } from '@/shared/ui/card'
import { Skeleton } from '@/shared/ui/skeleton'

import { useUtilityMonths } from '../model/use-utility-months'
import type { UtilityStatsProps } from '../utility-stats.types'
import UtilityMonthsChart from './UtilityMonthsChart.vue'

/**
 * «По месяцам» (boards 482279, 1029216): how the bill month compares with a year ago and what moved it most, the
 * chart, and its legend. Renders nothing without active items.
 */
const props = withDefaults(defineProps<UtilityStatsProps>(), { propertyId: undefined, months: 12 })
const { t } = useI18n()
const phone = useIsPhone()
const view = useUtilityMonths(() => props.propertyId, props.months)

const summary = computed(() => {
  const last = view.bars.value.at(-1)
  if (!last || last.changePct === null || Math.round(last.changePct) === 0) return t('utilitiesScreen.months.intro')
  const key = last.changePct > 0 ? 'utilitiesScreen.months.dearer' : 'utilitiesScreen.months.cheaper'
  const month = formatMonthKey(last.period, { month: 'long' })
  const text = t(key, { month, pct: Math.abs(Math.round(last.changePct)) })
  return last.cause ? `${text}: ${last.cause.toLowerCase()}` : text
})
const LEGEND = [
  { key: 'thisYear', mark: 'size-2 rounded-xs bg-chart-actual' },
  { key: 'yearAgo', mark: 'size-2 rounded-xs bg-chart-band' },
  { key: 'average', mark: 'w-3 border-t border-dashed border-foreground' },
] as const
</script>

<template>
  <Card v-if="view.items.isPending.value || view.own.value.length" class="grid min-w-0 gap-3" data-utility-months>
    <div class="grid gap-0.5">
      <h3 class="text-base font-medium">{{ t('utilitiesScreen.months.title') }}</h3>
      <p class="min-h-4 text-xs text-muted-foreground">{{ summary }}</p>
    </div>
    <Skeleton v-if="view.pending.value" :style="{ height: `${phone ? 156 : 200}px` }" class="w-full" />
    <UtilityMonthsChart v-else :bars="view.bars.value" :average="view.average.value" :currency="view.currency.value" :height="phone ? 156 : 200" :every-other="phone" />
    <ul class="flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-muted-foreground">
      <li v-for="item in LEGEND" :key="item.key" class="flex h-4 items-center gap-1.5">
        <span :class="item.mark" aria-hidden="true" />{{ t(`utilitiesScreen.months.legend.${item.key}`) }}
      </li>
    </ul>
  </Card>
</template>
