<script setup lang="ts">
// money: plain — the card's title names the limit as text
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatMoney } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import type { CategoryView } from '../../model/use-category-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'
import SubcategoryLines from '../SubcategoryLines.vue'

/**
 * The subcategories of a parent's month (board 524515, the panel «Внутри лимита 29 000 ₽», moved onto the category's
 * month by the one-column rule): each subcategory with its sum and share or its own limit, then «Без подкатегории».
 * A subcategory opens its own month; «Без подкатегории» the operations recorded right in the parent.
 */
const props = defineProps<{ view: CategoryView }>()
const { t } = useI18n()

const title = computed(() => {
  const limit = props.view.limit.value
  return limit === null
    ? t('subcatBudget.title')
    : t('subcatBudget.inside', { amount: formatMoney(String(limit), { decimals: 0, currency: props.view.spentCurrency.value }) })
})
const report = computed(() => props.view.subcategories.report)
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="category-subcategories" data-category-subcategories>
    <BudgetCardHeader :title="title" />
    <SectionState
      :loading="report.isPending.value"
      :error="report.error.value"
      :empty="!props.view.tree.value"
      :empty-title="t('subcatBudget.empty')"
      :rows="3"
      compact
      @retry="report.refetch()"
    >
      <div v-if="props.view.tree.value" class="px-4 pb-3">
        <SubcategoryLines
          :tree="props.view.tree.value"
          :currency="props.view.subcategories.data.value?.meta.currency"
          :month="props.view.month"
          mode="budget"
        />
      </div>
    </SectionState>
  </Card>
</template>
