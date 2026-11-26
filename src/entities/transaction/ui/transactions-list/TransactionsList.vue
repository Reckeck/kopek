<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { txId } from '@/shared/lib/transactions'
import { provideTxContext } from '@/shared/lib/tx-context'

import { dayHeading } from '../../lib/day-heading'
import TransactionRow from '../transaction-row/TransactionRow.vue'

import { groupByDay } from './group-by-day'
import type { TransactionsListProps } from './transactions-list.types'
import { TX_PAGE } from './use-tx-pages'

const props = withDefaults(defineProps<TransactionsListProps>(), { losses: null, fxPerUsd: null, baseCurrency: undefined, loadingMore: false })
const emit = defineEmits<{ open: [tx: Transaction, list: Transaction[]]; more: [] }>()
/** The day's net total in the base currency: the host renders it (an entity does not import `currency`). */
defineSlots<{ 'day-total'?(props: { amount: number; partial: boolean }): unknown }>()

const { t } = useI18n()
const context = provideTxContext()

/** The day totals are in the base currency: they wait for its code and its rate. */
const ratesReady = computed(() => Boolean(props.baseCurrency) && props.fxPerUsd !== null && props.fxPerUsd !== undefined)
/** Each row carries its id and loss once, so the template does not recompute them per binding. */
const days = computed(() =>
  groupByDay(props.transactions, Number(props.fxPerUsd ?? 1), context.rootOf).map((day) => ({
    ...day,
    rows: day.txs.map((tx) => {
      const id = txId(tx)
      return { tx, id, loss: props.losses?.[id] ?? null }
    }),
  })),
)
const words = computed(() => ({ today: t('ui.today'), yesterday: t('ui.yesterday') }))
const rest = computed(() => props.total - props.transactions.length)
</script>

<template>
  <!-- One surface for the whole list: each day's header and total inside it, rows under it (board 438602). -->
  <div class="grid grid-cols-[minmax(0,1fr)]">
    <Card flush class="grid grid-cols-[minmax(0,1fr)]">
      <section v-for="(day, index) in days" :key="day.date" class="border-b border-border last:border-b-0" data-tx-day>
        <!-- Opaque, no backdrop-blur: a blur on every day header froze WebKitGTK for good. The header is a row of its own: rows never slide under it unseen. -->
        <h3
          :class="index === 0 && 'rounded-t-lg'"
          class="sticky top-0 z-[1] flex items-center justify-between gap-2 bg-card px-4 pt-4 pb-1.5 text-xs font-medium text-muted-foreground"
          data-tx-day-header
        >
          <span>{{ dayHeading(day.date, words) }}</span>
          <!-- No total until the summary brought the base code and rate: a USD sum under «₽» would be a lie. -->
          <span v-if="ratesReady" class="font-normal tabular-nums" :title="day.partial ? t('tx.dayTotalPartial') : t('tx.dayTotal')">
            <slot name="day-total" :amount="day.totalBase" :partial="day.partial" />
            <template v-if="day.partial">*</template>
          </span>
        </h3>
        <div class="divide-y divide-border">
          <TransactionRow
            v-for="row in day.rows"
            :key="row.id"
            :data-tx-row="row.id"
            class="min-w-0 px-4"
            :tx="row.tx"
            :loss="row.loss"
            :dated="false"
            openable
            @open="emit('open', $event, props.transactions)"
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
</template>
