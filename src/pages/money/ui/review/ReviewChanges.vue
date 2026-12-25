<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { SectionState } from '@/shared/ui/section-state'

import { reviewChanges } from '../../lib/review-changes'
import { previousLabel } from '../../lib/review-period'
import { useExpandedKeys } from '../../model/use-expanded-keys'
import type { ReviewScreen } from '../../model/use-review'
import BudgetBlock from '../budget/BudgetBlock.vue'
import ReviewCategoryFilter from './ReviewCategoryFilter.vue'
import ReviewChangeRow from './ReviewChangeRow.vue'
import ReviewRowToggle from './ReviewRowToggle.vue'

/**
 * R5 «Что изменилось к …»: the categories whose spending moved most against the previous period, «было → стало» and
 * the change (`lib/review-changes.ts`, at most `CHANGES_LIMIT`), under the same filter as «Куда уходит». A parent's
 * chevron opens its subcategories as indented rows; a row opens its category in the page's panel. Hidden when the
 * previous period spent nothing.
 */
const props = defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
const categories = useCategories()
const to = computed(() => previousLabel(props.screen.month.value, props.screen.period.value, t))
const queries = computed(() => [props.screen.queries.categories, props.screen.queries.previousCategories])
const loading = computed(() => queries.value.some((query) => query.isPending.value))
const error = computed(() => queries.value.find((query) => query.error.value)?.error.value ?? null)
const changes = computed(() =>
  reviewChanges(props.screen.periodCategories.value, props.screen.previousCategories.value, props.screen.categoryFilter.value),
)
/** A toggle column at the row's end exists only when some row opens: amounts then stay in one column. */
const nested = computed(() => changes.value?.some((change) => change.children.length > 0) ?? false)
/** The block stays (with its filter) while the previous period spent anything, whatever the filter leaves in the list. */
const compared = computed(() => reviewChanges(props.screen.periodCategories.value, props.screen.previousCategories.value) !== null)
const { isOpen, toggle } = useExpandedKeys()
const labelOf = (key: string) => categoryKeyLabel(key, categories.data.value, t)
const currency = computed(() => props.screen.periodCategories.value?.meta.currency ?? '')
const pickedKey = computed(() => {
  const pick = props.screen.panel.selection.value
  return pick?.kind === 'category' ? pick.key : null
})
const retry = () => {
  for (const query of queries.value) void query.refetch()
}
</script>

<template>
  <BudgetBlock v-if="loading || error || compared" :title="t('budgetReview.changes.title', { to })" data-review-changes data-tour="review-changes">
    <SectionState
      :loading="loading"
      :error="error"
      skeleton="list"
      :rows="4"
      compact
      @retry="retry"
    >
      <div class="grid min-w-0 gap-3">
        <ReviewCategoryFilter :screen="props.screen" />
        <p v-if="!changes?.length" class="text-sm text-muted-foreground" data-changes-none>{{ t('budgetReview.mid.changes.none') }}</p>
        <ul v-else class="grid min-w-0 divide-y divide-border" data-changes-list>
          <li v-for="change in changes ?? []" :key="change.key" :data-change-row="change.key">
            <div class="flex min-w-0 items-center gap-1">
              <ReviewChangeRow
                :change="change"
                :label="labelOf(change.key)"
                :currency="currency"
                :picked="change.key === pickedKey"
                @pick="props.screen.pickCategory(change.key)"
              />
              <ReviewRowToggle v-if="change.children.length" :expanded="isOpen(change.key)" @toggle="toggle(change.key)" />
              <span v-else-if="nested" class="w-8 shrink-0 pointer-coarse:w-10" aria-hidden="true" />
            </div>
            <ul
              v-if="isOpen(change.key)" class="ml-1 grid min-w-0 border-l border-border pl-4"
              :class="nested && 'mr-9 pointer-coarse:mr-11'"
              data-change-children
            >
              <li v-for="child in change.children" :key="child.key" class="flex min-w-0" :data-change-child="child.key">
                <ReviewChangeRow
                  :change="child"
                  :label="labelOf(child.key)"
                  :currency="currency"
                  :picked="child.key === pickedKey"
                  @pick="props.screen.pickCategory(child.key)"
                />
              </li>
            </ul>
          </li>
        </ul>
      </div>
    </SectionState>
  </BudgetBlock>
</template>
