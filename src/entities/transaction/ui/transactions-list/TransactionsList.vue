<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useEventListener } from '@vueuse/core'

import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { ContextMenu } from '@/shared/ui/context-menu'
import { useCoarsePointer, useIsPhone } from '@/shared/lib/phone'
import { txId } from '@/shared/lib/transactions'
import { provideTxContext } from '@/shared/lib/tx-context'
import { cn } from '@/shared/lib/utils'

import { dayHeading } from '../../lib/day-heading'
import TransactionRow from '../transaction-row/TransactionRow.vue'

import { groupByDay } from './group-by-day'
import type { TransactionsListProps } from './transactions-list.types'
import { useRowHold } from './use-row-hold'
import { TX_PAGE } from './use-tx-pages'

const props = withDefaults(defineProps<TransactionsListProps>(), {
  losses: null,
  fxPerUsd: null,
  baseCurrency: undefined,
  loadingMore: false,
  selection: null,
  rowMenu: null,
  flat: false,
})
const emit = defineEmits<{ open: [tx: Transaction, list: Transaction[]]; more: [] }>()
/** The day's net total in the base currency: the host renders it (an entity does not import `currency`). */
defineSlots<{ 'day-total'?(props: { amount: number; partial: boolean }): unknown; head?(): unknown }>()

const { t } = useI18n()
const context = provideTxContext()
const phone = useIsPhone()
const coarse = useCoarsePointer()

/** The day totals are in the base currency: they wait for its code and its rate. */
const ratesReady = computed(() => Boolean(props.baseCurrency) && props.fxPerUsd !== null && props.fxPerUsd !== undefined)
/** Each row carries its id and loss once, so the template does not recompute them per binding. */
const days = computed(() => {
  const groups = props.flat
    ? [{ date: '', txs: props.transactions, totalBase: 0, partial: false }]
    : groupByDay(props.transactions, Number(props.fxPerUsd ?? 1), context.rootOf)
  return groups.map((day) => ({
    ...day,
    rows: day.txs.map((tx) => {
      const id = txId(tx)
      return { tx, id, loss: props.losses?.[id] ?? null }
    }),
  }))
})
const words = computed(() => ({ today: t('ui.today'), yesterday: t('ui.yesterday') }))
const rest = computed(() => props.total - props.transactions.length)

/** Something is picked: every row shows its box, a tap on a phone picks instead of opening. */
const picking = computed(() => Boolean(props.selection?.active.value))
function onOpen(tx: Transaction) {
  if (picking.value && phone.value) props.selection?.toggle(txId(tx))
  else emit('open', tx, props.transactions)
}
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

/** One right-click menu over the whole list: the row under the pointer says which operation. */
const menuTx = ref<Transaction | null>(null)
const menuActions = computed(() => (menuTx.value && props.rowMenu ? props.rowMenu(menuTx.value) : []))
useEventListener(
  root,
  'contextmenu',
  (event: MouseEvent) => {
    const id = (event.target as Element | null)?.closest<HTMLElement>('[data-tx-row]')?.dataset.txRow
    const tx = id ? props.transactions.find((entry) => txId(entry) === id) : undefined
    if (!tx || coarse.value) {
      // Outside a row (a day header) nothing to act on; a finger holds for the pick instead.
      if (props.rowMenu) event.preventDefault()
      event.stopPropagation()
      return
    }
    menuTx.value = tx
  },
  { capture: true },
)
</script>

<template>
  <ContextMenu lazy :actions="menuActions" :disabled="!props.rowMenu || coarse">
    <!-- The menu's trigger takes the outer element's ref: the listeners need an element of their own. -->
    <div class="grid grid-cols-[minmax(0,1fr)]">
    <!-- One surface for the whole list: each day's header and total inside it, rows under it (board 438602). -->
    <div ref="root" class="grid grid-cols-[minmax(0,1fr)]">
      <Card flush class="grid grid-cols-[minmax(0,1fr)]">
        <slot v-if="props.flat" name="head" />
        <section v-for="(day, index) in days" :key="day.date" class="border-b border-border last:border-b-0" data-tx-day>
          <!-- Opaque, no backdrop-blur: a blur on every day header froze WebKitGTK for good. The header is a row of its own: rows never slide under it unseen. -->
          <h3
            v-if="day.date"
            :class="index === 0 && 'rounded-t-lg'"
            class="sticky top-0 z-[1] flex items-center justify-between gap-2 bg-card px-4 pt-4 pb-1.5 text-xs font-medium text-muted-foreground"
            data-tx-day-header
          >
            <span>{{ dayHeading(day.date, words) }}</span>
            <!-- Picking: the day's own «select all» takes the total's place (boards 372546, 373452). -->
            <Button
              v-if="picking"
              variant="link"
              class="touch-hit-lg h-auto p-0 text-xs font-normal text-muted-foreground"
              data-tx-select-day
              @click="pickDay(day.rows.map((row) => row.id))"
            >
              {{ t('bulk.pickDayAll') }}
            </Button>
            <!-- No total until the summary brought the base code and rate: a USD sum under «₽» would be a lie. -->
            <span v-else-if="ratesReady" class="font-normal tabular-nums" :title="day.partial ? t('tx.dayTotalPartial') : t('tx.dayTotal')">
              <slot name="day-total" :amount="day.totalBase" :partial="day.partial" />
              <template v-if="day.partial">*</template>
            </span>
          </h3>
          <div class="divide-y divide-border">
            <TransactionRow
              v-for="row in day.rows"
              :key="row.id"
              :data-tx-row="row.id"
              :class="cn('min-w-0 px-4', picking && props.selection?.has(row.id) && 'bg-muted/60')"
              :tx="row.tx"
              :loss="row.loss"
              :dated="false"
              :day-last="props.flat"
              :selected="picking ? (props.selection?.has(row.id) ?? false) : null"
              :pickable="Boolean(props.selection) && !picking && !phone"
              openable
              @open="onOpen"
              @pick="(range) => props.selection?.toggle(row.id, range)"
            />
          </div>
        </section>
      </Card>

      <div v-if="rest > 0" class="flex justify-center py-3">
        <Button variant="outline" size="sm" class="touch-min" :disabled="props.loadingMore" @click="emit('more')">
          {{ t('ui.showMore', { count: Math.min(rest, TX_PAGE) }) }}
        </Button>
      </div>
    </div>
    </div>
  </ContextMenu>
</template>
