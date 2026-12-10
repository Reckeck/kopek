<script setup lang="ts">
import { computed, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { Repeat2 } from 'lucide-vue-next'

import { StoreNodeSelect } from '@/entities/store'
import { useConversionReport } from '@/shared/api/conversion-queries'
import { useStoreTree } from '@/shared/api/queries'
import { type MonthRange, rangeDays } from '@/shared/lib/period'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { PeriodPicker } from '@/shared/ui/period-picker'
import { SectionState } from '@/shared/ui/section-state'

import { accountLines, conversionNotes, orderedCurrencies } from '../lib/conversion-figures'
import { useConversionRows } from '../model/use-conversion-rows'
import ConversionAccounts from './ConversionAccounts.vue'
import ConversionCurrencies from './ConversionCurrencies.vue'
import ConversionHeadline from './ConversionHeadline.vue'
import ConversionNotes from './ConversionNotes.vue'
import ConversionOperations from './ConversionOperations.vue'

/**
 * «Конвертация» (card-fx D8): what paying in another currency cost over a period, for every account or one. The page owns
 * the period and the account (they live in the address); this widget owns the reads and their states.
 */
const props = defineProps<{ defaultRange: MonthRange }>()
const range = defineModel<MonthRange>('range', { required: true })
const account = defineModel<string>('account', { default: '' })
const { t } = useI18n()

const days = computed(() => rangeDays(range.value))
const report = useConversionReport(
  () => days.value.first,
  () => days.value.last,
  account,
)
const { query: rowsQuery, byId } = useConversionRows(
  () => days.value.first,
  () => days.value.last,
  account,
)
const tree = useStoreTree()
const nodes = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived))
const nameOf = (storeId: string) => nodes.value.find((node) => node.store.id === storeId)?.store.name ?? storeId

const data = computed(() => report.data.value ?? null)
const lines = computed(() => (data.value ? accountLines(data.value) : []))
const notes = computed(() => (data.value ? conversionNotes(data.value) : []))

/** «Показать» leads to the first estimated payment: the list keeps them after the measured ones. */
async function showEstimated() {
  await nextTick()
  document.querySelector('[data-conversion-status="estimated"]')?.scrollIntoView({ block: 'center' })
}
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4 text-sm" data-conversion-report>
    <div class="flex min-w-0 flex-wrap items-center gap-2" data-tour="conversion-period">
      <PeriodPicker v-model="range" :default-range="props.defaultRange" look="chip" size="sm" />
      <StoreNodeSelect
        v-model="account"
        :nodes="nodes"
        variant="chip"
        size="sm"
        :empty-label="t('conversion.stores.all')"
        :placeholder="t('conversion.stores.all')"
        :prefix="t('conversion.stores.one')"
        data-conversion-account-filter
      />
    </div>
    <SectionState
      :loading="report.isPending.value"
      :error="report.error.value"
      :empty="data !== null && !data.operations.length"
      :empty-title="t('conversion.empty.title')"
      :empty-description="t('conversion.empty.body')"
      :empty-icon="Repeat2"
      skeleton="list"
      :rows="3"
      compact
      @retry="report.refetch()"
    >
      <div v-if="data" class="grid grid-cols-[minmax(0,1fr)] gap-4">
        <ConversionHeadline :report="data" />
        <ConversionCurrencies :currencies="orderedCurrencies(data.currencies)" />
        <ConversionNotes :notes="notes" @show-estimated="showEstimated" />
        <ConversionAccounts v-if="lines.length > 1" :lines="lines" :name-of="nameOf" @pick="account = $event" />
        <ConversionOperations :operations="data.operations" :rows="byId" :loading="rowsQuery.isPending.value" />
      </div>
    </SectionState>
  </div>
</template>
