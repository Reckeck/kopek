<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Scroller } from '@/shared/ui/scroller'
import { DetailPanel } from '@/shared/ui/detail-panel'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'

import type { BudgetPage } from '../../model/use-budget-page'
import BudgetCategoryDetail from './BudgetCategoryDetail.vue'

/** The picked category: the detail panel beside the column on a desktop, a bottom sheet on a phone; Esc or «×» closes it. */
const props = defineProps<{ page: BudgetPage; overview: BudgetOverview; phone: boolean }>()
const { t } = useI18n()
const row = computed(() => props.page.picked.value)
const open = computed({
  get: () => row.value !== null,
  set: (value: boolean) => {
    if (!value) props.page.selected.value = null
  },
})
</script>

<template>
  <Sheet v-if="props.phone" v-model:open="open">
    <SheetContent overlay="budget-category" side="bottom" hide-close class="max-h-[90dvh] w-full p-0" data-category-sheet>
      <SheetHeader class="sr-only">
        <SheetTitle>{{ t('budgetPage.cat.title') }}</SheetTitle>
        <SheetDescription>{{ t('budgetPage.cat.hint') }}</SheetDescription>
      </SheetHeader>
      <Scroller class="max-h-[90dvh]">
        <BudgetCategoryDetail v-if="row" :key="`${props.overview.month}:${row.category_id}`" :page="props.page" :overview="props.overview" :row="row" />
      </Scroller>
    </SheetContent>
  </Sheet>
  <DetailPanel v-else-if="row" :content-key="`${props.overview.month}:${row.category_id}`" :aria-label="t('budgetPage.cat.title')" data-category-panel @close="open = false">
    <BudgetCategoryDetail :page="props.page" :overview="props.overview" :row="row" />
  </DetailPanel>
</template>
