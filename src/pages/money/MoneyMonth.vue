<script setup lang="ts">
import { computed, ref } from 'vue'

import { useIsPhone } from '@/shared/lib/phone'

import { useBudgetMonth } from './model/use-budget-month'
import { useMonthView } from './model/use-month-view'
import BudgetSwitch from './ui/BudgetSwitch.vue'
import LimitsDialog from './ui/LimitsDialog.vue'
import MonthCategories from './ui/month/MonthCategories.vue'
import MonthEmpty from './ui/month/MonthEmpty.vue'
import MonthFigures from './ui/month/MonthFigures.vue'
import MonthHero from './ui/month/MonthHero.vue'
import MonthUpcoming from './ui/month/MonthUpcoming.vue'

/**
 * The Budget month (desktop 439638, phone 439319): what is left to the month's end and the pace, then the categories
 * against their limits; the desktop adds the four figures and what the plan still brings this month.
 * With no limits at all it is the empty screen of boards 1047842 / 400909. A closed month (`?month=`) shows its result
 * instead of the pace and has nothing ahead, so its categories take the whole width.
 */
const isPhone = useIsPhone()
const view = useMonthView(useBudgetMonth())
const empty = computed(() => view.budgets.empty.value)
const limitsOpen = ref(false)
</script>

<template>
  <MonthEmpty v-if="empty" :view="view" />
  <div v-else class="grid grid-cols-1 gap-4 md:gap-6">
    <BudgetSwitch data-tour="section-tabs" />
    <template v-if="isPhone">
      <MonthHero :view="view" />
      <MonthCategories :view="view" @limits="limitsOpen = true" />
      <LimitsDialog v-model:open="limitsOpen" />
    </template>
    <template v-else>
      <MonthFigures :view="view" />
      <div class="grid grid-cols-2 items-start gap-6">
        <MonthCategories :class="view.isPast.value && 'col-span-2'" :view="view" />
        <MonthUpcoming v-if="!view.isPast.value" :view="view" />
      </div>
    </template>
  </div>
</template>
