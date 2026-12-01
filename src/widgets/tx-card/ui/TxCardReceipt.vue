<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money, useReceiptRate } from '@/entities/currency'
import { formatQuantity } from '@/shared/lib/format'

/**
 * «По чеку» of a payment in its card (receipt-tax-cashback M1): what the receipt says, and the card's effective
 * rate with its gap to the market rate of the day (`1 USDT = 33,33 THB · карта дороже рынка на 2,0 %`). It reads as
 * the last lines of the facts above it, like the exchange rate does.
 */
const props = defineProps<{ tx: Transaction }>()
const { t } = useI18n()

const payment = computed(() => ('payment' in props.tx ? props.tx.payment : null))
const receipt = computed(() => payment.value?.meta.receipt ?? null)
const rate = useReceiptRate(() =>
  payment.value && receipt.value
    ? {
        paid: payment.value.amount,
        symbol: payment.value.asset.symbol,
        receiptAmount: receipt.value.amount,
        receiptCurrency: receipt.value.currency,
        at: payment.value.meta.timestamp,
      }
    : null,
)
const cost = computed(() =>
  rate.value?.cost && Number(rate.value.cost) > 0
    ? t('receipt.cost', { cost: formatQuantity(rate.value.cost, 2), symbol: payment.value?.asset.symbol ?? '' })
    : '',
)
</script>

<template>
  <dl v-if="receipt && payment" class="-mt-4 grid border-t border-border text-sm" data-tx-card-receipt data-tour="tx-card-receipt">
    <div class="flex min-h-10.25 items-center justify-between gap-4 border-b border-border py-2.5">
      <dt class="shrink-0 text-muted-foreground">{{ t('receipt.label') }}</dt>
      <dd class="min-w-0 text-right font-medium"><Money :amount="receipt.amount" :currency="receipt.currency" /></dd>
    </div>
    <div class="flex min-h-10.25 items-center justify-between gap-4 py-2.5">
      <dt class="shrink-0 text-muted-foreground">{{ t('receipt.rateFact') }}</dt>
      <dd class="min-w-0 text-right font-medium" data-tx-card-receipt-rate>
        {{ rate?.text }}<span v-if="cost" class="font-normal text-muted-foreground" data-tx-card-receipt-cost> · {{ cost }}</span>
      </dd>
    </div>
  </dl>
</template>
