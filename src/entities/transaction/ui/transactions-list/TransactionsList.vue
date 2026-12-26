<script setup lang="ts">
import { computed, ref, toRef, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { ContextMenu } from '@/shared/ui/context-menu'
import { formatMoney, formatMonthKey } from '@/shared/lib/format'
import { useCoarsePointer, useIsPhone } from '@/shared/lib/phone'
import { txId } from '@/shared/lib/transactions'
import { provideTxContext } from '@/shared/lib/tx-context'
import { cn } from '@/shared/lib/utils'

import type { CurrencySum } from '../../lib/currency-sums'
import { dayHeading } from '../../lib/day-heading'
import TransactionRow from '../transaction-row/TransactionRow.vue'
import { ChainRow } from '../chain-row'
import { DistributionParts } from '../distribution-parts'

import { txEntry } from '../../lib/list-entry'
import type { TransactionsListProps } from './transactions-list.types'
import { useAutoMore } from './use-auto-more'
import { useLinkedRows } from './use-linked-rows'
import { useListDays } from './use-list-days'
import { useListMenu } from './use-list-menu'
import { useRowHold } from './use-row-hold'
import { TX_TAG_CLASS } from '../transaction-row/transaction-row.constants'
import { TX_PAGE } from './use-tx-pages'

const props = withDefaults(defineProps<TransactionsListProps>(), {
  losses: null,
  fxPerUsd: null,
  baseCurrency: undefined,
  loadingMore: false,
  selection: null,
  rowMenu: undefined,
  flat: false,
  months: false,
  flows: null,
  entries: null,
  purchaseMenu: null,
})
const emit = defineEmits<{ open: [tx: Transaction, list: Transaction[]]; more: []; month: [key: string]; chain: [tx: Transaction, flowId: string] }>()
/** The day's net total in the base currency: the host renders it (an entity does not import `currency`). */
defineSlots<{
  'day-total'?(props: { amount: number; partial: boolean; date: string; sums: CurrencySum[] | null }): unknown
  'month-total'?(props: { amount: number; partial: boolean; sums: CurrencySum[] | null }): unknown
  /** An amount with its currency in a chain or a distributed income's parts. */
  money?(props: { amount: number; currency: string; decimals?: number }): unknown
  head?(): unknown
  /** A card purchase's row (`entries`): `picked` — a tap picks it (a phone's pick), `dayLast` — the row names its day. */
  purchase?(props: { purchase: CardPurchaseRow; picked: boolean; dayLast: boolean }): unknown
}>()

const { t } = useI18n()
const context = provideTxContext()
const phone = useIsPhone()
const coarse = useCoarsePointer()

/** The day totals are in the base currency: they wait for its code and its rate. */
const ratesReady = computed(() => Boolean(props.baseCurrency) && props.fxPerUsd !== null && props.fxPerUsd !== undefined)
const linked = useLinkedRows(toRef(props, 'transactions'), toRef(props, 'flows'))
const entries = computed(() => props.entries ?? props.transactions.map(txEntry))
const days = useListDays(props, entries, linked, context.rootOf)
/** Days share one card; a month is a card of its own. */
const cards = computed(() => (props.months ? days.value.map((day) => [day]) : [days.value]))
const dated = computed(() => props.flat || props.months)
const monthName = (key: string) => {
  const name = formatMonthKey(key, { month: 'long' })
  return name.charAt(0).toUpperCase() + name.slice(1)
}
/** The header's hint: the base total's, or all currencies with their sums when the group moved more than one. */
const totalTitle = (group: { sums: CurrencySum[] | null; partial: boolean }, month = false) => {
  const { sums } = group
  if (sums) {
    const all = sums.map((sum) => formatMoney(sum.amount, { currency: sum.currency, decimals: 0, signed: true }))
    return `${t(month ? 'tx.monthTotalCurrencies' : 'tx.dayTotalCurrencies')}: ${all.join(' · ')}`
  }
  if (month) return undefined
  return group.partial ? t('tx.dayTotalPartial') : t('tx.dayTotal')
}
const words = computed(() => ({ today: t('ui.today'), yesterday: t('ui.yesterday') }))
const rest = computed(() => props.total - entries.value.length)
useAutoMore(useTemplateRef<HTMLElement>('moreAnchor'), () => rest.value > 0 && !props.loadingMore, () => emit('more'))

/** Something is picked: every row shows its box, a tap on a phone picks instead of opening. */
const picking = computed(() => Boolean(props.selection?.active.value))
function onOpen(tx: Transaction) {
  if (picking.value && phone.value) props.selection?.toggle(txId(tx))
  else emit('open', tx, props.transactions)
}
const inPick = (id: string) => picking.value && Boolean(props.selection?.has(id))
/** «выбрать весь день»: the day's rows join the pick; when they all are in, they leave it. */
function pickDay(ids: string[]) {
  const all = ids.every((id) => props.selection?.has(id))
  props.selection?.setMany(ids, !all)
}

const root = ref<HTMLElement | null>(null)
useRowHold(
  root,
  () => (coarse.value || phone.value) && Boolean(props.selection),
  (id) => props.selection?.toggle(id),
)

const { rowMenu, menuActions } = useListMenu(props, root, entries, coarse)
</script>

<template>
  <ContextMenu lazy :actions="menuActions" :disabled="!rowMenu || coarse">
    <!-- The menu's trigger takes the outer element's ref: the listeners need an element of their own. -->
    <div class="grid grid-cols-[minmax(0,1fr)]">
    <!-- One surface for the whole list: each day's header and total inside it, rows under it (board 438602). -->
    <div ref="root" class="grid grid-cols-[minmax(0,1fr)]">
      <div class="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Card v-for="(card, place) in cards" :key="place" flush class="grid grid-cols-[minmax(0,1fr)]" :data-tx-month="props.months ? card[0]?.date : undefined">
        <slot v-if="props.flat && place === 0" name="head" />
        <section v-for="(day, index) in card" :key="day.date" class="border-b border-border last:border-b-0" data-tx-day>
          <div v-if="props.months" class="flex items-center justify-between gap-3 ps-4 pe-2 pt-2" data-tx-month-header>
            <h3 class="text-base font-medium">{{ monthName(day.date) }}</h3>
            <Button
              variant="ghost"
              class="h-10 gap-1 px-2 text-sm font-normal text-muted-foreground tabular-nums"
              :title="totalTitle(day, true)"
              data-tx-month-open
              @click="emit('month', day.date)"
            >
              <slot v-if="ratesReady" name="month-total" :amount="day.totalBase" :partial="day.partial" :sums="day.sums" />
              <ChevronRight class="size-4" />
            </Button>
          </div>
          <!-- Opaque, no backdrop-blur: a blur on every day header froze WebKitGTK for good. The header is a row of its own: rows never slide under it unseen.
               `-top-2`: the page scroller has an 8 px top padding and a sticky box keeps clear of it; the header sticks to the
               scroller's very edge, so no sliver of the rows shows above it (owner, 27.11); while operations are picked it
               sticks under the bulk bar (`--ops-bar`, set by the operations section). -->
          <h3
            v-else-if="day.date"
            :class="index === 0 && 'rounded-t-lg'"
            class="sticky top-[calc(var(--ops-bar,0rem)-0.5rem)] z-[1] flex items-center justify-between gap-2 bg-card px-4 pt-4 pb-1.5 text-xs font-medium text-muted-foreground"
            data-tx-day-header
          >
            <span class="min-w-0 truncate">{{ dayHeading(day.date, words) }}</span>
            <!-- Picking: the day's own «select all» stands before the total, the total stays (boards 372546, 373452). -->
            <Button
              v-if="picking"
              variant="link"
              class="touch-hit-lg ms-auto h-auto p-0 text-xs font-normal text-muted-foreground"
              data-tx-select-day
              @click="pickDay(day.rows.map((row) => row.id))"
            >
              {{ t('bulk.pickDayAll') }}
            </Button>
            <!-- No total until the summary brought the base code and rate: a USD sum under «₽» would be a lie. -->
            <span v-if="ratesReady" class="shrink-0 whitespace-nowrap font-normal tabular-nums" :title="totalTitle(day)">
              <slot name="day-total" :amount="day.totalBase" :partial="day.partial" :date="day.date" :sums="day.sums" />
              <template v-if="day.partial && !day.sums">*</template>
            </span>
          </h3>
          <div class="divide-y divide-border">
            <template v-for="row in day.rows" :key="row.id">
            <!-- A card purchase (purchases-journal J2): the host draws it; it joins a pick only to be skipped by the actions. -->
            <div
              v-if="row.kind === 'purchase'"
              :data-tx-row="row.id"
              data-tx-purchase
              :class="cn('min-w-0 px-4', inPick(row.id) && 'bg-muted/60')"
            >
              <slot name="purchase" :purchase="row.purchase" :picked="picking && phone" :day-last="dated" />
            </div>
            <template v-else>
            <ChainRow
              v-if="row.chain"
              class="px-4"
              :data-tx-row="row.id"
              :flow="row.chain"
              :open="linked.chainOpen(row.chain.flow_id)"
              @toggle="row.chain && linked.unfold(row.chain.flow_id)"
              @chain="row.chain && emit('chain', row.tx, row.chain.flow_id)"
              @step="onOpen"
            >
              <template #money="scope"><slot name="money" v-bind="scope" /></template>
            </ChainRow>
            <TransactionRow
              v-else
              :data-tx-row="row.id"
              :class="cn('min-w-0 px-4', picking && props.selection?.has(row.id) && 'bg-muted/60')"
              :tx="row.tx"
              :loss="row.loss"
              :dated="false"
              :day-last="dated"
              :selected="picking ? (props.selection?.has(row.id) ?? false) : null"
              :pickable="Boolean(props.selection) && !picking && !phone"
              openable
              @open="onOpen"
              @pick="(range) => props.selection?.toggle(row.id, range)"
            >
              <template v-if="linked.countOf(row.id)" #tag>
                <Button
                  variant="secondary"
                  size="icon-xs"
                  :class="TX_TAG_CLASS"
                  class="w-auto text-xs"
                  :aria-expanded="!linked.folded(row.id)"
                  data-tx-parts-toggle
                  data-tour="tx-parts"
                  @click="linked.toggle(row.id)"
                >
                  {{ t('distribution.marker', { count: linked.countOf(row.id) }) }}
                </Button>
              </template>
            </TransactionRow>
            <DistributionParts
              v-if="linked.partsOf(row.id).length"
              :income="row.tx"
              :parts="linked.partsOf(row.id)"
              :transfers="linked.transfers.value"
              @open="onOpen"
            >
              <template #money="scope"><slot name="money" v-bind="scope" /></template>
            </DistributionParts>
            </template>
            </template>
          </div>
        </section>
      </Card>
      </div>

      <div v-if="rest > 0" ref="moreAnchor" class="flex justify-center py-3" data-tx-more>
        <Button variant="outline" size="sm" class="touch-min" :disabled="props.loadingMore" @click="emit('more')">
          {{ t('ui.showMore', { count: Math.min(rest, TX_PAGE) }) }}
        </Button>
      </div>
    </div>
    </div>
  </ContextMenu>
</template>
