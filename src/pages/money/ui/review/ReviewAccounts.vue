<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { ReviewScreen } from '../../model/use-review'
import BudgetBlock from '../budget/BudgetBlock.vue'

/** R7 «По счетам и валютам»: spending per account over the period (`screen.queries.accounts`). Filled by T19. */
defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
</script>

<template>
  <BudgetBlock :title="t('budgetReview.accounts.title')" data-review-accounts />
</template>
