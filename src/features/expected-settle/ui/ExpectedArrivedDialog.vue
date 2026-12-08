<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'

import { Money } from '@/entities/currency'
import { call } from '@/shared/api/ipc'
import { formatDayMonth } from '@/shared/lib/format'
import { txId, txMeta } from '@/shared/lib/transactions'
import { emptyTxFilter } from '@/shared/lib/tx-filter'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import { matchingOperations } from '../lib/match-operations'
import { useExpectedActions } from '../model/use-expected-actions'

/**
 * «Пришло» of an item (board «Match transit», v34-q5): an operation already booked into its account within ±2 % is
 * offered first — «Это оно» links it, nothing is booked twice; else «Записать» books the arrival.
 */
const props = defineProps<{ item: ExpectedView }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const actions = useExpectedActions()

const booked = useQuery({
  // no placeholder: another item's operations must not be offered for this one
  queryKey: computed(() => ['transactions', 'expected-match', props.item.id]),
  queryFn: () =>
    call<Transaction[]>('list_transactions', {
      filter: emptyTxFilter({ scope: { store_ids: [props.item.to_store_id], include_children: false } }),
    }),
  enabled: open,
})
const amountOf = (tx: Transaction) => ('topup' in tx ? tx.topup.amount : 'transfer' in tx ? tx.transfer.amount : '0')
/** At most three, as rows: what, when, how much. */
const candidates = computed(() =>
  matchingOperations(props.item, booked.data.value ?? [])
    .slice(0, 3)
    .map((tx) => ({ id: txId(tx), title: txMeta(tx).comment, day: formatDayMonth(txMeta(tx).timestamp), amount: amountOf(tx) })),
)

function settle(id?: string) {
  actions.settle.mutate({ item: props.item, txId: id }, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <Dialog v-model:open="open" :title="t('expectedActions.arrivedTitle')" size="sheet" overlay="expected-arrived">
    <div class="grid gap-3" data-expected-arrived>
      <template v-if="candidates.length">
        <p class="text-sm text-muted-foreground">{{ t('expectedActions.matchHint') }}</p>
        <ul class="grid divide-y divide-border rounded-xl border border-border">
          <li v-for="row in candidates" :key="row.id" class="flex items-center gap-3 px-3 py-2">
            <span class="grid min-w-0 flex-1">
              <span class="truncate font-medium">{{ row.title || t('expectedActions.operation') }}</span>
              <span class="text-sm text-muted-foreground">{{ row.day }}</span>
            </span>
            <Money :amount="row.amount" :currency="props.item.asset.symbol" />
            <Button size="sm" variant="outline" :disabled="actions.settle.isPending.value" :data-expected-match="row.id" @click="settle(row.id)">
              {{ t('expectedActions.link') }}
            </Button>
          </li>
        </ul>
      </template>
      <p v-else class="text-sm text-muted-foreground">{{ t('expectedActions.bookHint') }}</p>
    </div>
    <template #footer>
      <Button size="lg" class="flex-1" :disabled="actions.settle.isPending.value" data-expected-book @click="settle()">
        {{ t('expectedActions.book') }}
      </Button>
    </template>
  </Dialog>
</template>
