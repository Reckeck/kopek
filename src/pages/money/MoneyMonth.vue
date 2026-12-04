<script setup lang="ts">
import { computed, ref } from 'vue'

import { AutomationEditorHost } from '@/widgets/automation-list'
import { useAreas } from '@/shared/lib/areas'
import { useIsPhone } from '@/shared/lib/phone'
import { PageColumn } from '@/shared/ui/page-container'

import { REGULAR_KIT } from './model/regular-kit'
import { useBudgetMonth } from './model/use-budget-month'
import { useBudgetSheets } from './model/use-budget-sheets'
import { useMonthView } from './model/use-month-view'
import { useWhereView } from './model/use-where-view'
import BudgetHeader from './ui/BudgetHeader.vue'
import TaxesEntry from './ui/TaxesEntry.vue'
import MonthCategories from './ui/month/MonthCategories.vue'
import MonthEmpty from './ui/month/MonthEmpty.vue'
import MonthHero from './ui/month/MonthHero.vue'
import MonthHeroPlain from './ui/month/MonthHeroPlain.vue'
import MonthSpending from './ui/month/MonthSpending.vue'
import PlanGoals from './ui/plan/PlanGoals.vue'
import PlanRegular from './ui/plan/PlanRegular.vue'
import { GoalsSheet, LimitsSheet, PlanSheet } from '@/widgets/budget-sheets'
import WhereLines from './ui/where/WhereLines.vue'

/**
 * Budget — one page (owner, 27.11, Q36; it replaced «Месяц / План»): one reading column for the chosen month — the hero
 * (what is left and the pace), the limits by category edited in place, the regular payments, the goals with what a
 * month brings them, and «Куда ушло». Envelopes, the emergency fund, the carry-over and the rest sit in «Настроить
 * бюджет» from the head. A closed month (`?month=`) shows its result and its limits read-only; the plan has no history,
 * so the regular payments and the goals are left out there. Without limits (Q117) the page is the same, the limits
 * replaced by the spending by category with a limit per row and the invitation to set them; only a month with no
 * spending at all is the empty screen (boards 1047842, 400909).
 */
/** The simple level makes a regular payment here, in the editor host; the advanced level goes to «Автоматизации». */
const areas = useAreas()
const simple = computed(() => !areas.on.value.advanced)
const phone = useIsPhone()
const shown = useBudgetMonth()
const view = useMonthView(shown)
const where = useWhereView(() => view.drawnMonth.value)
/** No limits at all: the spending by category stands in for them. */
const noLimits = computed(() => view.budgets.empty.value)
/**
 * Without limits the page waits for the month's categories and the summary's figures too: the full page or the empty
 * screen, and the summary's lines and mark, never appear one after another (rule 17).
 */
const plainPending = computed(
  () =>
    where.tree.report.isPending.value ||
    view.calendar.isPending.value ||
    view.pace.isPending.value ||
    view.daily.isPending.value,
)
const loading = computed(() => view.budgets.loading.value || (noLimits.value && plainPending.value))
/** Nothing spent and no limits (a new vault): the empty screen with the first step (rule 12). */
const empty = computed(() => noLimits.value && !where.categories.value.length)
const past = computed(() => view.isPast.value)
const sheets = useBudgetSheets()
const limitTarget = (budget: Budget) =>
  typeof budget.target === 'object' && 'category' in budget.target ? budget.target.category : budget.id
/** The limits are drawn: only then the blocks below them appear, so nothing is pushed down by the limits' own load. */
const limitsDrawn = ref(false)
</script>

<template>
  <PageColumn>
    <BudgetHeader :shown="shown" @settings="sheets.show('limits')" />
    <!-- Until the limits are known nothing is drawn below the head: the page is either the empty screen or the full
         one, and swapping one for the other after load would move it (rule 17). -->
    <template v-if="loading" />
    <MonthEmpty v-else-if="empty" :view="view" @add="sheets.show('limits')" />
    <template v-else>
      <MonthHeroPlain v-if="noLimits" :view="view" />
      <MonthHero v-else :view="view" />
      <MonthSpending v-if="noLimits" v-model:drawn="limitsDrawn" :view="view" :screen="where" @add="sheets.show('limits', $event)" />
      <MonthCategories v-else v-model:drawn="limitsDrawn" :view="view" @edit="sheets.show('limits', limitTarget($event))" @add="sheets.show('limits')" />
      <template v-if="limitsDrawn">
        <template v-if="!past">
          <PlanRegular />
          <PlanGoals />
        </template>
        <WhereLines :screen="where" :to="past ? undefined : { name: 'money-where' }" data-tour="budget-where" />
        <TaxesEntry />
      </template>
    </template>
    <AutomationEditorHost v-if="simple && phone" :kit="REGULAR_KIT" :account="null" phone />
    <template v-if="simple && !phone" #panel>
      <AutomationEditorHost :kit="REGULAR_KIT" :account="null" :phone="false" />
    </template>
  </PageColumn>
  <LimitsSheet :open="sheets.isOpen('limits')" :month="shown.month.value" :focus-category-id="sheets.focus.value" @update:open="sheets.setOpen('limits', $event)" />
  <PlanSheet :open="sheets.isOpen('plan')" :month="shown.month.value" @update:open="sheets.setOpen('plan', $event)" />
  <GoalsSheet :open="sheets.isOpen('goals')" :month="shown.month.value" @update:open="sheets.setOpen('goals', $event)" />
</template>
