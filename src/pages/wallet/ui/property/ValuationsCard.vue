<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { TrendingUp } from 'lucide-vue-next'

import { RevalueDialog } from '@/features/property-revalue'
import { Money } from '@/entities/currency'
import { decimalMul } from '@/shared/lib/decimal'
import { formatDate } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'

import { usePropertyValues } from '../../model/use-property-values'
import SettingsCard from '../settings/SettingsCard.vue'
import SettingsRow from '../settings/SettingsRow.vue'

/**
 * «Оценка» of an owned property (owner 07.12: the valuations left «Объект»): what it is worth now, the three latest
 * valuations — a row opens that valuation, its value, day and note — and «Новая оценка».
 */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()
const { valued, history } = usePropertyValues(() => props.store.id)
/** Nothing to show before the first price: a worth of 0 is no worth. */
const worth = computed(() => {
  const total = valued.value?.unit_price ? decimalMul(valued.value.unit_price, valued.value.quantity) : null
  return total && Number(total) > 0 ? total : null
})
const rows = computed(() =>
  history.value.slice(0, 3).map((row) => ({
    row,
    label: formatDate(`${row.date}T12:00`),
    amount: decimalMul(row.unit_price, valued.value?.quantity ?? '1') ?? row.unit_price,
  })),
)
const open = ref(false)
const picked = ref<Valuation | null>(null)
function show(row: Valuation | null) {
  picked.value = row
  open.value = true
}
</script>

<template>
  <SettingsCard :title="t('valuations.title')" data-account-valuations data-tour="account-valuations">
    <template #action>
      <Button type="button" variant="outline" size="sm" class="shrink-0" data-valuation-new @click="show(null)">
        <TrendingUp class="size-4" />{{ t('revalue.title') }}
      </Button>
    </template>
    <SettingsRow v-if="worth && valued" :label="t('valuations.now')" fixed data-valuation-now>
      <template #value><Money :amount="worth" :currency="valued.currency" :decimals="0" /></template>
    </SettingsRow>
    <SettingsRow v-for="entry in rows" :key="entry.row.id" :label="entry.label" data-property-row="valuation" @click="show(entry.row)">
      <template #value>
        <Money :amount="entry.amount" :currency="entry.row.currency" :decimals="0" />
        <span v-if="entry.row.note" data-valuation-note> · {{ entry.row.note }}</span>
      </template>
    </SettingsRow>
    <RevalueDialog v-model:open="open" :store-id="props.store.id" :valuation="picked" />
  </SettingsCard>
</template>
