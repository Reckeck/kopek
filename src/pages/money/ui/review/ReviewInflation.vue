<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import type { ReviewScreen } from '../../model/use-review'
import BudgetBlock from '../budget/BudgetBlock.vue'

/** R9 «Ваша инфляция»: personal against official inflation under the offer rule (`screen.inflationOffered`, `queries.personal`, `screen.inflationReport`). Filled by T20. */
defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
</script>

<template>
  <BudgetBlock :title="t('budgetReview.inflation.title')" data-review-inflation />
</template>
