<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { previousLabel } from '../../lib/review-period'
import type { ReviewScreen } from '../../model/use-review'
import BudgetBlock from '../budget/BudgetBlock.vue'

/**
 * R5 «Что изменилось к …»: the biggest category changes against the previous period (`screen.periodCategories`,
 * `screen.previousCategories`, `lib/review-changes.ts`); hidden without a previous period. Filled by T17.
 */
const props = defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
const to = computed(() => previousLabel(props.screen.month.value, props.screen.period.value, t))
</script>

<template>
  <BudgetBlock :title="t('budgetReview.changes.title', { to })" data-review-changes />
</template>
