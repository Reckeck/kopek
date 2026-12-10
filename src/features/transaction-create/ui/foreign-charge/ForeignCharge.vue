<script setup lang="ts">
import { computed, inject, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { MoneyInput, useReceiptRate } from '@/entities/currency'
import { formatQuantity } from '@/shared/lib/format'
import type { PadKey } from '@/shared/lib/keypad-text'
import { useIsPhone } from '@/shared/lib/phone'
import { Label } from '@/shared/ui/label'

import type { QuickFormState } from '../../lib/quick-form'
import { QUICK_FOREIGN } from '../../model/use-quick-foreign'

/**
 * «Списано» of a payment entered by its price in another currency (card-fx D2, D3): what left the account, in its asset
 * (the account's main one; an account that holds several changes it in the currency segment). It is proposed from the
 * market rate of the day and the card's fee; typing it makes it the statement's figure. One help line under it, always
 * of the same height (rule 17), says the one thing that matters now: the estimate with its rate and fee, the card's own
 * rate against the market once the charge is typed, that there is no rate, or what is wrong with the field. On a phone
 * the label is a prefix inside the field, so it stays when there is a value and the keypad below stays in view.
 */
const props = withDefaults(defineProps<{ error?: string; keypad?: boolean }>(), { error: undefined, keypad: true })
const emit = defineEmits<{ activate: [] }>()
const form = defineModel<QuickFormState>('form', { required: true })
const { t } = useI18n()
const phone = useIsPhone()
const foreign = inject(QUICK_FOREIGN)

const field = ref<InstanceType<typeof MoneyInput> | null>(null)
defineExpose({ press: (key: PadKey) => field.value?.press(key) })

function type(value: string) {
  form.value.charged = value
  form.value.chargedOwn = value.trim() !== ''
}
const currency = computed({
  get: () => foreign?.chargeCode.value ?? '',
  set: (code: string) => {
    if (foreign) foreign.chargeCode.value = code
  },
})
const typed = computed(() => form.value.chargedOwn && Number(form.value.charged) > 0)
const effective = useReceiptRate(() =>
  typed.value && form.value.amount && form.value.priceCode
    ? {
        paid: form.value.charged,
        symbol: currency.value,
        receiptAmount: form.value.amount,
        receiptCurrency: form.value.priceCode,
        at: form.value.timestamp,
      }
    : null,
)
const help = computed(() => {
  if (props.error) return props.error
  if (typed.value) return effective.value?.text ?? ''
  const rate = foreign?.rate.value
  if (!rate) return form.value.amount ? t('foreign.noRate') : ''
  const fee = Number(foreign?.feePercent.value ?? 0)
  const key = fee > 0 ? 'foreign.estimateRate' : 'foreign.estimateNoFee'
  return t(phone.value ? `${key}Short` : key, { rate: formatQuantity(rate, 2), fee: formatQuantity(fee, 2) })
})
</script>

<template>
  <div class="grid gap-1.5" data-tour="receipt-amount" data-foreign-charge @focusin="emit('activate')" @pointerdown="emit('activate')">
    <Label v-if="!phone" for="quick-charged" required>{{ t('foreign.charged') }}</Label>
    <MoneyInput
      id="quick-charged"
      ref="field"
      :amount="form.charged"
      v-model:currency="currency"
      :keypad="props.keypad"
      :calculator="false"
      :currencies="foreign?.chargeCodes.value"
            :invalid="Boolean(props.error)"
      :aria-label="t('foreign.charged')"
      :aria-describedby="'quick-charged-help'"
      @update:amount="type"
    >
      <template v-if="phone" #prefix>
        <span class="text-muted-foreground" data-foreign-prefix>{{ t('foreign.charged') }}<span class="ml-0.5 text-destructive" aria-hidden="true">*</span></span>
      </template>
    </MoneyInput>
    <p
      id="quick-charged-help"
      class="text-xs leading-4"
      :class="[phone ? 'min-h-4 truncate' : 'line-clamp-2 min-h-8', props.error ? 'text-destructive' : 'text-muted-foreground']"
      :role="props.error ? 'alert' : undefined"
      data-foreign-note
    >
      {{ help }}
    </p>
  </div>
</template>
