<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { REVIEW_PERIODS, type ReviewPeriod } from '../../lib/review-period'
import type { ReviewScreen } from '../../model/use-review'
import BudgetHeader from '../BudgetHeader.vue'

/**
 * The head of «Итоги» (budget v2, S4): the month and the reading in the same quiet bar as on «Месяц» (`plain`), and the
 * period chips — the month, the quarter or the year that holds it. A chip is part of the address (`?period=`).
 */
const props = defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()

function pick(value: unknown) {
  const kind = REVIEW_PERIODS.find((period) => period === value)
  if (kind) props.screen.setPeriod(kind as ReviewPeriod)
}
</script>

<template>
  <header class="grid min-w-0 gap-3" data-review-head>
    <BudgetHeader :shown="props.screen.budget" plain />
    <ToggleGroup
      type="single"
      variant="chip"
      :spacing="2"
      class="flex-wrap justify-start"
      :aria-label="t('budgetReview.period.label')"
      :model-value="props.screen.period.value"
      data-tour="review-period"
      data-review-period
      @update:model-value="pick"
    >
      <ToggleGroupItem
        v-for="kind in REVIEW_PERIODS"
        :key="kind"
        :value="kind"
        class="px-4 text-sm"
        :data-review-period-chip="kind"
      >
        {{ t(`budgetReview.period.${kind}`) }}
      </ToggleGroupItem>
    </ToggleGroup>
  </header>
</template>
