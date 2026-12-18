<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { ReviewScreen } from '../../model/use-review'
import BudgetBlock from '../budget/BudgetBlock.vue'

/** R1 «Сделать»: the budget to-do of the anchor month (`screen.queries.actions`); hidden when empty. Filled by T15. */
defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
</script>

<template>
  <BudgetBlock :title="t('budgetReview.todo.title')" data-review-todo />
</template>
