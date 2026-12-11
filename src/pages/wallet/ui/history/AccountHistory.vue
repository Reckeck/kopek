<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { useIsPhone } from '@/shared/lib/phone'
import { isEngineWallet } from '@/shared/lib/store-engine'
import { isGroupOnly } from '@/shared/lib/store-group'
import { useChartSpan } from '@/shared/lib/use-chart-span'
import { SectionState } from '@/shared/ui/section-state'

import { balanceLine } from '../../lib/balance-line'
import { daysInRange } from '../../lib/balance-chart'
import { monthSummary } from '../../lib/month-summary'
import { useAccount } from '../../model/use-account'
import { useAccountHistory } from '../../model/use-account-history'
import { walletLocation } from '../../lib/wallet-views'
import AccountActions from '../AccountActions.vue'
import AccountOperations from '../AccountOperations.vue'
import BalanceChartCard from './BalanceChartCard.vue'
import MonthCard from './MonthCard.vue'

/**
 * «Account — balance history» (boards 442549 phone, 443248 desktop), the account page's `?view=history` (Q49), opened from the account's sum: the balance
 * over a range, the month's summary and the latest operations. A phone keeps the chips with «Выписка»; one reading column
 * (Q26): chart, month, operations. The board's «О счёте» is gone: the settings sit on the account's own view (Q68).
 */
const { t } = useI18n()
const route = useRoute()
const isPhone = useIsPhone()
const id = computed(() => String(route.params.id ?? ''))
const { overview, months, reading, isProperty } = useAccount(id)
const data = computed(() => overview.data.value)
/** Q72: an account in one currency of its own reads in it; the core values its series in it too. */
const currency = computed(() => reading.value?.currency ?? data.value?.base_currency ?? '')
const current = computed(() => Number(reading.value?.amount ?? data.value?.subtree_base ?? 0))
const seriesCurrency = computed(() => (reading.value?.native ? reading.value.currency : null))
const { history, monthTxs, days, range, today } = useAccountHistory(id, current, seriesCurrency, isProperty)
const { span } = useChartSpan()
const store = computed(() => data.value?.store)
const label = computed(() => {
  const value = store.value
  if (!value) return ''
  return `${value.name} · ${value.sub_type ? t(`subType.${value.sub_type}`) : t(`stores.kind.${value.kind}`)}`
})
const line = computed(() => (store.value ? balanceLine(store.value, months.data.value ?? []) : null))
const shown = computed(() => daysInRange(days.value, range.value, today))
const summary = computed(() => {
  const value = data.value
  if (!value) return null
  const ids = new Set([value.store.id, ...value.children.map((child) => child.store.id)])
  const txs = monthTxs.data.value?.items ?? []
  return monthSummary(months.data.value?.at(-1), txs, ids, Number(value.fx_per_usd) || 1, days.value, reading.value ?? undefined)
})
const statement = computed(() => walletLocation(id.value, 'statement'))
const loading = computed(
  () => overview.isPending.value || months.isPending.value || history.isPending.value || monthTxs.isPending.value,
)
</script>

<template>
  <SectionState :loading="loading" :error="overview.error.value ?? history.error.value" skeleton="report" @retry="overview.refetch()">
    <!-- One reading column (owner, 27.11; Q26): chart → month → operations. -->
    <div v-if="data && store" class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6" data-account-history-page>
      <BalanceChartCard
        v-model:range="range"
        v-model:span="span"
        :label="label"
        :amount="current"
        :currency="currency"
        :line="line"
        :days="shown"
        :store-id="store.id"
      />
      <AccountActions
        v-if="isPhone"
        :store-id="store.id"
        :name="store.name"
        :currency="currency"
        :statement="statement"
        :group-only="isGroupOnly(store)"
        :engine="isEngineWallet(store)"
      />
      <MonthCard v-if="summary" :summary="summary" :currency="currency" />
      <AccountOperations :store-id="store.id" :property="isProperty" />
    </div>
  </SectionState>
</template>
