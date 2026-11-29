<script setup lang="ts">
import { computed, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money, MoneyInput } from '@/entities/currency'
import { interestMonth } from '@/entities/store'
import { formatMonthKey } from '@/shared/lib/format'
import { positiveAmount, useFormValidation } from '@/shared/lib/form'
import { Button } from '@/shared/ui/button'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'

import { useInterestCheck, useLastInterest } from '../model/use-interest-check'
import type { InterestCheckDialogProps } from './interest-check-dialog.types'

/**
 * Q110 «Проценты по «Подушка» за ноябрь: 1 234,56 ₽ — верно?»: «Верно» marks the booked interest checked,
 * «Исправить» opens the sum (prefilled with the booked one) and the bank's real sum replaces it in the same operation.
 */
const props = defineProps<InterestCheckDialogProps>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()

const report = useLastInterest(toRef(() => props.storeId))
const last = computed(() => report.data.value?.last_interest ?? null)
const booked = computed(() => last.value?.amount ?? '0')
const code = computed(() => report.data.value?.currency ?? '')
const fixing = ref(false)
const amount = ref('')
const currency = ref('')
watch([open, last], ([isOpen], [wasOpen]) => {
  if (!isOpen) return
  if (!wasOpen) fixing.value = false
  if (fixing.value) return
  amount.value = booked.value
  currency.value = code.value.toUpperCase()
})
const month = computed(() => (last.value ? formatMonthKey(interestMonth(last.value.timestamp), { month: 'long' }) : ''))
const form = useFormValidation(() => ({ amount: fixing.value ? positiveAmount(amount.value) : undefined }), { resetOn: open })
const answer = useInterestCheck(() => (open.value = false))

function submit(event?: Event) {
  if (!fixing.value) {
    answer.mutate({ storeId: props.storeId, amount: booked.value, confirmed: true, before: booked.value })
    return
  }
  form.submit(() => answer.mutate({ storeId: props.storeId, amount: amount.value, confirmed: true, before: booked.value }), event)
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="interest-check"
    :title="t('interestCheck.title')"
    size="sm"
    form-id="interest-check-form"
    :submit-label="fixing ? t('actions.save') : t('interestCheck.right')"
    :pending="answer.isPending.value"
    @submit="submit"
  >
    <i18n-t v-if="last" keypath="interestCheck.question" tag="p" class="text-body" data-interest-question>
      <template #name>{{ props.name }}</template>
      <template #month>{{ month }}</template>
      <template #amount><Money :amount="booked" :currency="code" class="font-medium" /></template>
    </i18n-t>
    <FormField v-if="fixing" for="interest-check-amount" :label="t('interestCheck.real')" required :error="form.error('amount')">
      <MoneyInput
        id="interest-check-amount"
        v-model:amount="amount"
        v-model:currency="currency"
        :currencies="[currency]"
        fixed
        :invalid="Boolean(form.error('amount'))"
      />
    </FormField>
    <template v-if="!fixing" #footer-end>
      <Button type="button" variant="outline" data-interest-fix @click="fixing = true">{{ t('interestCheck.fix') }}</Button>
    </template>
  </FormDialog>
</template>
