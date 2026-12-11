<script setup lang="ts">
import { computed, ref, useId, useSlots } from 'vue'

import type { PadKey } from '@/shared/lib/keypad-text'
import { AmountInput } from '@/shared/ui/amount-input'
import { KeypadAmount } from '@/shared/ui/keypad-amount'

import { FieldError } from '@/shared/ui/field'

import MoneyCurrency from './MoneyCurrency.vue'
import type { MoneyInputProps } from './money-input.types'

/**
 * An amount and its currency in one field (owner Q98): the number on the left keeps everything the amount field
 * does (grouped digits, `1200+350*2`, Enter, the decimal comma, the keypad), the currency on the right opens the
 * project's `CurrencyPicker`. Focus goes amount → currency. Changing the currency never touches the amount.
 * An `error` (or the `error` slot) is said under the field and linked to the amount (rule 13); attributes go to the field.
 */
defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<MoneyInputProps>(), {
  size: 'default',
  currencies: undefined,
  preferred: () => [],
  kinds: undefined,
  fixed: false,
  keypad: false,
  invalid: false,
  error: undefined,
  unavailable: undefined,
  id: undefined,
  ariaLabel: undefined,
  placeholder: undefined,
  decimals: undefined,
  calculator: true,
})
const amount = defineModel<string>('amount', { required: true })
const currency = defineModel<string>('currency', { required: true })

const slots = useSlots()
const messageId = useId()
const hasError = computed(() => Boolean(props.error) || Boolean(slots.error))
const red = computed(() => props.invalid || hasError.value)
/** Only when the field says its own error: inside a `FormField` that one links the message. */
const described = computed(() => (hasError.value ? { 'aria-describedby': messageId } : {}))

/** What the currency button offers, the same in both shapes of the field. */
const choice = computed(() => ({
  size: props.size,
  currencies: props.currencies,
  preferred: props.preferred,
  kinds: props.kinds,
  fixed: props.fixed,
  unavailable: props.unavailable,
}))

const pad = ref<{ press: (key: PadKey) => void } | null>(null)
defineExpose({ press: (key: PadKey) => pad.value?.press(key) })
</script>

<template>
  <KeypadAmount
    v-if="props.keypad && props.size !== 'sm'"
    :id="props.id"
    ref="pad"
    v-model="amount"
    :size="props.size"
    :invalid="red"
    :aria-label="props.ariaLabel"
    :placeholder="props.placeholder ?? '0'"
    v-bind="{ ...$attrs, ...described }"
    data-money-input
  >
    <template v-if="$slots.prefix" #prefix><slot name="prefix" /></template>
    <template #suffix>
      <MoneyCurrency v-model="currency" v-bind="choice" />
    </template>
  </KeypadAmount>
  <AmountInput
    v-else
    :id="props.id"
    v-model="amount"
    :size="props.size"
    :decimals="props.decimals"
    :calculator="props.calculator"
    :placeholder="props.placeholder ?? '0'"
    :aria-label="props.ariaLabel"
    :aria-invalid="red || undefined"
    v-bind="{ ...$attrs, ...described }"
    :class="red && 'border-destructive'"
    data-money-input
  >
    <template v-if="$slots.prefix" #prefix><slot name="prefix" /></template>
    <template #suffix>
      <MoneyCurrency v-model="currency" v-bind="choice" />
    </template>
  </AmountInput>
  <FieldError v-if="hasError" :id="messageId" class="text-xs" data-money-error>
    <slot name="error">{{ props.error }}</slot>
  </FieldError>
</template>
