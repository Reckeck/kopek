<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { ReviewScreen } from '../../model/use-review'
import BudgetBlock from '../budget/BudgetBlock.vue'

/** R8 «Капитал и налоги»: capital at the start and at the end of the period, taxes paid and due (`screen.queries.capital`, `taxesPaid`, `taxBoard`). Filled by T19. */
defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
</script>

<template>
  <BudgetBlock :title="t('budgetReview.capital.title')" data-review-capital />
</template>
