<script setup lang="ts">
import { ref } from 'vue'

import type { PadKey } from '@/shared/lib/keypad-text'
import { AmountInput } from '@/shared/ui/amount-input'
import { KeypadAmount } from '@/shared/ui/keypad-amount'

import QuickDiscountUnit from './QuickDiscountUnit.vue'

/**
 * A discount of «Что купили» (item-discount): typed as an amount or, after a tap on the unit at its right edge, in
 * percent of what it comes off. Beside the form's keypad (`keypad`) a phone types through the exposed `press`; elsewhere
 * with its own keyboard.
 */
const props = defineProps<{ id: string; label: string; code: string; invalid?: boolean; keypad?: boolean }>()
const amount = defineModel<string>('amount', { required: true })
const pct = defineModel<boolean>('pct', { required: true })
const field = ref<{ press: (key: PadKey) => void } | null>(null)
defineExpose({ press: (key: PadKey) => field.value?.press(key) })
</script>

<template>
  <KeypadAmount
    v-if="props.keypad"
    :id="props.id"
    ref="field"
    v-model="amount"
    size="default"
    :invalid="props.invalid"
    :aria-label="props.label"
    data-quick-discount
  >
    <template #suffix><QuickDiscountUnit v-model:pct="pct" :code="props.code" /></template>
  </KeypadAmount>
  <AmountInput
    v-else
    :id="props.id"
    v-model="amount"
    size="default"
    :calculator="false"
    placeholder="0"
    :aria-label="props.label"
    :aria-invalid="props.invalid || undefined"
    :class="props.invalid && 'border-destructive'"
    data-quick-discount
  >
    <template #suffix><QuickDiscountUnit v-model:pct="pct" :code="props.code" /></template>
  </AmountInput>
</template>
