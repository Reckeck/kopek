<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'

import TaxCardHead from './TaxCardHead.vue'

/**
 * «По кварталам» (boards «Tax board», «quarter»): a bar per quarter's income, the current one dark, then the periods
 * cumulatively — income, tax less contributions, the advance due and whether it is paid.
 */
const props = defineProps<{ usn: UsnIncomeBoard; asOf: string }>()
const { t } = useI18n()
const ROMAN = ['I', 'II', 'III', 'IV']
const highest = computed(() => Math.max(1, ...props.usn.periods.map((period) => Number(period.income))))
const current = computed(() => {
  const month = Number(props.asOf.slice(5, 7))
  return props.asOf.startsWith(String(props.usn.year)) ? Math.floor((month - 1) / 3) + 1 : 4
})
const status = (period: UsnPeriod) => {
  if (Number(period.due) === 0) return 'none'
  return Number(period.paid) >= Number(period.due) ? 'paid' : 'due'
}
</script>

<template>
  <Card flush class="overflow-hidden" data-tax-quarters>
    <TaxCardHead :title="t('taxBoard.quarters')" />
    <div class="grid grid-cols-4 items-end gap-2 px-4 pt-2" aria-hidden="true">
      <div v-for="period in usn.periods" :key="period.quarter" class="grid gap-1.5">
        <span
          class="block rounded-md"
          :class="period.quarter === current ? 'bg-foreground' : 'bg-muted-foreground/40'"
          :style="{ height: `${Math.max(4, (Number(period.income) / highest) * 72)}px` }"
        />
        <span class="text-center text-xs text-muted-foreground tabular-nums">
          {{ ROMAN[period.quarter - 1] }} · <Money :amount="period.income" currency="rub" compact />
        </span>
      </div>
    </div>
    <div class="mx-4 mt-3 flex justify-between border-b border-border pb-2 text-xs text-muted-foreground">
      <span>{{ t('taxBoard.cumulative') }}</span>
      <span class="flex gap-6"><span>{{ t('taxBoard.incomeCol') }}</span><span>{{ t('taxBoard.advanceCol') }}</span></span>
    </div>
    <div class="divide-y divide-border px-4 pb-1">
      <div v-for="period in usn.periods" :key="period.quarter" class="flex items-start justify-between gap-3 py-3" :data-tax-period="period.quarter">
        <span class="grid min-w-0 gap-0.5">
          <span class="text-sm font-medium">{{ t(`taxBoard.period.${period.quarter}`) }}</span>
          <span class="text-xs text-muted-foreground tabular-nums">
            {{ usn.rate }} % = <Money :amount="period.tax" currency="rub" :decimals="0" /> − <Money :amount="period.reduction" currency="rub" :decimals="0" />
            · {{ t(period.quarter === 4 ? 'taxBoard.taxUntil' : 'taxBoard.advanceUntil', { date: formatDayMonth(period.due_date) }) }}
          </span>
        </span>
        <span class="flex shrink-0 gap-6 text-sm tabular-nums">
          <Money :amount="period.cumulative" currency="rub" :decimals="0" />
          <Money
            :amount="period.due"
            currency="rub"
            :decimals="0"
            class="min-w-16 text-right font-medium"
            :class="status(period) === 'paid' && 'text-success'"
            :data-tax-period-status="status(period)"
          />
        </span>
      </div>
    </div>
  </Card>
</template>
