<script setup lang="ts">
import { computed, inject } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { Calendar, ChevronRight, Search } from 'lucide-vue-next'

import { TransactionsExportButton } from '@/features/report-export'
import { TxBulkBar } from '@/features/transaction-bulk'
import { useTxRowMenu } from '@/widgets/tx-row-menu'
import { TxResultChart, TxResultStats } from '@/widgets/tx-result'
import { TransactionFilter, useFilterChips } from '@/features/transaction-filter'
import { Money } from '@/entities/currency'
import { TransactionsList, useTxPages } from '@/entities/transaction'
import { call } from '@/shared/api/ipc'
import { useBackendEvent } from '@/shared/api/use-backend-event'
import { BOTTOM_SLOT_ID } from '@/shared/lib/bottom-slot'
import { backFromQuery } from '@/shared/lib/drill'
import { emptyTxFilter } from '@/shared/lib/tx-filter'
import { txId } from '@/shared/lib/transactions'
import { useIsPhone } from '@/shared/lib/phone'
import { openTxChain, openTxDetails, txCardInline } from '@/shared/lib/tx-details'
import { BackChip } from '@/shared/ui/back-chip'
import { Button } from '@/shared/ui/button'
import { SectionState } from '@/shared/ui/section-state'

import type { OpsView } from './lib/ops-views'
import { useOpsPick } from './model/use-ops-pick'
import { useOpsFlows } from './model/use-ops-flows'
import { useOpsResult } from './model/use-ops-result'
import { useOpsViewShown } from './model/use-ops-views'
import { useTxFilterInUrl } from './tx-filter.state'
import { ResultHead } from './ui/result-head'
import { OPS_TOOLBAR, OPS_TOOLBAR_ID } from './ui/transactions-section'

const { t } = useI18n()
const queryClient = useQueryClient()
const route = useRoute()
const router = useRouter()

const filter = useTxFilterInUrl()
/** Under the section the filter row stands beside the «List · Calendar» switch. */
const inSection = inject(OPS_TOOLBAR, false)
/** The phone board has no export in the row (board 437738). */
const phone = useIsPhone()
/** Came from a figure elsewhere (`Spending · October`): the chip leads back there. */
const back = computed(() => backFromQuery(route.query))

const { query: txs, rows, total } = useTxPages(filter)

/** Bonuses, the taxes paid and the crypto module's operations have no board: the filter dialog's last rows lead to the views that show. */
const viewShown = useOpsViewShown()
const elsewhere = computed(() =>
  [
    { view: 'bonuses', label: t('transactions.tab.bonuses') },
    { view: 'taxes', label: t('transactions.tab.taxes') },
    { view: 'crypto', label: t('cryptoTrack.operations.title') },
  ].filter((entry) => viewShown(entry.view as OpsView)),
)
function leave(view: string, close: () => void) {
  close()
  void router.push({ query: { view } })
}

/** The day totals are in the base currency: the summary has its rate. */
const summary = useQuery({ queryKey: ['summary'], queryFn: () => call<PortfolioSummary>('get_summary'), placeholderData: (previous) => previous })
const losses = useQuery({
  queryKey: ['transactions', 'losses'],
  queryFn: () => call<Record<string, TxLoss>>('get_tx_losses'),
  placeholderData: (previous) => previous,
})

/** «2026 год, «такси»»: what the export sheet says it writes (board 374518). */
const conditions = computed(() => {
  const text = filter.value.text?.trim()
  return [...chipsOf(filter.value).map((chip) => chip.label), ...(text ? [`«${text}»`] : [])].join(', ')
})
/** A search: one flat list under its count and sum (board 437954); conditions alone: the chart by month (409005). */
const ops = useOpsResult(filter, () => summary.data.value?.fx_per_usd)
const { result, chart } = ops
const { flows, pending: flowsPending } = useOpsFlows(filter)

/** Picking rows (boards 372546, 373452) and the right-click menu of one (board 373653). */
const { selection, net, pick } = useOpsPick(rows, () => summary.data.value?.fx_per_usd, () => result.value)
const rowMenu = useTxRowMenu({ pick })

/** Nothing kept: what narrowed it (the search, the filters by name) and one button that takes both off. */
const chipsOf = useFilterChips()
const narrowed = computed(() => {
  const text = filter.value.text?.trim() ?? ''
  const filters = chipsOf(filter.value)
    .map((chip) => chip.label)
    .join(', ')
  if (text && filters) return { hint: t('filter.emptyBoth', { text, filters }), reset: t('filter.resetBoth') }
  if (text) return { hint: t('filter.emptySearch', { text }), reset: t('filter.resetSearch') }
  if (filters) return { hint: t('filter.emptyFilter', { filters }), reset: t('filter.resetFilter') }
  return null
})

