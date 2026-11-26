<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { Wallet } from 'lucide-vue-next'

import { call } from '@/shared/api/ipc'
import { useStoreTree } from '@/shared/api/queries'
import { useIsPhone } from '@/shared/lib/phone'
import { SectionState } from '@/shared/ui/section-state'

import { ACCOUNT_GROUP_COLUMNS, groupAccounts } from '../lib/group-accounts'
import AccountGroupCard from './AccountGroupCard.vue'
import CapitalCard from './CapitalCard.vue'

/**
 * «Счета» (mockup «10 Accounts»: boards 1027201 desktop, 562167 phone): the capital, then the accounts in
 * group cards — two equal columns on a desktop as drawn, one column on a phone. No accounts: the empty state.
 */
const { t } = useI18n()
const isPhone = useIsPhone()
const tree = useStoreTree()
const summary = useQuery({
  queryKey: ['upcoming', 'dashboard-today'],
  queryFn: () => call<DashboardToday>('get_dashboard_today'),
})
const groups = computed(() => groupAccounts(tree.data.value ?? []))
const columns = computed(() => ACCOUNT_GROUP_COLUMNS.map((keys) => groups.value.filter((group) => keys.includes(group.key))))
const currency = computed(() => summary.data.value?.currency)
const capital = computed(() => summary.data.value?.net_worth.value ?? null)
</script>

<template>
  <SectionState
    :loading="tree.isPending.value"
    :error="tree.error.value"
    :empty="groups.length === 0"
    :empty-title="t('stores.empty')"
    :empty-description="t('stores.emptyHint')"
    :empty-icon="Wallet"
    skeleton="report"
    @retry="tree.refetch()"
  >
    <div v-if="isPhone" class="grid gap-4" data-tour="stores-list">
      <CapitalCard :amount="capital" :currency="currency" />
      <AccountGroupCard v-for="group in groups" :key="group.key" :group="group" :currency="currency" />
    </div>
    <div v-else class="grid items-start gap-6 lg:grid-cols-2" data-tour="stores-list">
      <div class="grid gap-6">
        <CapitalCard :amount="capital" :currency="currency" />
        <AccountGroupCard v-for="group in columns[0]" :key="group.key" :group="group" :currency="currency" />
      </div>
      <div class="grid gap-6">
        <AccountGroupCard v-for="group in columns[1]" :key="group.key" :group="group" :currency="currency" />
      </div>
    </div>
  </SectionState>
</template>
