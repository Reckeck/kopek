<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'

import { paceVsUsual, plannedOut, poolUsed, weeklySpend } from '../../lib/no-limits'
import type { MonthView } from '../../model/use-month-view'
import { PaceBar } from '@/widgets/budget-sheets'

/**
 * The month's summary without limits (Q117): what is spent this month; while money of the month's pool is still free,
 * how much and how much a day; the pool's bar; what the regular payments still take and the pace a week; then income,
 * spent and saved. The mark compares the month with the previous one to the same date and is left out without one.
 * A closed month shows what it spent and nothing ahead.
 */
const props = defineProps<{ view: MonthView }>()
const { t } = useI18n()

const figures = computed(() => props.view.figures.value)
const currency = computed(() => figures.value?.currency ?? props.view.daily.data.value?.currency)
const past = computed(() => props.view.isPast.value)
const monthNumber = computed(() => Number(props.view.drawnMonth.value.slice(5, 7)))
const left = computed(() => (props.view.left.value === null ? null : Number(props.view.left.value)))
/** «Свободно ещё N · ≈ M в день»: only while the pool has money left. */
const free = computed(() => {
  if (past.value || left.value === null || left.value <= 0) return null
  const today = props.view.calendar.data.value?.days.find((day) => day.date === props.view.today)
  const perDay = today?.per_day_left ?? props.view.daily.data.value?.per_day ?? null
  return { left: left.value, perDay }
})
const pool = computed(() => {
  const budget = props.view.calendar.data.value?.budget
  return budget ? Number(budget) : null
})
const ahead = computed(() => plannedOut(props.view.calendar.data.value?.upcoming ?? [], props.view.today))
const perWeek = computed(() => {
  const pace = props.view.pace.data.value
  return pace ? weeklySpend(Number(pace.spent.value), pace.day) : null
})
const usual = computed(() => (past.value ? null : paceVsUsual(props.view.pace.data.value?.spent)))
const TONE = { more: 'text-warning', usual: 'text-success', less: 'text-success' } as const
const stats = computed(() => [
  { key: 'income', label: t('budgetScreen.income'), amount: figures.value?.income },
  { key: 'spent', label: t('budgetScreen.spent'), amount: figures.value?.spent },
  { key: 'saved', label: t('budgetScreen.saved'), amount: figures.value?.saved },
])
</script>

<template>
  <div class="grid gap-3 rounded-xl bg-muted/50 p-5" data-tour="budget-figures" data-month-hero data-month-hero-plain>
    <div class="flex items-start justify-between gap-3">
      <div class="grid min-w-0 gap-0.5">
        <p class="truncate text-sm text-muted-foreground">{{ t(`budgetNoLimits.spentIn.${monthNumber}`) }}</p>
        <p class="figure truncate">
          <Money v-if="figures" :amount="figures.spent" :currency="currency" :decimals="0" />
          <template v-else>—</template>
        </p>
        <p v-if="past" class="text-sm text-muted-foreground">{{ t('budgetNoLimits.pastNote') }}</p>
        <p v-else-if="free" class="text-sm text-muted-foreground" data-month-hero-free>
          <i18n-t keypath="budgetNoLimits.free">
            <template #amount><Money :amount="free.left" :currency="currency" :decimals="0" /></template>
          </i18n-t>
          <template v-if="free.perDay !== null">
            ·
            <i18n-t keypath="budgetNoLimits.perDay">
              <template #amount><Money :amount="free.perDay" :currency="currency" :decimals="0" /></template>
            </i18n-t>
          </template>
        </p>
      </div>
      <span v-if="usual" class="shrink-0 pt-1 text-xs font-medium" :class="TONE[usual]" data-month-hero-usual>
        {{ t(`budgetNoLimits.usual.${usual}`) }}
      </span>
    </div>
    <template v-if="!past">
      <PaceBar :value="poolUsed(pool, left)" tone="primary" :pace="props.view.monthGone.value" />
      <p class="text-sm text-muted-foreground" data-month-hero-ahead>
        <i18n-t v-if="ahead" keypath="budgetNoLimits.ahead">
          <template #month>{{ t(`budgetScreen.moreIn.${monthNumber}`) }}</template>
          <template #amount><Money :amount="ahead" :currency="currency" :decimals="0" /></template>
        </i18n-t>
        <template v-else>{{ t('budgetNoLimits.aheadNone', { month: t(`budgetScreen.moreIn.${monthNumber}`) }) }}</template>
        <template v-if="perWeek !== null">
          ·
          <i18n-t keypath="budgetNoLimits.perWeek">
            <template #amount><Money :amount="Math.round(perWeek)" :currency="currency" :decimals="0" /></template>
          </i18n-t>
        </template>
      </p>
    </template>
    <dl class="grid grid-cols-3 gap-6">
      <div v-for="stat in stats" :key="stat.key" class="grid min-w-0">
        <dt class="text-xs text-muted-foreground">{{ stat.label }}</dt>
        <dd class="truncate text-base font-medium tabular-nums">
          <Money v-if="stat.amount !== undefined" :amount="stat.amount" :currency="currency" :decimals="0" />
          <template v-else>—</template>
        </dd>
      </div>
    </dl>
  </div>
</template>
