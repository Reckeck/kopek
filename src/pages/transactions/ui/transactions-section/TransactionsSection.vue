<script setup lang="ts">
import { computed, provide } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useMediaQuery } from '@vueuse/core'

import { CryptoOpPanelHost } from '@/widgets/crypto-operations'
import { TxCardHost } from '@/widgets/tx-card'
import { useBankInbox } from '@/entities/bank-op'
import { useCryptoOpOpen } from '@/shared/lib/crypto-op-card'
import { useEntityNav } from '@/shared/lib/entity-link'

import { useIsPhone } from '@/shared/lib/phone'
import { BackChip } from '@/shared/ui/back-chip'
import { PageColumn } from '@/shared/ui/page-container'
import { Tabs } from '@/shared/ui/tabs'

import { type OpsView, opsViewOf, opsViewQuery, opsViews } from '../../lib/ops-views'
import { useOpsViewShown } from '../../model/use-ops-views'
import TransactionsBonuses from '../../TransactionsBonuses.vue'
import TransactionsCalendar from '../../TransactionsCalendar.vue'
import TransactionsConversion from '../../TransactionsConversion.vue'
import TransactionsTaxes from '../../TransactionsTaxes.vue'
import Transactions from '../../Transactions.vue'
import BankView from '../bank-view/BankView.vue'
import CryptoView from '../crypto-view/CryptoView.vue'
import { OPS_DAY_ASIDE_ID, OPS_TOOLBAR, OPS_TOOLBAR_ID, opsSwitchHidden } from './ops-toolbar'

/**
 * «Operations» as one page (Q33/Q49): the list, the spending calendar (boards 438602, 375046), the bonuses, the taxes paid and, with
 * the crypto module on, its operations as a segmented switch over `?view=`. A phone has no switch (board 437738; budget
 * rework W2: the section's tab row is the only row there): the list's search row leads to the calendar and its filter
 * dialog to the bonuses and crypto views, and each of them has a chip back to the list with the view's name.
 * The view under it puts its own filter and export into the row beside the switch.
 * One reading column (owner, 27.11); on a wide window the list's operation card opens beside it as the sticky detail
 * panel (board 438825, Q32), and the calendar's chosen day likewise.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const phone = useIsPhone()
provide(OPS_TOOLBAR, true)

const viewShown = useOpsViewShown()
const view = computed<OpsView>({
  get: () => opsViewOf(route.query.view, viewShown),
  // A view starts clean, as the separate pages did: the list's filter or the calendar's `?day=` belong to their view.
  set: (next) => void router.push({ query: opsViewQuery(next) }),
})
const VIEWS = {
  list: Transactions,
  bank: BankView,
  calendar: TransactionsCalendar,
  bonuses: TransactionsBonuses,
  taxes: TransactionsTaxes,
  conversion: TransactionsConversion,
  crypto: CryptoView,
}

const nav = useEntityNav()
const cryptoOp = useCryptoOpOpen()
const wide = useMediaQuery('(min-width: 1024px)')
/** The list and the calendar (its day's feed) draw the operation card in the panel; the other views leave it to the sheet. */
const hostsCard = computed(() => view.value === 'list' || view.value === 'calendar')
/** A wide window's calendar: the chosen day's panel is a column from the switch's row down, only while a day is open. */
const dayAside = computed(() => wide.value && view.value === 'calendar')
const cardOpen = computed(() => wide.value && hostsCard.value && (nav.top.value?.kind === 'tx' || Boolean(cryptoOp.openId.value)))

const switchShown = computed(() => !phone.value && !opsSwitchHidden.value)
/** A phone's view other than the list: the way back to it. */
const backShown = computed(() => phone.value && view.value !== 'list')

const LABELS: Record<OpsView, string> = {
  list: 'transactions.tab.list',
  bank: 'bankPush.title',
  calendar: 'transactions.tab.calendar',
  bonuses: 'opsViews.bonuses',
  taxes: 'opsViews.taxes',
  conversion: 'opsViews.conversion',
  crypto: 'opsViews.crypto',
}
/** «Из банка · 3»: how many wait, on the tab itself. */
const { pending } = useBankInbox()
const labelOf = (value: OpsView) =>
  value === 'bank' && pending.value.length > 0 ? `${t(LABELS.bank)} · ${pending.value.length}` : t(LABELS[value])
const tabs = computed(() => opsViews(viewShown).map((value) => ({ value, label: labelOf(value) })))
</script>

<template>
  <!-- One reading column (owner, 27.11); the right side is only the open card or the calendar's chosen day (Q26). -->
  <PageColumn column-class="gap-4 lg:gap-4 @container">
    <div class="flex flex-wrap items-center gap-3">
      <div v-if="switchShown" class="min-w-0 flex-1 basis-56 md:w-fit md:max-w-full md:flex-none md:basis-auto" data-tour="section-tabs">
        <Tabs v-model="view" :tabs="tabs" look="segmented" data-ops-views />
      </div>
      <div v-if="backShown" class="flex min-w-0 flex-1 items-center gap-3" data-ops-back>
        <BackChip :to="route.path" :label="t('opsViews.backToList')" />
        <h2 class="min-w-0 truncate text-lg font-semibold">{{ t(LABELS[view]) }}</h2>
      </div>
      <!-- The controls take a row of their own under the switch, whether or not the operation card is open, so
           opening the panel moves nothing (rule 17, Q57); only a very wide window puts both on one line. -->
      <div
        :id="OPS_TOOLBAR_ID"
        class="flex min-w-0 flex-1 basis-full items-center gap-3 empty:hidden max-md:basis-auto min-[1800px]:basis-0"
      />
    </div>
    <div class="min-w-0" data-tour="section-content"><component :is="VIEWS[view]" :key="view" /></div>
    <template #panel>
      <!-- The calendar's chosen day (a DetailPanel teleported in): stretched to the row, so the panel sticks. -->
      <div v-if="dayAside" v-show="!cardOpen" :id="OPS_DAY_ASIDE_ID" class="shrink-0 self-stretch empty:hidden" />
      <!-- The operation card sticks under the top bar at the window's height, whatever the list's length (Q32). -->
      <TxCardHost :enabled="hostsCard">
        <!-- A row of the crypto view, or a card purchase of the calendar's day (`?op=`): the same panel. -->
        <CryptoOpPanelHost :enabled="hostsCard || view === 'crypto'" />
      </TxCardHost>
    </template>
  </PageColumn>
</template>
