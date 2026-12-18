<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { SectionState } from '@/shared/ui/section-state'

import { reviewFigures } from '../../lib/review-figures'
import type { ReviewScreen } from '../../model/use-review'
import BudgetBlock from '../budget/BudgetBlock.vue'

/** R2: income, put aside (sum and % of income), mandatory, non-mandatory of the period (`screen.periodFlow`, `lib/review-figures.ts`). */
const props = defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
const query = props.screen.queries.figures
const figures = computed(() => reviewFigures(props.screen.periodFlow.value))
const currency = computed(() => props.screen.periodFlow.value?.meta.currency ?? '')
const cells = computed(() => {
  const value = figures.value
  if (!value) return []
  return [
    { key: 'income', amount: value.income, percent: null, tone: 'text-success' },
    { key: 'aside', amount: value.aside, percent: value.asidePercent, tone: '' },
    { key: 'mandatory', amount: value.mandatory, percent: null, tone: '' },
    { key: 'flexible', amount: value.flexible, percent: null, tone: '' },
  ]
})
</script>

<template>
  <BudgetBlock :title="t('budgetReview.figures.title')" data-review-figures data-tour="review-figures">
    <SectionState :error="query.error.value" :loading="!figures && query.isPending.value" skeleton="figure" compact @retry="query.refetch()">
      <dl class="grid min-w-0 grid-cols-2 gap-x-2 gap-y-3 @2xl:grid-cols-4">
        <div v-for="cell in cells" :key="cell.key" class="grid min-w-0 gap-0.5" :data-review-figure="cell.key">
          <dt class="truncate text-xs text-muted-foreground">{{ t(`budgetReview.top.figures.${cell.key}`) }}</dt>
          <dd class="figure flex min-w-0 flex-wrap items-baseline gap-x-1.5" :class="cell.tone">
            <Money :amount="cell.amount" :currency="currency" :decimals="0" />
            <span v-if="cell.percent !== null" class="text-muted-foreground" data-review-aside-percent>· {{ cell.percent }}%</span>
          </dd>
        </div>
      </dl>
    </SectionState>
  </BudgetBlock>
</template>
