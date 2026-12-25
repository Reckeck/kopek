<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { DetailPanel } from '@/shared/ui/detail-panel'
import { Scroller } from '@/shared/ui/scroller'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'

import type { BudgetPage } from '../../model/use-budget-page'
import { type CurrencyBlock, currencyOfKey } from '../../model/use-currency-block'
import CurrencyDetail from './CurrencyDetail.vue'

/**
 * The picked currency of «По валютам»: its accounts and its operations — the detail panel beside the column on a
 * desktop, a bottom sheet on a phone; Esc or «×» closes it.
 */
const props = defineProps<{ page: BudgetPage; block: CurrencyBlock; budgetCurrency: string; phone: boolean }>()
const { t } = useI18n()
const row = computed(() => props.block.rowOf(currencyOfKey(props.page.selected.value)))
const open = computed({
  get: () => row.value !== null,
  set: (value: boolean) => {
    if (!value) props.page.pick(null)
  },
})
const title = computed(() => t('monthBudget.currencies.detail.title', { currency: row.value?.currency.toUpperCase() ?? '' }))
</script>

<template>
  <Sheet v-if="props.phone" v-model:open="open">
    <SheetContent overlay="month-currency" side="bottom" hide-close class="max-h-[90dvh] w-full p-0" data-currency-sheet>
      <SheetHeader class="sr-only">
        <SheetTitle>{{ title }}</SheetTitle>
        <SheetDescription>{{ t('monthBudget.currencies.detail.hint') }}</SheetDescription>
      </SheetHeader>
      <Scroller class="max-h-[90dvh]">
        <CurrencyDetail v-if="row" :key="row.currency" :row="row" :budget-currency="props.budgetCurrency" />
      </Scroller>
    </SheetContent>
  </Sheet>
  <DetailPanel v-else-if="row" :content-key="`currency:${row.currency}`" :aria-label="title" data-currency-panel @close="open = false">
    <CurrencyDetail :row="row" :budget-currency="props.budgetCurrency" fill />
  </DetailPanel>
</template>
