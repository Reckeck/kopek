<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { ReviewScreen } from '../../model/use-review'
import BudgetBlock from '../budget/BudgetBlock.vue'

/**
 * R3 «Доходы и расходы по месяцам»: a row per month (`screen.monthsFlow`, `lib/review-figures.ts`), columns per
 * month on a wide container; a tap opens the month (`screen.pickMonth` on a desktop, `money?month=` on a phone).
 * Filled by T16.
 */
defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
</script>

<template>
  <BudgetBlock :title="t('budgetReview.months.title')" data-review-months />
</template>
