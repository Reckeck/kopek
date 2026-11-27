<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'

import { useCategories } from '@/shared/api/queries'
import { useFocusRow } from '@/shared/lib/use-focus-row'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import { ownLimitOf, subcategoryTree } from '../../lib/subcategory-view'
import { useMonthSubcategories } from '../../model/use-month-subcategories'
import type { MonthView } from '../../model/use-month-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'
import BudgetPaceRow from './BudgetPaceRow.vue'

/**
 * «Лимиты по категориям» (boards 439638, 439319; one Budget page, Q36): each limit with what is spent, the pace bar and
 * what is left; a row opens the category's month. The running month edits in place: a pencil per row (`edit`) and
 * «Добавить ›» in the head (`add`). A closed month only reads: a limit has no history of its own.
 */
const props = defineProps<{ view: MonthView }>()
const emit = defineEmits<{ edit: [budget: Budget]; add: [] }>()
const { t } = useI18n()
const editable = computed(() => !props.view.isPast.value)

/** Subcategories (board 523846): a parent's row folds them out; a subcategory's own limit shows inside its parent. */
const categories = useCategories()
const categoryOf = (budget: Budget) =>
  typeof budget.target === 'object' && 'category' in budget.target ? budget.target.category : null
const parentOf = (key: string | null) => (key ? (categories.data.value?.find((entry) => entry.key === key)?.parent ?? null) : null)
const currency = computed(() => props.view.rows.value[0]?.budget.currency ?? null)
const subcategories = useMonthSubcategories(() => props.view.drawnMonth.value, currency)
const rows = computed(() => {
  const all = props.view.rows.value
  const shown = new Set(all.map((row) => categoryOf(row.budget)))
  return all.filter((row) => {
    const parent = parentOf(categoryOf(row.budget))
    return !(parent && shown.has(parent))
  })
})
/** A parent's subcategories land with the rows, not after them (rule 17: nothing shifts while loading). */
const hasParents = computed(() =>
  rows.value.some((row) => categories.data.value?.some((entry) => entry.parent === categoryOf(row.budget))),
)
const loading = computed(
  () => props.view.rowsLoading.value || categories.isPending.value || (hasParents.value && subcategories.report.isPending.value),
)
/**
 * True once the limits (with their subcategory rows) have been drawn for the first time. The blocks below wait for it:
 * the subcategories fold out in the card after its skeleton, and whatever sat beneath it would be pushed down (rule 17).
 */
const drawn = defineModel<boolean>('drawn', { default: false })
watchEffect(() => {
  if (!loading.value) drawn.value = true
})
/** A limit's «Открыть» elsewhere (`?focus=<id>`) lands on its row here. */
useFocusRow(() => !loading.value)
const treeOf = (budget: Budget) => {
  const key = categoryOf(budget)
  return key ? subcategoryTree(subcategories.data.value, key, (child) => ownLimitOf(props.view.rows.value, child)) : null
}
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="budget-categories">
    <BudgetCardHeader
      :title="t('budgetOne.limits.title')"
      :link="editable ? t('budgetScreen.add') : undefined"
      data-budget-add
      @action="emit('add')"
    />
    <SectionState
      :loading="loading"
      :error="props.view.rowsError.value"
      :empty="!loading && !props.view.rows.value.length"
      :empty-title="t('budgetScreen.noLimits')"
      :rows="4"
      @retry="props.view.refetch()"
    >
      <div class="divide-y divide-border">
        <BudgetPaceRow
          v-for="row in rows"
          :key="row.budget.id"
          :budget="row.budget"
          :status="row.status"
          :name="row.name"
          :pace="props.view.monthGone.value"
          :month="props.view.shown.query.value.month"
          :tree="treeOf(row.budget)"
          :tree-month="props.view.drawnMonth.value"
          :tree-currency="subcategories.data.value?.meta.currency"
          :editable="editable"
          @edit="emit('edit', row.budget)"
        />
      </div>
    </SectionState>
  </Card>
</template>
