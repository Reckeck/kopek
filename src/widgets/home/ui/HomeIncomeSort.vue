<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { ArrowDownLeft } from 'lucide-vue-next'

import { useSortIncome } from '@/features/transaction-create'
import { Money } from '@/entities/currency'
import { call } from '@/shared/api/ipc'
import { formatDayMonth } from '@/shared/lib/format'
import { txId, txMeta } from '@/shared/lib/transactions'
import { emptyTxFilter } from '@/shared/lib/tx-filter'
import { Button } from '@/shared/ui/button'
import { ListRow } from '@/shared/ui/list-row'

/**
 * «Это доход от деятельности?» on Home (board «Home — taxes», ADR 07): the latest unsorted income of a business account
 * this year; «Да, оплата» counts it in the tax base, «Нет» marks it an own transfer, «Позже» hides it until the next visit.
 */
const props = defineProps<{ stores: Store[] }>()
const { t } = useI18n()
const ids = computed(() => props.stores.map((store) => store.id))
const year = String(new Date().getFullYear())
const list = useQuery({
  queryKey: computed(() => ['transactions', 'business-unsorted', ids.value]),
  queryFn: () =>
    call<Transaction[]>('list_transactions', {
      filter: emptyTxFilter({ kinds: ['topup'], scope: { store_ids: ids.value, include_children: false } }),
    }),
  enabled: computed(() => ids.value.length > 0),
  placeholderData: keepPreviousData,
})
const later = ref(new Set<string>())
const next = computed(() =>
  (list.data.value ?? [])
    .filter((tx) => 'topup' in tx && ids.value.includes(tx.topup.store_id))
    .filter((tx) => {
      const meta = txMeta(tx)
      if (meta.categories.includes('opening_balance')) return false
      return meta.timestamp.startsWith(year) && !meta.tax?.income_kind && meta.tax?.business !== false && !later.value.has(meta.id)
    })
    .sort((left, right) => txMeta(right).timestamp.localeCompare(txMeta(left).timestamp))[0] ?? null,
)
const store = computed(() => props.stores.find((item) => next.value && 'topup' in next.value && item.id === next.value.topup.store_id))
const sort = useSortIncome()
const subtitle = computed(() => {
  const tx = next.value
  if (!tx) return ''
  return [formatDayMonth(txMeta(tx).timestamp.slice(0, 10)), store.value?.name].filter(Boolean).join(' · ')
})
</script>

<template>
  <div v-if="next && 'topup' in next" class="grid gap-2 px-4 py-3" data-home-income-sort>
    <ListRow :title="t('homeTaxes.sortQuestion')" :subtitle="subtitle" :icon="ArrowDownLeft" tone="ink">
      <template #value><Money :amount="next.topup.amount" :currency="next.topup.asset.symbol" :decimals="0" /></template>
    </ListRow>
    <div class="grid grid-cols-3 gap-2">
      <Button size="sm" :disabled="sort.isPending.value" data-home-income-sort-yes @click="sort.mutate({ tx: next, kind: 'activity' })">
        {{ t('homeTaxes.sortYes') }}
      </Button>
      <Button size="sm" variant="outline" :disabled="sort.isPending.value" data-home-income-sort-no @click="sort.mutate({ tx: next, kind: 'own_transfer' })">
        {{ t('homeTaxes.sortNo') }}
      </Button>
      <Button size="sm" variant="ghost" data-home-income-sort-later @click="later = new Set([...later, txId(next)])">
        {{ t('homeTaxes.sortLater') }}
      </Button>
    </div>
  </div>
</template>
