<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { CATEGORY_FILTERS, parseCategoryFilter } from '../../lib/review-categories'
import type { ReviewScreen } from '../../model/use-review'

/**
 * The filter of the categories blocks of «Итоги»: all of them, the mandatory (group `fixed`) or the flexible ones
 * (group `daily`), worded as the «Месяц» tab words them. The choice is the page's (`screen.categoryFilter`), so both
 * blocks follow it; a click on the chosen chip keeps it.
 */
const props = defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
const LABEL = { all: 'budgetReview.filter.all', fixed: 'monthBudget.mandatory.title', daily: 'monthBudget.optional.title' }

function pick(value: unknown) {
  if (value) props.screen.categoryFilter.value = parseCategoryFilter(value)
}
</script>

<template>
  <ToggleGroup
    type="single"
    variant="segmented"
    size="sm"
    :spacing="1"
    class="justify-self-start"
    :aria-label="t('budgetReview.filter.label')"
    :model-value="props.screen.categoryFilter.value"
    data-review-category-filter
    @update:model-value="pick"
  >
    <ToggleGroupItem v-for="kind in CATEGORY_FILTERS" :key="kind" :value="kind" class="px-2.5 text-xs" :data-review-filter-chip="kind">
      {{ t(LABEL[kind]) }}
    </ToggleGroupItem>
  </ToggleGroup>
</template>
