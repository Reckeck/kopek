<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { cn } from '@/shared/lib/utils'

import type { MonthView } from '../../model/use-month-view'
import PaceBar from './PaceBar.vue'

/**
 * The phone's month summary (board 439319): left to the month's end, the pace, then income, spent and saved; it opens
 * the month's pace. A closed month shows its result instead («Итог октября»: what the limits have left or went over
 * by) and opens nothing.
 */
const props = defineProps<{ view: MonthView }>()
const { t } = useI18n()

const daily = computed(() => props.view.daily.data.value)
const figures = computed(() => props.view.figures.value)
const currency = computed(() => figures.value?.currency ?? daily.value?.currency)
const past = computed(() => props.view.isPast.value)
const result = computed(() => props.view.result.value)
/** The limits' spending against the limits, in their own currency: the fill of the bar (empty without one sum). */
const spentShare = computed(() => {
  const limits = props.view.limits.value
  return limits?.limit ? (limits.spent / limits.limit) * 100 : 0
})
const stats = computed(() => [
  { key: 'income', label: t('budgetScreen.income'), amount: figures.value?.income },
  { key: 'spent', label: t('budgetScreen.spent'), amount: figures.value?.spent },
  { key: 'saved', label: t('budgetScreen.saved'), amount: figures.value?.saved },
])
const label = computed(() =>
  past.value
    ? t(`budgetScreen.resultOf.${Number(props.view.drawnMonth.value.slice(5, 7))}`)
    : t('budgetScreen.leftUntil', { date: formatDayMonth(props.view.monthEnd.value) }),
)
/** The mark at the right: the pace of the running month, within or over the limits for a closed one. */
const mark = computed(() => {
  if (past.value) return result.value?.over ? { text: t('budgetScreen.overBadge'), good: false } : { text: t('budgetScreen.withinLimits'), good: true }
  return { text: t(props.view.onPace.value ? 'budgetScreen.onPace' : 'budgetScreen.offPace'), good: props.view.onPace.value }
})
const lead = computed(() => (past.value ? {} : { to: { name: 'money-pace' } }))
</script>

<template>
  <!-- The running month's summary opens «Темп месяца» (board 475196, «Бюджет › сводка месяца»). -->
  <component
    :is="past ? 'div' : RouterLink"
    v-bind="lead"
    :class="
      cn(
        'grid gap-3 rounded-xl p-5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        result?.over ? 'bg-destructive-soft' : 'bg-success-soft',
      )
    "
    data-tour="budget-figures"
    data-month-hero
  >
    <div class="flex items-start justify-between gap-3">
      <div class="grid min-w-0 gap-0.5">
        <p class="truncate text-sm text-muted-foreground">{{ label }}</p>
        <p class="figure truncate">
          <Money v-if="past && result" :amount="result.amount" :currency="result.currency" :decimals="0" />
          <Money v-else-if="!past && props.view.left.value !== null" :amount="props.view.left.value" :currency="currency" :decimals="0" />
          <template v-else>—</template>
        </p>
        <p v-if="past" class="text-sm text-muted-foreground">
          <template v-if="result">{{ t(result.over ? 'budgetScreen.overLimits' : 'budgetScreen.leftOfLimits') }}</template>
          <template v-else>&nbsp;</template>
        </p>
        <p v-else-if="daily" class="text-sm text-muted-foreground">
          <Money :amount="daily.per_day" :currency="daily.currency" :decimals="0" /> {{ t('budgetScreen.perDayToZero') }}
        </p>
      </div>
      <span class="shrink-0 pt-1 text-xs font-medium" :class="mark.good ? 'text-success' : past ? 'text-destructive' : 'text-warning'">
        {{ mark.text }}
      </span>
    </div>
    <PaceBar :value="spentShare" :tone="spentShare > 100 ? 'destructive' : 'primary'" :pace="props.view.monthGone.value" />
    <dl class="grid grid-cols-3 gap-6">
      <div v-for="stat in stats" :key="stat.key" class="grid min-w-0">
        <dt class="text-xs text-muted-foreground">{{ stat.label }}</dt>
        <dd class="truncate text-base font-medium tabular-nums">
          <Money v-if="stat.amount !== undefined" :amount="stat.amount" :currency="currency" :decimals="0" />
          <template v-else>—</template>
        </dd>
      </div>
    </dl>
  </component>
</template>
