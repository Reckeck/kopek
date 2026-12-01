<script setup lang="ts">
import { computed } from 'vue'

import { useReceiptRate } from '../../model/receipt-rate'
import type { ReceiptRateLineProps } from './receipt-rate-line.types'

/**
 * The line under «По чеку»: the card's effective rate and its gap to the market of the day. It always owns its
 * height (rule 17), so the form does not jump when the rate arrives or the amount is cleared.
 */
const props = defineProps<ReceiptRateLineProps>()
const rate = useReceiptRate(() =>
  props.receiptAmount && props.receiptCurrency && props.paid
    ? {
        paid: props.paid,
        symbol: props.symbol,
        receiptAmount: props.receiptAmount,
        receiptCurrency: props.receiptCurrency,
        at: props.at,
      }
    : null,
)
const text = computed(() => rate.value?.text ?? '')
</script>

<template>
  <p class="min-h-5 text-xs leading-5 text-muted-foreground tabular-nums" data-receipt-rate>{{ text }}</p>
</template>
