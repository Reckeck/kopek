<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { TransactionRow } from '@/entities/transaction'
import { backQuery } from '@/shared/lib/drill'
import { openTxDetails } from '@/shared/lib/tx-details'
import { txId } from '@/shared/lib/transactions'
import { provideTxContext } from '@/shared/lib/tx-context'
import { txFilterToQuery } from '@/shared/lib/tx-filter'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import type { GoalView } from '../../model/use-goal-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'

/**
 * «История» (boards 529264, 995356): the latest money that came into the goal's wallets since its start, two of them; a
 * row opens the operation's card, «Все ›» the journal of the wallet from the start with a chip back here.
 */
const props = defineProps<{ view: GoalView }>()
const { t } = useI18n()
const route = useRoute()
provideTxContext()

const shown = computed(() => props.view.deposits.value.slice(0, 2))
const all = computed(() => {
  const filter = props.view.filter.value
  if (!filter) return undefined
  const query: Record<string, string> = {}
  for (const [key, value] of Object.entries(txFilterToQuery(filter))) if (value) query[key] = String(value)
  return { name: 'transactions', query: { ...query, ...backQuery({ to: route.fullPath, label: props.view.goal.value?.name ?? '' }) } }
})
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="goal-history" data-goal-history>
    <BudgetCardHeader :title="t('goalCard.history')" :link="all ? t('goalScreen.all') : undefined" :to="all" data-goal-history-all />
    <SectionState
      :loading="props.view.operations.isPending.value && props.view.filter.value !== null"
      :error="props.view.operations.error.value"
      :empty="!shown.length"
      :empty-title="t('goalScreen.noHistory')"
      skeleton="operations"
      :rows="2"
      compact
      @retry="props.view.operations.refetch()"
    >
      <div class="divide-y divide-border">
        <TransactionRow
          v-for="move in shown"
          :key="txId(move.tx)"
          class="min-w-0 px-4"
          :tx="move.tx"
          :store-id="props.view.store.value"
          density="compact"
          day-last
          openable
          @open="openTxDetails"
        />
      </div>
    </SectionState>
  </Card>
</template>
