<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import {
  CashbackArrivedDialog,
  CashbackEditorDialog,
  type CashbackLine,
  bookingOf,
  cashbackRuleOf,
  emptyLine,
  lineFromProposal,
  useCashbackActions,
  useCashbackProposal,
  usePurchaseCashback,
} from '@/features/cashback-booking'
import { useStoreTree } from '@/shared/api/queries'
import { formatDate } from '@/shared/lib/format'
import { txMeta } from '@/shared/lib/transactions'
import { Button } from '@/shared/ui/button'

/**
 * The cashback of a purchase in its card (receipt-tax-cashback D12): `Потрачено · Кэшбэк · Итого`, each accrual with its
 * state — arrived (with «Отвязать») or awaited (with «Пришло» for what really came) — and, on a card with a rule and no
 * cashback yet, «Добавить кэшбэк» with the rule's proposal. Budgets count the «Итого».
 */
const props = defineProps<{ tx: Transaction }>()
const { t } = useI18n()
const payment = computed(() => ('payment' in props.tx ? props.tx.payment : null))
const id = computed(() => txMeta(props.tx).id)
const view = computed(() => cashbacks.data.value?.find((entry) => entry.tx_id === id.value) ?? null)
const cashbacks = usePurchaseCashback(() => (payment.value ? [id.value] : []))
const tree = useStoreTree()
const rule = computed(() => (payment.value ? cashbackRuleOf(tree.data.value, payment.value.store_id) : null))
const linked = computed(() => Boolean(view.value && (view.value.confirmed.length || view.value.expected.length)))
const actions = useCashbackActions()

const proposal = useCashbackProposal(() =>
  payment.value && rule.value && view.value && !linked.value
    ? {
        storeId: payment.value.store_id,
        asset: payment.value.asset,
        amount: payment.value.amount,
        categories: payment.value.meta.categories,
        timestamp: payment.value.meta.timestamp,
        editingTxId: id.value,
      }
    : null,
)
const addOpen = ref(false)
const draft = ref<CashbackLine>(emptyLine())
function startAdd() {
  draft.value = proposal.data.value ? lineFromProposal(proposal.data.value) : emptyLine(payment.value?.store_id ?? '')
  addOpen.value = true
}
function add() {
  const booking = bookingOf(draft.value)
  if (!booking) return
  actions.book.mutate({ purchaseId: id.value, booking }, { onSuccess: () => (addOpen.value = false) })
}

const arriving = ref<ExpectedView | null>(null)
const arrivingOpen = computed({
  get: () => arriving.value !== null,
  set: (open: boolean) => {
    if (!open) arriving.value = null
  },
})
</script>

<template>
  <dl v-if="view && (linked || rule)" class="grid border-t border-border text-sm" data-tx-card-cashback data-tour="tx-card-cashback">
    <template v-if="linked">
      <div class="flex min-h-10.25 items-center justify-between gap-4 border-b border-border py-2.5">
        <dt class="shrink-0 text-muted-foreground">{{ t('cashbackCard.spent') }}</dt>
        <dd class="min-w-0 text-right font-medium"><Money :amount="view.spent" :currency="view.currency" /></dd>
      </div>
      <div
        v-for="income in view.confirmed"
        :key="income.tx_id"
        class="flex min-h-10.25 items-center justify-between gap-2 border-b border-border py-1"
        data-tx-card-cashback-arrived
      >
        <dt class="flex min-w-0 flex-col text-muted-foreground">
          <span>{{ t('cashbackCard.back') }}</span>
          <span class="text-xs">{{ t('cashbackCard.arrived') }}</span>
        </dt>
        <dd class="flex shrink-0 items-center gap-1 text-right font-medium">
          <span class="whitespace-nowrap">−<Money :amount="income.amount" :currency="income.asset.symbol" /></span>
          <Button
            variant="ghost"
            size="sm"
            :disabled="actions.unlink.isPending.value"
            data-tx-card-cashback-unlink
            @click="actions.unlink.mutate(income.tx_id)"
          >
            {{ t('cashbackCard.unlink') }}
          </Button>
        </dd>
      </div>
      <div
        v-for="item in view.expected"
        :key="item.id"
        class="flex min-h-10.25 items-center justify-between gap-2 border-b border-border py-1"
        data-tx-card-cashback-awaited
      >
        <dt class="flex min-w-0 flex-col text-muted-foreground">
          <span>{{ t('cashbackCard.back') }}</span>
          <span class="text-xs">{{ t('cashbackCard.awaited', { date: formatDate(item.latest) }) }}</span>
        </dt>
        <dd class="flex shrink-0 items-center gap-1 text-right font-medium">
          <span class="whitespace-nowrap">−<Money :amount="item.amount" :currency="item.asset.symbol" /></span>
          <Button variant="outline" size="sm" data-tx-card-cashback-arrive @click="arriving = item">{{ t('cashbackCard.arrive') }}</Button>
        </dd>
      </div>
      <div class="flex min-h-10.25 items-center justify-between gap-4 py-2.5">
        <dt class="shrink-0 text-muted-foreground">{{ t('cashbackCard.net') }}</dt>
        <dd class="min-w-0 text-right font-medium" data-tx-card-cashback-net><Money :amount="view.net" :currency="view.currency" /></dd>
      </div>
    </template>
    <div v-else class="flex min-h-10.25 items-center justify-between gap-4 py-1.5">
      <dt class="shrink-0 text-muted-foreground">{{ t('cashbackCard.back') }}</dt>
      <dd>
        <Button variant="outline" size="sm" data-tx-card-cashback-add @click="startAdd">{{ t('cashbackCard.add') }}</Button>
      </dd>
    </div>
  </dl>
  <CashbackEditorDialog
    v-model:open="addOpen"
    v-model:line="draft"
    :pending="actions.book.isPending.value"
    :submit-label="t('cashbackCard.addSubmit')"
    :no-rate="proposal.data.value?.no_rate"
    @done="add"
  />
  <CashbackArrivedDialog v-if="arriving" v-model:open="arrivingOpen" :item="arriving" />
</template>
