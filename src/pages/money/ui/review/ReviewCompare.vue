<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { ReviewScreen } from '../../model/use-review'
import BudgetBlock from '../budget/BudgetBlock.vue'

/** R6 «Сравнить месяцы»: two picked months side by side (`screen.compare`, `lib/month-compare.ts`). Filled by T18. */
defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
</script>

<template>
  <BudgetBlock :title="t('budgetReview.compare.title')" data-review-compare />
</template>
