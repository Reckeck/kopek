<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { MoneyInput } from '@/entities/currency'
import { required, useFormValidation } from '@/shared/lib/form'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'

import { useOsagoSet } from '../model/use-vehicle-log'

/** «ОСАГО» of «Скоро» (board «Account — Vehicle»): what it costs and the day it ends; the reminder reads the day. */
const props = defineProps<{ store: Store }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const amount = ref('')
const currency = ref('RUB')
const validTo = ref('')
watch(
  open,
  (isOpen) => {
    if (!isOpen) return
    const car = props.store.property?.car
    amount.value = car?.osago?.amount ?? ''
    currency.value = (car?.osago?.currency || props.store.property?.currency || 'RUB').toUpperCase()
    validTo.value = car?.osago?.valid_to ?? car?.osago_until ?? ''
  },
  { immediate: true },
)
const form = useFormValidation(() => ({ validTo: required(validTo.value) }), { resetOn: open })
const save = useOsagoSet()
const submit = () =>
  save.mutate(
    {
      store: props.store,
      osago: { amount: amount.value || undefined, currency: currency.value.toLowerCase(), valid_to: validTo.value },
    },
    { onSuccess: () => (open.value = false) },
  )
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="vehicle-osago"
    :title="t('vehicleLog.osago')"
    size="sm"
    form-id="vehicle-osago-form"
    :pending="save.isPending.value"
    @submit="form.submit(submit, $event)"
  >
    <div class="grid gap-4" data-vehicle-osago>
      <FormField for="vehicle-osago-amount" :label="t('vehicleLog.osagoPrice')">
        <MoneyInput id="vehicle-osago-amount" v-model:amount="amount" v-model:currency="currency" :kinds="['fiat']" />
      </FormField>
      <FormField for="vehicle-osago-to" :label="t('vehicleLog.osagoTo')" required :error="form.error('validTo')">
        <DateTimePicker id="vehicle-osago-to" v-model="validTo" required data-vehicle-osago-to />
      </FormField>
    </div>
  </FormDialog>
</template>
