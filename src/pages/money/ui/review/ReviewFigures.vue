<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { ReviewScreen } from '../../model/use-review'
import BudgetBlock from '../budget/BudgetBlock.vue'

/** R2: income, put aside (sum and % of income), mandatory, non-mandatory of the period (`screen.periodFlow`, `lib/review-figures.ts`). Filled by T15. */
defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
</script>

<template>
  <BudgetBlock :title="t('budgetReview.figures.title')" data-review-figures />
</template>
