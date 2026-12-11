<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { hasOperator } from '@/shared/lib/amount-expr'
import { decimalMark } from '@/shared/lib/decimal-mark'
import { useIsPhone } from '@/shared/lib/phone'
import { AmountInput } from '@/shared/ui/amount-input'

import { applyPadKey, padAmount, spacedExpression, type PadKey } from '@/shared/lib/keypad-text'

/**
 * An amount of the quick form: the hero (a phone), the bold box of board 533527 (a desktop) or the
 * right half of an exchange box (`inline`). On a desktop it is the typing field with its inline
 * expression (`1200+350*2`); on a phone the form's keypad types into it through the exposed `press`, and
 * `inputmode="none"` keeps the system keyboard from covering half the sheet. The field stays editable (not
 * `readonly`): a hardware keyboard — a tablet's, a desktop window in phone width — still types into it.
 */
const props = withDefaults(
  defineProps<{ id?: string; invalid?: boolean; ariaLabel?: string; placeholder?: string; size?: 'default' | 'hero' | 'box' | 'inline' }>(),
  { id: undefined, ariaLabel: undefined, placeholder: '0', size: 'hero' },
)
const model = defineModel<string>({ required: true })
const phone = useIsPhone()

/** What the keypad has typed so far (`1200+35`); the model holds its value. */
const typed = ref(model.value)
watch(model, (value) => {
  // Cleared or filled from outside (a series' next operation, a prefill, the desktop keyboard).
  if (padAmount(typed.value) !== value) typed.value = value
})

function press(key: PadKey) {
  typed.value = applyPadKey(typed.value, key)
  const amount = padAmount(typed.value)
  if (amount !== null) model.value = amount
}
defineExpose({ press })

/** `1200+150` as the board writes it: `1 200 + 150`. */
const expression = computed(() => (hasOperator(typed.value) ? spacedExpression(typed.value, decimalMark()) : ''))
</script>

<template>
  <div class="grid min-w-0 gap-1">
    <!-- The expression over the hero, its result in the field (board 463195): «1 200 + 150 =» above «1 350». -->
    <p v-if="phone && expression" class="text-center text-sm tabular-nums text-muted-foreground" data-quick-expr>{{ expression }} =</p>
    <AmountInput
      :id="props.id"
      v-model="model"
      :size="props.size"
      :calculator="false"
      :placeholder="props.placeholder"
      :aria-label="props.ariaLabel"
      :aria-invalid="props.invalid || undefined"
      :class="props.invalid && props.size !== 'inline' && 'border-destructive'"
      :inputmode="phone ? 'none' : 'decimal'"
      data-quick-amount
    >
      <template v-if="$slots.prefix" #prefix><slot name="prefix" /></template>
    <template v-if="$slots.suffix" #suffix><slot name="suffix" /></template>
    </AmountInput>
  </div>
</template>
