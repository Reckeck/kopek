<script setup lang="ts">
import { computed } from 'vue'

import { dateFormat } from '@/shared/lib/format'
import { txId, txIsMove, txKind, txMeta, txPrincipalLegs } from '@/shared/lib/transactions'
import { useTxContext } from '@/shared/lib/tx-context'
import { Interactive } from '@/shared/ui/interactive'

import { useTxTitle } from '../../lib/tx-title'
import TransactionRowAmounts from '../transaction-row/TransactionRowAmounts.vue'

/**
 * The steps of a chain (boards 371259, 371443): a line with a dot per step, what it was, the wallet and
 * the time, the signed sum. A step opens its own card.
 */
const props = defineProps<{ links: Transaction[] }>()
const emit = defineEmits<{ open: [tx: Transaction] }>()

const context = useTxContext()
const titleOf = useTxTitle()
const time = dateFormat({ hour: '2-digit', minute: '2-digit' })
const steps = computed(() =>
  props.links.map((tx) => {
    const ownMove = txIsMove(tx)
    const legs = txPrincipalLegs(tx)
    const shown = ownMove ? legs.filter((leg) => Number(leg.amount) > 0).slice(0, 1) : legs.slice(0, 1)
    const line = [context.storeName(legs[0]?.store_id ?? ''), time.format(new Date(txMeta(tx).timestamp))].filter(Boolean).join(' · ')
    return { tx, id: txId(tx), title: titleOf(tx).text, line, shown, ownMove, kind: ownMove ? ('transfer' as const) : txKind(tx) }
  }),
)
</script>

<template>
  <ol class="ms-[1.0625rem] border-s border-border" data-tx-chain-steps>
    <li v-for="step in steps" :key="step.id" class="relative flex min-h-11 items-center gap-3 py-1 ps-5 text-sm" data-tx-chain-step>
      <span class="absolute top-1/2 -left-[4.5px] size-2 -translate-y-1/2 rounded-full bg-muted-foreground" aria-hidden="true" />
      <Interactive
        as="button" type="button" kind="overlay"
        :aria-label="step.title"
        @click="emit('open', step.tx)"
      />
      <div class="pointer-events-none relative min-w-0 flex-1">
        <p class="truncate font-medium">{{ step.title }}</p>
        <p class="truncate text-xs text-muted-foreground">{{ step.line }}</p>
      </div>
      <TransactionRowAmounts
        class="pointer-events-none relative"
        :legs="step.shown"
        :kind="step.kind"
        :own-move="step.ownMove"
        :in-wallet="false"
        :at="txMeta(step.tx).timestamp"
        :receipt="'payment' in step.tx ? step.tx.payment.meta.receipt : null"
      />
    </li>
  </ol>
</template>
