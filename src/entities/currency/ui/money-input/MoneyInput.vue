<script setup lang="ts">
import { ref } from 'vue'

import type { PadKey } from '@/shared/lib/keypad-text'
import { AmountInput } from '@/shared/ui/amount-input'
import { KeypadAmount } from '@/shared/ui/keypad-amount'

import MoneyCurrency from './MoneyCurrency.vue'
import type { MoneyInputProps } from './money-input.types'

/**
 * An amount and its currency in one field (owner Q98): the number on the left keeps everything the amount field
 * does (grouped digits, `1200+350*2`, Enter, the decimal comma, the keypad), the currency on the right opens the
 * project's `CurrencyPicker`. Focus goes amount → currency. Changing the currency never touches the amount.
 */
const props = withDefaults(defineProps<MoneyInputProps>(), {
  size: 'default',
  currencies: undefined,
  preferred: () => [],
  kinds: undefined,
  fixed: false,
  keypad: false,
  invalid: false,
  id: undefined,
  ariaLabel: undefined,
  placeholder: undefined,
  decimals: undefined,
  calculator: true,
})
const amount = defineModel<string>('amount', { required: true })
const currency = defineModel<string>('currency', { required: true })

const pad = ref<{ press: (key: PadKey) => void } | null>(null)
defineExpose({ press: (key: PadKey) => pad.value?.press(key) })
</script>

<template>
  <KeypadAmount
    v-if="props.keypad && props.size !== 'default' && props.size !== 'lg'"
    :id="props.id"
    ref="pad"
    v-model="amount"
    :size="props.size"
    :invalid="props.invalid"
    :aria-label="props.ariaLabel"
    :placeholder="props.placeholder ?? '0'"
    data-money-input
  >
    <template #suffix>
      <MoneyCurrency v-model="currency" :size="props.size" :currencies="props.currencies" :preferred="props.preferred" :kinds="props.kinds" :fixed="props.fixed" />
    </template>
  </KeypadAmount>
  <AmountInput
    v-else
    :id="props.id"
    v-model="amount"
    :size="props.size"
    :decimals="props.decimals"
    :calculator="props.calculator"
    :placeholder="props.placeholder"
    :aria-label="props.ariaLabel"
    :aria-invalid="props.invalid || undefined"
    :class="props.invalid && 'border-destructive'"
    data-money-input
  >
    <template #suffix>
      <MoneyCurrency v-model="currency" :size="props.size" :currencies="props.currencies" :preferred="props.preferred" :kinds="props.kinds" :fixed="props.fixed" />
    </template>
  </AmountInput>
</template>
