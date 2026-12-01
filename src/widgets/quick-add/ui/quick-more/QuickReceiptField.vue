<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { CurrencyPicker, ReceiptRateLine } from '@/entities/currency'
import { AmountInput } from '@/shared/ui/amount-input'
import { FormField } from '@/shared/ui/form-field'

import type { QuickMore } from '../../lib/quick-more'
import type { ReceiptFieldContext } from '../../lib/quick-receipt'

/**
 * «По чеку» of a payment (receipt-tax-cashback M1): what the receipt says, when it is in another currency than the
 * paid asset, and its currency (rule 14: `CurrencyPicker`). Under it the card's effective rate and its gap to the
 * market of the day, in a line that keeps its height (rule 17).
 */
const props = defineProps<ReceiptFieldContext>()
const more = defineModel<QuickMore>({ required: true })
const { t } = useI18n()
</script>

<template>
  <div class="grid gap-1" data-tour="receipt-amount" data-quick-receipt>
    <FormField for="quick-receipt" :label="t('receipt.label')" :info="t('receipt.hint')" :error="props.error">
      <div class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <AmountInput
          id="quick-receipt"
          v-model="more.receiptAmount"
          :aria-invalid="Boolean(props.error) || undefined"
          :calculator="false"
          :aria-label="t('receipt.amount')"
        />
        <CurrencyPicker
          id="quick-receipt-currency"
          v-model="more.receiptCurrency"
          :label="''"
          :notice="false"
          :exclude="[props.symbol]"
        />
      </div>
    </FormField>
    <ReceiptRateLine
      :paid="props.paid"
      :symbol="props.symbol"
      :receipt-amount="more.receiptAmount"
      :receipt-currency="more.receiptCurrency"
      :at="props.at"
    />
  </div>
</template>