/** New rates change the day totals (their rate comes with the summary); the rows stay. */
useBackendEvent<RefreshResult>('prices-updated', () => {
  void queryClient.invalidateQueries({ queryKey: ['summary'] })
})
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4 @container">
    <div v-if="back" class="flex flex-wrap items-center gap-x-3 gap-y-2">
      <BackChip :to="back.to" :label="back.label" />
    </div>
    <Teleport defer :to="`#${OPS_TOOLBAR_ID}`" :disabled="!inSection">
      <!-- A computer's pick takes the filter row's place (board 373452); a phone's takes the bottom bar's (board 372546). -->
      <TxBulkBar
        v-if="selection.active.value && !phone"
        :selection="selection"
        :transactions="rows"
        :net="net"
        :base-currency="summary.data.value?.base_currency"
      />
      <div v-else class="flex min-w-0 flex-1" data-tour="tx-filter">
        <TransactionFilter v-model="filter">
          <template v-if="!phone && !chart" #trail><TransactionsExportButton :filter="filter" :count="total" :conditions="conditions" /></template>
          <!-- The phone's list has no switch (board 437738): the calendar is an icon beside the search. -->
          <template v-if="inSection && !result" #search-trail>
            <Button
              variant="ghost"
              size="icon"
              class="shrink-0"
              :aria-label="t('transactions.tab.calendar')"
              data-ops-calendar
              @click="router.push({ query: { view: 'calendar' } })"
            >
              <Calendar class="size-5" />
            </Button>
          </template>
          <template v-if="inSection" #links="{ close }">
            <Button
              v-for="link in elsewhere"
              :key="link.view"
              variant="ghost"
              class="h-auto min-h-13 w-full justify-between gap-3 rounded-none px-0 py-2 text-lead font-medium hover:bg-transparent
                active:bg-transparent data-[state=open]:bg-transparent"
              :data-ops-link="link.view"
              @click="leave(link.view, close)"
            >
              {{ link.label }}<ChevronRight class="size-4 text-muted-foreground" />
            </Button>
          </template>
        </TransactionFilter>
      </div>
    </Teleport>
    <Teleport v-if="selection.active.value && phone" defer :to="`#${BOTTOM_SLOT_ID}`">
      <TxBulkBar :selection="selection" :transactions="rows" :net="net" :base-currency="summary.data.value?.base_currency" />
    </Teleport>

    <SectionState
      skeleton="operations"
      :loading="txs.isPending.value || flowsPending"
      :error="txs.error.value"
      :empty="!rows.length"
      :empty-title="narrowed ? t('filter.empty') : t('tx.empty')"
      :empty-description="narrowed?.hint"
      :empty-icon="narrowed ? Search : undefined"
      compact
      @retry="txs.refetch()"
    >
      <template v-if="narrowed" #empty>
        <Button variant="outline" class="touch-min" data-filter-empty-reset @click="filter = emptyTxFilter()">{{ narrowed.reset }}</Button>
      </template>
      <TxResultChart
        v-if="chart && ops.stats.value"
        class="md:mb-2"
        :stats="ops.stats.value"
        :currency="summary.data.value?.base_currency"
        :conditions="ops.conditions.value"
        :period="ops.period.value"
        @pick="ops.pickMonth"
      />
      <!-- A computer's «Выборка» (board 409535) joins the one column under the chart (owner, 27.11; Q26). -->
      <TxResultStats v-if="chart && txCardInline && ops.stats.value" class="md:mb-2" :stats="ops.stats.value" :currency="summary.data.value?.base_currency">
        <TransactionsExportButton :filter="filter" :count="total" :conditions="conditions" report />
      </TxResultStats>
      <TransactionsList
        :transactions="rows"
        :total="total"
        :loading-more="txs.isFetchingNextPage.value"
        :losses="losses.data.value ?? null"
        :fx-per-usd="summary.data.value?.fx_per_usd"
        :base-currency="summary.data.value?.base_currency"
        :selection="selection"
        :row-menu="rowMenu"
        :flat="result && !chart"
        :months="chart"
        :flows="flows"
        @open="openTxDetails"
        @month="ops.openMonth"
        @chain="openTxChain"
        @more="txs.fetchNextPage()"
      >
        <template #head>
          <ResultHead :filter="filter" :count="total" :sum="ops.sum.value" :currency="summary.data.value?.base_currency" />
        </template>
        <template #money="{ amount, currency, decimals }"><Money :amount="amount" :currency="currency" :decimals="decimals" /></template>
        <template #month-total="{ amount }"><Money :amount="Math.abs(amount)" :currency="summary.data.value?.base_currency" :decimals="0" /></template>
        <!-- A day's total opens that day in the calendar's panel (LINKS-AUDIT, Operations). -->
        <template #day-total="{ amount, date }">
          <RouterLink
            :to="{ name: 'transactions', query: { view: 'calendar', day: date, month: date.slice(0, 7) } }"
            class="rounded-sm underline-offset-2 hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            data-tx-day-total
          >
            <i18n-t :keypath="amount < 0 ? 'tx.daySpent' : 'tx.dayCame'" tag="span">
              <template #amount><Money :amount="Math.abs(amount)" :currency="summary.data.value?.base_currency" :decimals="0" /></template>
            </i18n-t>
          </RouterLink>
        </template>
      </TransactionsList>
      <!-- Under a phone's result: save it as a report, pick every row (board 409005). -->
      <div v-if="phone && result && !selection.active.value" class="flex items-center justify-between gap-3 pt-4" data-filter-result-actions>
        <TransactionsExportButton :filter="filter" :count="total" :conditions="conditions" report />
        <Button variant="ghost" class="h-11 px-3 text-base" data-filter-pick-all @click="selection.setMany(rows.map(txId), true)">
          {{ t('filter.pickAll') }}
        </Button>
      </div>
    </SectionState>
  </div>
</template>
