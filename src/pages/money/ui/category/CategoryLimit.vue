<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

import type { CategoryView } from '../../model/use-category-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'

/**
 * «Лимит» of the desktop category (board 476072): the monthly limit, what is spent (red over it), the six months' mean
 * and whether the month's rest carries over; «Изменить ›» opens the limit's editor.
 */
const props = defineProps<{ view: CategoryView }>()
const emit = defineEmits<{ edit: [] }>()
const { t } = useI18n()
const ROW = 'flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0'
</script>

<template>
  <Card flush class="overflow-hidden" data-category-limit>
    <BudgetCardHeader :title="t('budgetCategory.limit')" :link="t('budgetCategory.edit')" data-category-limit-edit @action="emit('edit')" />
    <div class="grid px-4 pb-3">
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('budgetCategory.perMonth') }}</span>
        <Money v-if="props.view.limit.value !== null" class="font-medium" :amount="props.view.limit.value" :currency="props.view.spentCurrency.value" :decimals="0" />
        <span v-else class="font-medium">—</span>
      </div>
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('budgetCategory.spent') }}</span>
        <Money
          class="font-medium"
          :class="props.view.over.value > 0 && 'text-destructive'"
          :amount="props.view.spent.value"
          :currency="props.view.spentCurrency.value"
          :decimals="0"
        />
      </div>
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('budgetCategory.averageMonths', { count: props.view.months.value.length }) }}</span>
        <Money class="font-medium" :amount="props.view.summary.value.average" :currency="props.view.reportCurrency.value" :decimals="0" />
      </div>
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('budgetCategory.carry') }}</span>
        <span class="font-medium">{{ props.view.carry.value === null ? '—' : t(props.view.carry.value ? 'budgetCategory.yes' : 'budgetCategory.no') }}</span>
      </div>
    </div>
  </Card>
</template>
