<script setup lang="ts">
import { computed } from 'vue'

import { Money } from '@/entities/currency'
import { TransactionRow } from '@/entities/transaction'
import { formatDayMonth } from '@/shared/lib/format'
import { txId } from '@/shared/lib/transactions'
import { openTxDetails } from '@/shared/lib/tx-details'
import { txFilterToQuery } from '@/shared/lib/tx-filter'
import { Card } from '@/shared/ui/card'

import type { StatementDay } from '../../lib/statement'
import AccountCardHead from '../AccountCardHead.vue'

/**
 * A day of the statement (boards 442759, 1025876): the date and what the day moved on the account («−19 660 ₽ ›»
 * opens the day in Operations), then its operations as the card's short rows; a row opens the operation card.
 */
const props = defineProps<{ day: StatementDay; storeId: string; filter: TxFilter; currency?: string }>()
const to = computed(() => ({ name: 'transactions', query: { ...txFilterToQuery(props.filter), view: 'calendar', day: props.day.date } }))
</script>

<template>
  <Card flush class="overflow-hidden" data-statement-day>
    <AccountCardHead :title="formatDayMonth(`${props.day.date}T12:00:00`)" :to="to">
      <template #link><Money :amount="props.day.total" :currency="props.currency" :decimals="0" signed /></template>
    </AccountCardHead>
    <div class="divide-y divide-border">
      <TransactionRow
        v-for="tx in props.day.txs"
        :key="txId(tx)"
        class="min-w-0 px-4"
        :tx="tx"
        :store-id="props.storeId"
        density="compact"
        :dated="false"
        openable
        @open="openTxDetails"
      />
    </div>
  </Card>
</template>
