<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'

import type { MonthView } from '../../model/use-month-view'
import PaceBar from './PaceBar.vue'

/** The phone's month summary (board 439319): left to the month's end, the pace, then income, spent and saved; it opens the month's pace. */
const props = defineProps<{ view: MonthView }>()
const { t } = useI18n()

const daily = computed(() => props.view.daily.data.value)
const pace = computed(() => props.view.pace.data.value)
const currency = computed(() => pace.value?.currency ?? daily.value?.currency)
/** The limits' spending against the limits, in their own currency: the fill of the bar (empty without one sum). */
const spentShare = computed(() => {
  const limits = props.view.limits.value
  return limits?.limit ? (limits.spent / limits.limit) * 100 : 0
})
const stats = computed(() => [
  { key: 'income', label: t('budgetScreen.income'), amount: pace.value?.income.value },
  { key: 'spent', label: t('budgetScreen.spent'), amount: pace.value?.spent.value },
  { key: 'saved', label: t('budgetScreen.saved'), amount: pace.value?.saved.value },
])
</script>

<template>
  <!-- The whole summary opens «Темп месяца» (board 475196, «Бюджет › сводка месяца»). -->
  <RouterLink
    :to="{ name: 'money-pace' }"
    class="grid gap-3 rounded-xl bg-success-soft p-5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    data-tour="budget-figures"
    data-month-hero
  >
    <div class="flex items-start justify-between gap-3">
      <div class="grid min-w-0 gap-0.5">
        <p class="truncate text-sm text-muted-foreground">{{ t('budgetScreen.leftUntil', { date: formatDayMonth(props.view.monthEnd.value) }) }}</p>
        <p class="figure truncate">
          <Money v-if="props.view.left.value !== null" :amount="props.view.left.value" :currency="currency" :decimals="0" />
          <template v-else>—</template>
        </p>
        <p v-if="daily" class="text-sm text-muted-foreground">
          <Money :amount="daily.per_day" :currency="daily.currency" :decimals="0" /> {{ t('budgetScreen.perDayToZero') }}
        </p>
      </div>
      <span class="shrink-0 pt-1 text-xs font-medium" :class="props.view.onPace.value ? 'text-success' : 'text-warning'">
        {{ t(props.view.onPace.value ? 'budgetScreen.onPace' : 'budgetScreen.offPace') }}
      </span>
    </div>
    <PaceBar :value="spentShare" :tone="spentShare > 100 ? 'destructive' : 'primary'" :pace="props.view.monthGone.value" />
    <dl class="flex gap-6">
      <div v-for="stat in stats" :key="stat.key" class="grid min-w-0">
        <dt class="text-xs text-muted-foreground">{{ stat.label }}</dt>
        <dd class="truncate text-base font-medium tabular-nums">
          <Money v-if="stat.amount !== undefined" :amount="stat.amount" :currency="currency" :decimals="0" />
          <template v-else>—</template>
        </dd>
      </div>
    </dl>
  </RouterLink>
</template>
