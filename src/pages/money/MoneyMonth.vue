<script setup lang="ts">
import { computed, ref } from 'vue'

import { PageColumn } from '@/shared/ui/page-container'

import { useBudgetMonth } from './model/use-budget-month'
import { useMonthView } from './model/use-month-view'
import { useWhereView } from './model/use-where-view'
import BudgetHeader from './ui/BudgetHeader.vue'
import LimitEditors from './ui/month/LimitEditors.vue'
import MonthCategories from './ui/month/MonthCategories.vue'
import MonthEmpty from './ui/month/MonthEmpty.vue'
import MonthHero from './ui/month/MonthHero.vue'
import PlanGoals from './ui/plan/PlanGoals.vue'
import PlanRegular from './ui/plan/PlanRegular.vue'
import BudgetSettingsSheet from './ui/settings/BudgetSettingsSheet.vue'
import WhereLines from './ui/where/WhereLines.vue'

/**
 * Budget — one page (owner, 27.11, Q36; it replaced «Месяц / План»): one reading column for the chosen month — the hero
 * (what is left and the pace), the limits by category edited in place, the regular payments, the goals with what a
 * month brings them, and «Куда ушло». Envelopes, the emergency fund, the carry-over and the rest sit in «Настроить
 * бюджет» from the head. A closed month (`?month=`) shows its result and its limits read-only; the plan has no history,
 * so the regular payments and the goals are left out there. With no limits at all it is the empty screen
 * (boards 1047842, 400909).
 */
const shown = useBudgetMonth()
const view = useMonthView(shown)
const where = useWhereView(() => view.drawnMonth.value)
const empty = computed(() => view.budgets.empty.value)
const past = computed(() => view.isPast.value)
const editors = ref<InstanceType<typeof LimitEditors> | null>(null)
const settingsOpen = ref(false)
/** The limits are drawn: only then the blocks below them appear, so nothing is pushed down by the limits' own load. */
const limitsDrawn = ref(false)
</script>

<template>
  <PageColumn>
    <BudgetHeader :shown="shown" @settings="settingsOpen = true" />
    <!-- Until the limits are known nothing is drawn below the head: the page is either the empty screen or the full
         one, and swapping one for the other after load would move it (rule 17). -->
    <template v-if="view.budgets.loading.value" />
    <MonthEmpty v-else-if="empty" :view="view" @add="editors?.openNew()" />
    <template v-else>
      <MonthHero :view="view" />
      <MonthCategories v-model:drawn="limitsDrawn" :view="view" @edit="editors?.openEdit($event)" @add="editors?.openNew()" />
      <template v-if="limitsDrawn">
        <template v-if="!past">
          <PlanRegular />
          <PlanGoals />
        </template>
        <WhereLines :screen="where" :to="past ? undefined : { name: 'money-where' }" data-tour="budget-where" />
      </template>
    </template>
  </PageColumn>
  <LimitEditors ref="editors" :disabled="past" />
  <BudgetSettingsSheet v-model:open="settingsOpen" />
</template>
