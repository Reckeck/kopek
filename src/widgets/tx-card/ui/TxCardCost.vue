<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { runTxEdit, txEditPlan } from '@/features/transaction-create'
import { conversionLocation, monthOf } from '@/shared/lib/conversion-link'
import { decimalCmp } from '@/shared/lib/decimal'
import { formatPct, formatQuantity } from '@/shared/lib/format'
import { txMeta } from '@/shared/lib/transactions'
import { Button } from '@/shared/ui/button'
import { TEXT_LINK_UNDERLINE } from '@/shared/ui/interactive'

import { costState, splitsLoss, unsigned } from '../lib/payment-cost'
import { usePaymentCost } from '../model/use-payment-cost'
import TxCardCashback from './TxCardCashback.vue'

/**
 * «Во сколько обошлось» of a payment entered by its price (card-fx D6): the price, what was charged, the loss on the
 * conversion, the cashback and the total — the main figures in the price currency, the paid asset smaller beside them. A
 * charge that is still our estimate gives no loss figure and offers to correct it; without a market rate of the day only the
 * price, the charge and the card's own rate are known. Cashback keeps its own lines and actions (`TxCardCashback`).
 */
const props = defineProps<{ tx: Transaction }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const query = usePaymentCost(() => props.tx)
const cost = computed(() => query.data.value ?? null)
const state = computed(() => (cost.value ? costState(cost.value) : null))
const loss = computed(() => cost.value?.loss ?? null)
const upper = (code: string) => code.toUpperCase()
const rateText = computed(() =>
  cost.value?.effective
    ? `1 ${upper(cost.value.paid_asset)} = ${formatQuantity(cost.value.effective, 4)} ${upper(cost.value.price_currency)}`
    : '',
)
const edit = computed(() => txEditPlan(props.tx))
/** What the payment cost above its price, net of cashback (`net_loss`); a negative figure is cheaper than the price. */
const over = computed(() => {
  const net = cost.value?.net_loss
  if (!cost.value || !net || state.value === 'estimated') return null
  const amount = net.price ?? net.paid
  return { amount: unsigned(amount), currency: net.price ? cost.value.price_currency : cost.value.paid_asset, dearer: decimalCmp(amount, '0') !== -1 }
})

/** «Все потери за месяц»: the report of the payment's month, every account. */
const monthReport = computed(() => conversionLocation({ months: monthOf(txMeta(props.tx).timestamp) }))

function fix() {
  emit('close')
  runTxEdit(edit.value)
}
const ROW = 'flex min-h-10.25 items-center justify-between gap-4 border-b border-border py-2.5'
</script>

<template>
  <section v-if="cost" class="-mt-4 grid border-t border-border text-sm" data-tx-card-receipt data-tx-card-cost :data-cost-state="state" data-tour="tx-card-receipt">
    <h3 class="pt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">{{ t('cost.title') }}</h3>
    <dl class="grid">
      <div :class="ROW">
        <dt class="flex min-w-0 flex-col text-muted-foreground">
          <span>{{ t('cost.charged') }}</span>
          <span v-if="rateText && state !== 'estimated'" class="text-xs tabular-nums" data-cost-rate>{{ rateText }}</span>
        </dt>
        <dd class="min-w-0 text-right font-medium" data-cost-charged>
          <template v-if="cost.estimated">≈ </template><Money :amount="cost.charged" :currency="cost.paid_asset" />
        </dd>
      </div>

      <div v-if="state === 'measured' || state === 'gain'" class="grid border-b border-border" data-cost-loss>
        <div class="flex min-h-10.25 items-center justify-between gap-4 pt-2.5" :class="splitsLoss(cost) ? 'pb-0.5' : 'pb-2.5'">
          <dt class="shrink-0 text-muted-foreground">{{ t(state === 'gain' ? 'cost.gain' : 'cost.loss') }}</dt>
          <dd v-if="loss" class="min-w-0 text-right font-medium">
            <Money :amount="unsigned(loss.total.price ?? loss.total.paid)" :currency="loss.total.price ? cost.price_currency : cost.paid_asset" />
            <span class="text-muted-foreground"> · {{ formatPct(unsigned(loss.percent), { decimals: 1 }) }}</span>
            <span v-if="loss.total.price" class="block text-xs font-normal text-muted-foreground tabular-nums">
              <Money :amount="unsigned(loss.total.paid)" :currency="cost.paid_asset" />
            </span>
          </dd>
        </div>
        <p v-if="loss && splitsLoss(cost)" class="pb-2.5 text-xs text-muted-foreground tabular-nums" data-cost-split>
          {{ t('cost.fee') }} <Money :amount="unsigned(loss.fee.price ?? loss.fee.paid)" :currency="loss.fee.price ? cost.price_currency : cost.paid_asset" />
          · {{ t('cost.rate') }} <Money :amount="unsigned(loss.rate.price ?? loss.rate.paid)" :currency="loss.rate.price ? cost.price_currency : cost.paid_asset" />
        </p>
      </div>
      <div v-else-if="state === 'estimated'" class="flex min-h-10.25 items-center justify-between gap-3 border-b border-border py-2" data-cost-estimated>
        <dt class="min-w-0 text-xs text-muted-foreground">{{ t('cost.estimated') }}</dt>
        <dd class="shrink-0">
          <Button variant="outline" size="sm" :disabled="edit.type === 'blocked'" data-cost-fix @click="fix">{{ t('cost.fix') }}</Button>
        </dd>
      </div>
      <div v-else class="py-2.5 text-xs text-muted-foreground" data-cost-no-rate>{{ t('cost.noRate') }}</div>
    </dl>

    <TxCardCashback :tx="props.tx" compact :back="cost.back" :awaited="cost.awaited" :price-currency="cost.price_currency" />
    <p v-if="cost.cashback_unrated > 0" class="border-b border-border py-2 text-xs text-muted-foreground" data-cost-unrated>{{ t('cost.unrated') }}</p>

    <dl v-if="state !== 'no-rate'" class="grid">
      <div class="flex min-h-10.25 items-center justify-between gap-4 py-2.5">
        <dt class="shrink-0 text-muted-foreground">{{ t('cost.total') }}</dt>
        <dd class="min-w-0 text-right font-medium" data-cost-total>
          <!-- An estimated charge gives no total in the price currency: its gap to the price is only our fee guess. -->
          <template v-if="state === 'estimated'">≈ <Money :amount="cost.net.paid" :currency="cost.paid_asset" /></template>
          <template v-else>
            <Money :amount="cost.net.price ?? cost.net.paid" :currency="cost.net.price ? cost.price_currency : cost.paid_asset" />
            <span v-if="cost.net.price" class="block text-xs font-normal text-muted-foreground tabular-nums">
              <Money :amount="cost.net.paid" :currency="cost.paid_asset" />
            </span>
          </template>
        </dd>
      </div>
      <p v-if="over" class="-mt-1.5 pb-2.5 text-right text-xs text-muted-foreground tabular-nums" data-cost-over>
        <i18n-t :keypath="over.dearer ? 'cost.dearer' : 'cost.cheaper'" tag="span">
          <template #amount><Money :amount="over.amount" :currency="over.currency" /></template>
        </i18n-t>
      </p>
    </dl>
    <RouterLink :to="monthReport" :class="[TEXT_LINK_UNDERLINE, 'justify-self-start pb-3 text-xs']" data-cost-report-link>{{ t('conversion.allLosses') }}</RouterLink>
  </section>
</template>
