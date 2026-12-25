<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { DetailPanel } from '@/shared/ui/detail-panel'
import { Scroller } from '@/shared/ui/scroller'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'

import { MOVED_KEY } from '../../lib/flow-view'
import { useBasisDiff } from '../../model/use-basis-diff'
import type { BudgetPage } from '../../model/use-budget-page'
import FlowDetail from './FlowDetail.vue'
import MovedDetail from './MovedDetail.vue'

/**
 * The picked flow row — or the operations the reading moves, opened from the note under the reading bar: the detail
 * panel beside the column on a desktop, a bottom sheet on a phone; Esc or «×» closes it.
 */
const props = defineProps<{ page: BudgetPage; flow: MonthFlow; phone: boolean }>()
const { t } = useI18n()
const picked = computed(() => props.page.picked.value)
const diff = useBasisDiff()
const moved = computed(() => (props.page.selected.value === MOVED_KEY ? (diff.value?.moved ?? []) : []))
const open = computed({
  get: () => picked.value !== null || moved.value.length > 0,
  set: (value: boolean) => {
    if (!value) props.page.pick(null)
  },
})
</script>

<template>
  <Sheet v-if="props.phone" v-model:open="open">
    <SheetContent overlay="month-flow-row" side="bottom" hide-close class="max-h-[90dvh] w-full p-0" data-flow-sheet>
      <SheetHeader class="sr-only">
        <SheetTitle>{{ t('monthFlow.detail.title') }}</SheetTitle>
        <SheetDescription>{{ t('monthFlow.detail.hint') }}</SheetDescription>
      </SheetHeader>
      <Scroller class="max-h-[90dvh]">
        <MovedDetail v-if="moved.length" :month="props.flow.month" :moved="moved" />
        <FlowDetail v-else-if="picked" :key="`${props.flow.month}:${picked.key}`" :page="props.page" :flow="props.flow" :picked="picked" />
      </Scroller>
    </SheetContent>
  </Sheet>
  <DetailPanel v-else-if="moved.length" :content-key="`${props.flow.month}:${MOVED_KEY}`" :aria-label="t('reportBasis.moved.title')" data-flow-panel @close="open = false">
    <MovedDetail :month="props.flow.month" :moved="moved" fill />
  </DetailPanel>
  <DetailPanel v-else-if="picked" :content-key="`${props.flow.month}:${picked.key}`" :aria-label="t('monthFlow.detail.title')" data-flow-panel @close="open = false">
    <FlowDetail :page="props.page" :flow="props.flow" :picked="picked" fill />
  </DetailPanel>
</template>
