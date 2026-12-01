<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { nonNegativeAmount, useFormValidation } from '@/shared/lib/form'
import { formatDate } from '@/shared/lib/format'
import { AmountInput } from '@/shared/ui/amount-input'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { SwitchRow } from '@/shared/ui/switch-row'

import { useDepositReturnPreview, useReturnToDeposit } from '../model/use-return-to-deposit'

/**
 * «Вернуть на вклад» (v34-q6): the closing is called off and the money stays on the deposit. The interest it earned
 * while waiting is offered with its sum, off by default and editable to the bank's figure; nothing is booked unasked.
 */
const props = defineProps<{ expectedId: string }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const preview = useDepositReturnPreview(() => props.expectedId, open)
const data = computed(() => preview.data.value)

const offer = ref(false)
const interest = ref('')
watch(open, (isOpen) => {
  if (isOpen) offer.value = false
})
watch(data, (value) => {
  interest.value = value?.waiting_interest ?? ''
})

const form = useFormValidation(() => ({ interest: offer.value ? nonNegativeAmount(interest.value) : null }), {
  resetOn: open,
})
const back = useReturnToDeposit(() => {
  open.value = false
})
const submit = () =>
  back.mutate({
    expected_id: props.expectedId,
    ...(offer.value && Number(interest.value) > 0 ? { interest: interest.value } : {}),
  })
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="deposit-return"
    :title="t('depositReturn.title')"
    size="sm"
    form-id="deposit-return-form"
    :submit-label="t('depositReturn.submit')"
    :pending="back.isPending.value"
    @submit="form.submit(submit, $event)"
  >
    <div class="grid gap-4" data-deposit-return>
      <p class="text-sm text-muted-foreground">{{ t('depositReturn.body') }}</p>
      <template v-if="data && Number(data.waiting_interest) > 0">
        <SwitchRow
          id="deposit-return-offer"
          v-model="offer"
          plain
          :label="t('depositReturn.offer')"
          :hint="t('depositReturn.since', { date: formatDate(data.since) })"
          data-deposit-return-offer
        />
        <p v-if="!offer" class="text-sm" data-deposit-return-sum>
          <Money :amount="data.waiting_interest" :currency="data.asset.symbol" />
        </p>
        <FormField v-else for="deposit-return-interest" :label="t('depositReturn.interest')" :error="form.error('interest')">
          <AmountInput id="deposit-return-interest" v-model="interest" />
        </FormField>
      </template>
    </div>
  </FormDialog>
</template>
