<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { useIsPhone } from '@/shared/lib/phone'
import { useChartSpan } from '@/shared/lib/use-chart-span'
import { SectionState } from '@/shared/ui/section-state'

import { balanceLine } from '../../lib/balance-line'
import { daysInRange } from '../../lib/balance-chart'
import { monthSummary } from '../../lib/month-summary'
import { useAccount } from '../../model/use-account'
import { useAccountHistory } from '../../model/use-account-history'
import AccountAbout from '../AccountAbout.vue'
import AccountActions from '../AccountActions.vue'
import AccountOperations from '../AccountOperations.vue'
import BalanceChartCard from './BalanceChartCard.vue'
import MonthCard from './MonthCard.vue'

/**
 * «Account — balance history» (boards 442549 phone, 443248 desktop), opened from the account's sum: the balance
 * over a range, the month's summary and the latest operations. A phone keeps the chips with «Выписка»; a desktop
 * puts the month and «О счёте» on the right.
 */
const { t } = useI18n()
const route = useRoute()
const isPhone = useIsPhone()
const id = computed(() => String(route.params.id ?? ''))
const { overview, recent, months } = useAccount(id)
const data = computed(() => overview.data.value)
const current = computed(() => Number(data.value?.subtree_base ?? 0))
const { history, monthTxs, days, range, today } = useAccountHistory(id, current)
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
  return monthSummary(months.data.value?.at(-1), monthTxs.data.value?.items ?? [], ids, Number(value.fx_per_usd) || 1, days.value)
})
const statement = computed(() => ({ name: 'wallet-statement', params: { id: id.value } }))
const loading = computed(
  () => overview.isPending.value || months.isPending.value || history.isPending.value || monthTxs.isPending.value,
)
</script>

<template>
  <SectionState :loading="loading" :error="overview.error.value ?? history.error.value" skeleton="report" @retry="overview.refetch()">
    <div v-if="data && store" class="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
      <div class="contents lg:flex lg:min-w-0 lg:flex-1 lg:flex-col lg:gap-6">
        <BalanceChartCard
          v-model:range="range"
          v-model:span="span"
          class="order-1"
          :label="label"
          :amount="data.subtree_base"
          :currency="data.base_currency"
          :line="line"
          :days="shown"
          :store-id="store.id"
        />
        <AccountActions
          v-if="isPhone"
          class="order-2"
          :store-id="store.id"
          :name="store.name"
          :currency="data.base_currency"
          :statement="statement"
        />
        <AccountOperations class="order-4" :store-id="store.id" :query="recent" :all-to="statement" />
      </div>
      <div class="contents lg:flex lg:w-105 lg:shrink-0 lg:flex-col lg:gap-6">
        <MonthCard v-if="summary" class="order-3" :summary="summary" :currency="data.base_currency" />
        <AccountAbout v-if="!isPhone" class="order-5" :store="store" />
      </div>
    </div>
  </SectionState>
</template>
