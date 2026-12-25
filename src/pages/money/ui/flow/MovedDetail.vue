<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { OperationsFeed } from '@/widgets/operations-feed'
import { useReportBasisStore } from '@/shared/store'

import { useBasisMarks } from '../../model/use-basis-diff'
import { useFlowOperations } from '../../model/use-flow-operations'

/**
 * The operations the month's reading moves (budget rework W3d): what the link under the reading bar opens — exactly
 * the operations «По периоду» and «По дате денег» count differently in the shown month, each marked with the month
 * it came from or is for.
 */
const props = defineProps<{ month: string; moved: MovedOperation[]; fill?: boolean }>()
const { t } = useI18n()
const reading = useReportBasisStore()
const marks = useBasisMarks()
const ids = computed(() => props.moved.map((entry) => entry.tx_id))
const operations = useFlowOperations(() => props.month, ids)
</script>

<template>
  <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-4 py-4" data-moved-detail :data-moved-count="props.moved.length">
    <header class="grid min-w-0 gap-1 px-4 pr-14">
      <p class="text-xs text-muted-foreground">{{ t(`reportBasis.${reading.basis}`) }}</p>
      <h2 class="text-lg font-medium" data-moved-title>{{ t('reportBasis.moved.title') }}</h2>
      <p class="text-sm text-muted-foreground">{{ t(`reportBasis.moved.hint.${reading.basis}`) }}</p>
    </header>
    <OperationsFeed
      :title="t('monthFlow.detail.operations')"
      :items="operations.items.value"
      :pending="operations.pending.value"
      :rows="10"
      :marks="marks"
      bare
      :fill="props.fill"
      pad="panel"
      day-last
      counted
      :journal="false"
      data-moved-feed
    />
  </div>
</template>
