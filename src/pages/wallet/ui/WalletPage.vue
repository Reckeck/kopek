<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { AutomationEditorHost } from '@/widgets/automation-list'
import { isRentedProperty } from '@/entities/store'
import { TxCardHost } from '@/widgets/tx-card'
import { useIsPhone } from '@/shared/lib/phone'
import { PageColumn } from '@/shared/ui/page-container'
import { Tabs } from '@/shared/ui/tabs'

import { GOAL_KIT } from '../model/goal-kit'
import { useAccount } from '../model/use-account'
import { WALLET_VIEWS, type WalletView, walletQuery, walletViewOf } from '../lib/wallet-views'
import AccountHistory from './history/AccountHistory.vue'
import AccountOverview from './overview/AccountOverview.vue'
import AccountStatement from './statement/AccountStatement.vue'

/**
 * An account as one page (owner, 27.11, Q33/Q49): «Счёт» (the sum, chips, sub-accounts, operations, settings),
 * «История остатка» and «Выписка» as `?view=` of `/stores/:id`; the settings sit on «Счёт» itself (Q68). One reading
 * column (Q26) in the audit's order for each view. An automation of «Счёт» opens the automations editor (Q128) in the
 * detail panel on a desktop and in a bottom sheet on a phone, the same as on «Автоматизации». A rented home has no
 * «История остатка»: it is not an asset, its account holds only the deposit, so the line would stay flat.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const accountId = computed(() => String(route.params.id ?? ''))
const { overview } = useAccount(accountId)
const rented = computed(() => {
  const store = overview.data.value?.store
  return Boolean(store && !store.parent_id && isRentedProperty(store.property))
})
const shownViews = computed(() => WALLET_VIEWS.filter((value) => !(rented.value && value === 'history')))
const view = computed<WalletView>({
  get: () => {
    const asked = walletViewOf(route.query.view)
    return shownViews.value.includes(asked) ? asked : 'account'
  },
  // A view starts clean: the history's range or the statement's month belong to the view they were in.
  set: (next) => void router.push({ query: walletQuery(next) }),
})
const LABELS: Record<WalletView, string> = {
  account: 'walletViews.account',
  history: 'accountScreen.history.title',
  statement: 'accountScreen.statement.title',
}
const tabs = computed(() => shownViews.value.map((value) => ({ value, label: t(LABELS[value]) })))
const phone = useIsPhone()
const VIEWS = { account: AccountOverview, history: AccountHistory, statement: AccountStatement }
</script>

<template>
  <PageColumn data-wallet-views>
    <Tabs v-model="view" :tabs="tabs" data-tour="wallet-views" />
    <component :is="VIEWS[view]" :key="view" />
    <AutomationEditorHost v-if="phone && view === 'account'" :kit="GOAL_KIT" :account="accountId" phone />
    <!-- The operation card of a feed row takes the panel; under it, the account's automation editor. -->
    <template v-if="!phone" #panel>
      <TxCardHost><AutomationEditorHost v-if="view === 'account'" :kit="GOAL_KIT" :account="accountId" :phone="false" /></TxCardHost>
    </template>
  </PageColumn>
</template>
