<script setup lang="ts">
import { computed, inject } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { CalendarDays, ChevronRight, Search } from 'lucide-vue-next'

import { TransactionsExportButton } from '@/features/report-export'
import { FilterChips, TransactionFilter, useFilterChips } from '@/features/transaction-filter'
import { Money } from '@/entities/currency'
import { TransactionsList, useTxPages } from '@/entities/transaction'
import { call } from '@/shared/api/ipc'
import { useBackendEvent } from '@/shared/api/use-backend-event'
import { backFromQuery } from '@/shared/lib/drill'
import { emptyTxFilter } from '@/shared/lib/tx-filter'
import { useIsPhone } from '@/shared/lib/phone'
import { openTxDetails } from '@/shared/lib/tx-details'
import { BackChip } from '@/shared/ui/back-chip'
import { Button } from '@/shared/ui/button'
import { SectionState } from '@/shared/ui/section-state'

import { useTxFilterInUrl } from './tx-filter.state'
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
/** The period and the wallet are chips in the row; the dialog's own filters show under it. */
const ROW_CHIPS = ['scope', 'period']

/** Bonuses and the crypto module's operations have no board: the filter dialog's last rows lead there. */
const elsewhere = computed(() => [
  { name: 'transactions-bonuses', label: t('transactions.tab.bonuses') },
  { name: 'crypto-operations', label: t('cryptoTrack.operations.title') },
])
function leave(name: string, close: () => void) {
  close()
  void router.push({ name })
}

/** The day totals are in the base currency: the summary has its rate. */
const summary = useQuery({ queryKey: ['summary'], queryFn: () => call<PortfolioSummary>('get_summary'), placeholderData: (previous) => previous })
const losses = useQuery({
  queryKey: ['transactions', 'losses'],
  queryFn: () => call<Record<string, TxLoss>>('get_tx_losses'),
  placeholderData: (previous) => previous,
})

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
      <div class="flex min-w-0 flex-1" data-tour="tx-filter">
        <TransactionFilter v-model="filter">
          <template v-if="!phone" #trail><TransactionsExportButton :filter="filter" /></template>
          <!-- The phone's list has no switch (board 437738): the calendar is an icon beside the search. -->
          <template v-if="inSection" #search-trail>
            <Button
              variant="ghost"
              size="icon"
              class="shrink-0"
              :aria-label="t('transactions.tab.calendar')"
              data-ops-calendar
              @click="router.push({ name: 'transactions-calendar' })"
            >
              <CalendarDays class="size-5" />
            </Button>
          </template>
          <template v-if="inSection" #links="{ close }">
            <Button
              v-for="link in elsewhere"
              :key="link.name"
              variant="ghost"
              class="h-auto min-h-13 w-full justify-between gap-3 rounded-none px-0 py-2 text-lead font-medium hover:bg-transparent"
              :data-ops-link="link.name"
              @click="leave(link.name, close)"
            >
              {{ link.label }}<ChevronRight class="size-4 text-muted-foreground" />
            </Button>
          </template>
        </TransactionFilter>
      </div>
    </Teleport>
    <FilterChips v-model="filter" :omit="ROW_CHIPS" />

    <SectionState
      skeleton="operations"
      :loading="txs.isPending.value"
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
      <TransactionsList
        :transactions="rows"
        :total="total"
        :loading-more="txs.isFetchingNextPage.value"
        :losses="losses.data.value ?? null"
        :fx-per-usd="summary.data.value?.fx_per_usd"
        :base-currency="summary.data.value?.base_currency"
        @open="openTxDetails"
        @more="txs.fetchNextPage()"
      >
        <template #day-total="{ amount }">
          <i18n-t :keypath="amount < 0 ? 'tx.daySpent' : 'tx.dayCame'" tag="span">
            <template #amount><Money :amount="Math.abs(amount)" :currency="summary.data.value?.base_currency" :decimals="0" /></template>
          </i18n-t>
        </template>
      </TransactionsList>
    </SectionState>
  </div>
</template>
