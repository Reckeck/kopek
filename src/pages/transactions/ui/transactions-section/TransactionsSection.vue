<script setup lang="ts">
import { computed, onScopeDispose, provide, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useMediaQuery } from '@vueuse/core'

import { TxCardPanel } from '@/widgets/tx-card'
import { useCryptoModule } from '@/shared/lib/crypto-module'
import { useEntityNav } from '@/shared/lib/entity-link'
import { txCardInline } from '@/shared/lib/tx-details'

import { useIsPhone } from '@/shared/lib/phone'
import { PageColumn } from '@/shared/ui/page-container'
import { Tabs } from '@/shared/ui/tabs'

import { type OpsView, opsViewOf, opsViewQuery, opsViews } from '../../lib/ops-views'
import TransactionsBonuses from '../../TransactionsBonuses.vue'
import TransactionsCalendar from '../../TransactionsCalendar.vue'
import TransactionsTaxes from '../../TransactionsTaxes.vue'
import Transactions from '../../Transactions.vue'
import CryptoView from '../crypto-view/CryptoView.vue'
import { OPS_DAY_ASIDE_ID, OPS_TOOLBAR, OPS_TOOLBAR_ID, opsSwitchHidden } from './ops-toolbar'

/**
 * «Operations» as one page (Q33/Q49): the list, the spending calendar (boards 438602, 375046), the bonuses, the taxes paid and, with
 * the crypto module on, its operations as a segmented switch over `?view=`; the phone's list has none (board 437738):
 * its search row leads to the calendar and its filter dialog to the bonuses and crypto views.
 * The view under it puts its own filter and export into the row beside the switch.
 * One reading column (owner, 27.11); on a wide window the list's operation card opens beside it as the sticky detail
 * panel (board 438825, Q32), and the calendar's chosen day likewise.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const phone = useIsPhone()
provide(OPS_TOOLBAR, true)

const crypto = useCryptoModule()
const view = computed<OpsView>({
  get: () => opsViewOf(route.query.view, crypto.on.value),
  // A view starts clean, as the separate pages did: the list's filter or the calendar's `?day=` belong to their view.
  set: (next) => void router.push({ query: opsViewQuery(next) }),
})
const VIEWS = { list: Transactions, calendar: TransactionsCalendar, bonuses: TransactionsBonuses, taxes: TransactionsTaxes, crypto: CryptoView }

const nav = useEntityNav()
const wide = useMediaQuery('(min-width: 1024px)')
const inline = computed(() => wide.value && view.value === 'list')
watchEffect(() => {
  txCardInline.value = inline.value
})
onScopeDispose(() => {
  txCardInline.value = false
})
/** A wide window's calendar: the chosen day's panel is a column from the switch's row down, only while a day is open. */
const dayAside = computed(() => wide.value && view.value === 'calendar')
const cardId = computed(() => (inline.value && nav.top.value?.kind === 'tx' ? nav.top.value.id : null))

const switchShown = computed(() => !(phone.value && view.value === 'list') && !opsSwitchHidden.value)

const LABELS: Record<OpsView, string> = {
  list: 'transactions.tab.list',
  calendar: 'transactions.tab.calendar',
  bonuses: 'opsViews.bonuses',
  taxes: 'opsViews.taxes',
  crypto: 'opsViews.crypto',
}
const tabs = computed(() => opsViews(crypto.on.value).map((value) => ({ value, label: t(LABELS[value]) })))
</script>

<template>
  <!-- One reading column (owner, 27.11); the right side is only the open card or the calendar's chosen day (Q26). -->
  <PageColumn column-class="gap-4 lg:gap-4 @container">
    <div class="flex flex-wrap items-center gap-3">
      <!-- On a phone the switch fills the row; the calendar's month joins it when both fit, else wraps under it. -->
      <div v-if="switchShown" class="flex-1 basis-56 md:w-fit md:max-w-full md:flex-none md:basis-auto" data-tour="section-tabs">
        <Tabs v-model="view" :tabs="tabs" look="segmented" data-ops-views />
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
      <div v-if="dayAside" :id="OPS_DAY_ASIDE_ID" class="shrink-0 self-stretch empty:hidden" />
      <!-- The operation card sticks under the top bar at the window's height, whatever the list's length (Q32). -->
      <TxCardPanel v-if="cardId" :tx-id="cardId" @close="nav.back()" />
    </template>
  </PageColumn>
</template>
