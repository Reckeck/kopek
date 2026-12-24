<script setup lang="ts">
import { computed, ref } from 'vue'

import type { PadKey } from '@/shared/lib/keypad-text'
import { AccountRefPicker } from '../account-ref-picker'
import { MoneyInput } from '@/entities/currency'

/**
 * One side of an exchange (boards 462813, 460801): a rounded box with the wallet and a caption
 * under its name on the left, the amount and its currency on the right. The side being typed has a
 * dark ring, not a thicker border (rule 17). On a phone the owner's keypad types the active side
 * through the exposed `press`.
 */
const props = defineProps<{
  storeId: string
  amountId: string
  caption: string | ((balance: string) => string)
  /** The side's currency code; `codes` set means cash or an unbound bank account, which can switch it (Q98). */
  currency: string
  codes?: string[]
  label: string
  active: boolean
  storeInvalid?: boolean
  amountInvalid?: boolean
  /** The receiving side's date (Q106): deposits closed for top-ups by then are disabled. */
  topupOn?: string | null
}>()
const emit = defineEmits<{ activate: [] }>()
const wallet = defineModel<string>('wallet', { default: '' })
const amount = defineModel<string>('amount', { default: '' })
const code = defineModel<string>('code', { default: '' })

const field = ref<InstanceType<typeof MoneyInput> | null>(null)
/** The side's currency: what it is written in, or the code picked on its button. */
const shown = computed({
  get: () => (props.codes ? code.value : props.currency),
  set: (next: string) => {
    if (props.codes) code.value = next
  },
})
defineExpose({ press: (key: PadKey) => field.value?.press(key) })
</script>

<template>
  <div
    class="flex min-h-16 items-center gap-2 rounded-xl border px-2 transition-shadow"
    :class="[props.active ? 'border-foreground ring-1 ring-foreground' : 'border-border', props.amountInvalid && 'border-destructive']"
    data-exchange-side
    :data-active="props.active || undefined"
    @focusin="emit('activate')"
    @pointerdown="emit('activate')"
  >
    <AccountRefPicker
      :id="props.storeId"
      v-model="wallet"
      variant="inline"
      :caption="props.caption"
      :invalid="props.storeInvalid"
      :topup-on="props.topupOn"
      class="min-w-0 max-w-[45%] shrink"
    />
    <MoneyInput
      :id="props.amountId"
      ref="field"
      v-model:amount="amount"
      v-model:currency="shown"
      keypad
      size="inline"
      class="min-w-0 flex-1 basis-[55%]"
      :fixed="!props.codes"
      :preferred="props.codes"
      :invalid="props.amountInvalid"
      :aria-label="props.label"
    />
  </div>
</template>
