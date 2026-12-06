<script setup lang="ts">
import { computed } from 'vue'

import { OperationsFeed } from '@/widgets/operations-feed'
import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'

import type { StatementDay } from '../../lib/statement'

/**
 * A day of the statement (boards 442759, 1025876): the date and what the day moved on the account, then its
 * operations as the feed's rows; a row opens the operation card beside the page. The day in the journal is under «⋯».
 */
const props = defineProps<{ day: StatementDay; storeId: string; filter: TxFilter; currency?: string }>()
const scope = computed(() => ({ ...props.filter, from: props.day.date, to: props.day.date }))
</script>

<template>
  <OperationsFeed
    :title="formatDayMonth(`${props.day.date}T12:00:00`)"
    :locked="scope"
    :items="props.day.txs"
    :rows="props.day.txs.length"
    :store-id="props.storeId"
    :dated="false"
    :totals="false"
    data-statement-day
  >
    <template #aside><Money :amount="props.day.total" :currency="props.currency" :decimals="0" signed /></template>
  </OperationsFeed>
</template>
