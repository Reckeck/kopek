<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { parseDecimal } from '@/shared/lib/decimal'
import { decimalMark } from '@/shared/lib/decimal-mark'
import { positiveAmount, useFormValidation } from '@/shared/lib/form'
import { currencySymbol, formatMoney } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { PLANNING_KEYS } from '@/shared/lib/planning'
import { AmountKeypad } from '@/shared/ui/amount-keypad'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { KeypadAmount } from '@/shared/ui/keypad-amount'

/**
 * `Put aside` (boards 994333 desktop, 528269 phone): the bold amount (the hero and the keypad on a phone), what the
 * goal will hold after it, the keyboard hint on a desktop. The sum (goal currency) goes aside in the goal's wallet;
 * the core caps it at the wallet's free balance and answers with what was taken, so the toast names the real amount.
 */
const props = withDefaults(defineProps<{ goal: Goal; storeId: string; saved?: string | null }>(), { saved: null })
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const phone = useIsPhone()
const queryClient = useQueryClient()
const amount = ref('')
const field = ref<InstanceType<typeof KeypadAmount>>()
const form = useFormValidation<'amount'>(() => ({ amount: positiveAmount(amount.value) }), { resetOn: [open] })
watch(open, (isOpen) => {
  if (isOpen) amount.value = ''
})

// The hero and keypad sizes lose to the input's and button's own `text-sm` in `cn`, so they go on the inner element.
const HERO_DIGITS = '[&_input]:text-hero'
const KEYPAD_DIGITS = '[&_button]:h-12 [&_button]:text-keypad'

/** «После этого в цели будет 17 000 из 90 000 ₽» once a sum is typed. */
const after = computed(() => {
  const typed = Number(parseDecimal(amount.value) ?? 0)
  if (!(typed > 0) || props.saved === null) return null
  const money = (value: number | string) => formatMoney(String(value), { decimals: 0, currency: props.goal.currency })
  return t('goalCard.topUpAfter', { amount: money(Number(props.saved) + typed), target: money(props.goal.target_amount) })
})

const save = useMutation({
  mutationFn: () =>
    call<string>('fund_goal', { input: { goal_id: props.goal.id, store_id: props.storeId, amount: amount.value.trim() } }),
  onSuccess: () => {
    for (const queryKey of [...PLANNING_KEYS, ['envelopes']]) void queryClient.invalidateQueries({ queryKey })
    open.value = false
  },
  meta: { error: 'goalCard.topUpFailed', success: 'goalCard.topUpDone' },
})
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="goal-top-up"
    form-id="goal-top-up-form"
    :title="t('goalCard.topUpTitle', { name: props.goal.name })"
    :submit-label="t('goalCard.topUp')"
    :pending="save.isPending.value"
    @submit="form.submit(save.mutate, $event)"
  >
    <div class="grid gap-3">
      <FormField for="goal-top-up-amount" :error="form.error('amount')">
        <KeypadAmount
          id="goal-top-up-amount"
          ref="field"
          v-model="amount"
          :size="phone ? 'hero' : 'box'"
          :invalid="Boolean(form.error('amount'))"
          :aria-label="t('goalCard.topUpAmount', { currency: props.goal.currency.toUpperCase() })"
          :class="phone && HERO_DIGITS"
        >
          <template #suffix>{{ currencySymbol(props.goal.currency) }}</template>
        </KeypadAmount>
      </FormField>
      <!-- money: plain — two sums inside one sentence of the board («после этого в цели будет X из Y») -->
      <p v-if="after" class="text-center text-sm text-muted-foreground" data-goal-top-up-after>{{ after }}</p>
      <p v-if="!phone" class="text-xs text-muted-foreground">{{ t('goalCard.topUpKeys') }}</p>
      <AmountKeypad
        v-else
        :decimal-mark="decimalMark()"
        :class="KEYPAD_DIGITS"
        @digit="field?.press({ kind: 'digit', value: $event })"
        @decimal="field?.press({ kind: 'decimal' })"
        @backspace="field?.press({ kind: 'backspace' })"
        @operator="field?.press({ kind: 'operator', value: $event })"
      />
    </div>
  </FormDialog>
</template>
