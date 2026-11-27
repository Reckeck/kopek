<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { PageColumn } from '@/shared/ui/page-container'
import { Tabs } from '@/shared/ui/tabs'

import { WALLET_VIEWS, type WalletView, walletQuery, walletSettingsOpen, walletViewOf } from '../lib/wallet-views'
import AccountHistory from './history/AccountHistory.vue'
import AccountOverview from './overview/AccountOverview.vue'
import WalletSettingsSheet from './settings/WalletSettingsSheet.vue'
import AccountStatement from './statement/AccountStatement.vue'

/**
 * An account as one page (owner, 27.11, Q33/Q49): «Счёт» (the sum, chips, sub-accounts, operations, «О счёте»),
 * «История остатка» and «Выписка» as `?view=` of `/stores/:id`, and its settings as a sheet over the account
 * (`?view=settings`). One reading column (Q26) in the audit's order for each view.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const id = computed(() => String(route.params.id ?? ''))
const view = computed<WalletView>({
  get: () => walletViewOf(route.query.view),
  // A view starts clean: the history's range or the statement's month belong to the view they were in.
  set: (next) => void router.push({ query: walletQuery(next) }),
})
const settingsOpen = computed({
  get: () => walletSettingsOpen(route.query.view),
  set: (next) => {
    if (next) void router.push({ query: walletQuery('settings') })
    else if (walletSettingsOpen(route.query.view)) void router.replace({ query: walletQuery('account') })
  },
})
const LABELS: Record<WalletView, string> = {
  account: 'walletViews.account',
  history: 'accountScreen.history.title',
  statement: 'accountScreen.statement.title',
}
const tabs = computed(() => WALLET_VIEWS.map((value) => ({ value, label: t(LABELS[value]) })))
const VIEWS = { account: AccountOverview, history: AccountHistory, statement: AccountStatement }
</script>

<template>
  <PageColumn data-wallet-views>
    <Tabs v-model="view" :tabs="tabs" data-tour="wallet-views" />
    <component :is="VIEWS[view]" :key="view" />
    <WalletSettingsSheet v-model:open="settingsOpen" :store-id="id" />
  </PageColumn>
</template>
