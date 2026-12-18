<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { ReviewScreen } from '../../model/use-review'
import BudgetBlock from '../budget/BudgetBlock.vue'

/** R4 «Куда уходит»: shares by category over the period (`screen.periodCategories`); a tap opens the category (`screen.pickCategory`). Filled by T17. */
defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
</script>

<template>
  <BudgetBlock :title="t('budgetReview.where.title')" data-review-where />
</template>
