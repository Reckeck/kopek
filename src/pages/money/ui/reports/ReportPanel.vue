<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { DetailPanel, DetailPanelScroll } from '@/shared/ui/detail-panel'
import { Scroller } from '@/shared/ui/scroller'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/shared/ui/sheet'

import { pickKey, type ReportPickHost } from '../../lib/report-panel'
import ReportDetail from './ReportDetail.vue'

/**
 * The report's selection — a month of «Поток», a category of «Категории» — with its operations: the detail panel
 * beside the column on a desktop, a bottom sheet on a phone; Esc or «×» closes it.
 */
const props = defineProps<{ screen: ReportPickHost; phone: boolean }>()
const { t } = useI18n()
const pick = computed(() => props.screen.selection.value)
const open = computed({
  get: () => pick.value !== null,
  set: (value: boolean) => {
    if (!value) props.screen.unpick()
  },
})
</script>

<template>
  <Sheet v-if="props.phone" v-model:open="open">
    <SheetContent overlay="report-pick" side="bottom" class="max-h-[90dvh] w-full p-0" data-report-sheet>
      <SheetHeader class="sr-only">
        <SheetTitle>{{ t('budgetReports.panel.title') }}</SheetTitle>
        <SheetDescription>{{ t('budgetReports.panel.hint') }}</SheetDescription>
      </SheetHeader>
      <Scroller class="max-h-[90dvh]">
        <ReportDetail v-if="pick" :key="pickKey(pick)" :screen="props.screen" :pick="pick" />
      </Scroller>
    </SheetContent>
  </Sheet>
  <DetailPanel v-else-if="pick" :content-key="pickKey(pick)" :aria-label="t('budgetReports.panel.title')" data-report-panel @close="open = false">
    <DetailPanelScroll><ReportDetail :screen="props.screen" :pick="pick" /></DetailPanelScroll>
  </DetailPanel>
</template>
