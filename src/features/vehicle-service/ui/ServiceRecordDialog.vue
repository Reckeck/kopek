<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { MoneyInput } from '@/entities/currency'
import { StoreNodeSelect } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { required, useFormValidation } from '@/shared/lib/form'
import { localDate } from '@/shared/lib/planning'
import { isEngineWallet } from '@/shared/lib/store-engine'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { SwitchRow } from '@/shared/ui/switch-row'

import { kmError } from '../lib/mileage'
import { useServiceRecord } from '../model/use-vehicle-log'

/**
 * «Обслуживание» (board «Vehicle service»): the price, what was done, the mileage, the account it was paid from, the
 * day and «Напомнить о следующем»; «Записать» books the payment linked to the car and adds the log line (ADR 09).
 */
const props = defineProps<{ store: Store }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const tree = useStoreTree()
const nodes = computed(() =>
  flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived && !isEngineWallet(node.store) && node.store.kind !== 'property'),
)
const amount = ref('')
const currency = ref('RUB')
const work = ref('')
const km = ref('')
const payFrom = ref('')
const date = ref('')
const remind = ref(true)
watch(
  open,
  (isOpen) => {
    if (!isOpen) return
    amount.value = ''
    currency.value = (props.store.property?.currency || 'RUB').toUpperCase()
    work.value = ''
    km.value = String(props.store.property?.car?.mileage_km ?? '')
    payFrom.value = ''
    date.value = localDate(new Date())
    remind.value = true
  },
  { immediate: true },
)
const form = useFormValidation(
  () => ({ work: required(work.value), date: required(date.value), km: kmError(km.value) }),
  { resetOn: open },
)
const save = useServiceRecord()
function submit() {
  save.mutate(
    {
      store: props.store,
      date: date.value,
      km: km.value.trim() ? Number(km.value.trim()) : null,
      amount: amount.value,
      currency: currency.value,
      work: work.value.trim(),
      payFrom: payFrom.value,
      remind: remind.value,
    },
    { onSuccess: () => (open.value = false) },
  )
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="vehicle-service-record"
    :title="t('vehicleLog.recordTitle')"
    form-id="vehicle-service-record-form"
    :submit-label="t('vehicleLog.record')"
    :pending="save.isPending.value"
    @submit="form.submit(submit, $event)"
  >
    <div class="grid gap-4" data-vehicle-record>
      <FormField for="vehicle-record-amount" :label="t('vehicleLog.amount')">
        <MoneyInput id="vehicle-record-amount" v-model:amount="amount" v-model:currency="currency" :kinds="['fiat']" data-vehicle-record-amount />
      </FormField>
      <FormField for="vehicle-record-work" :label="t('vehicleLog.work')" required :error="form.error('work')">
        <Input id="vehicle-record-work" v-model="work" :placeholder="t('vehicleLog.workPlaceholder')" data-vehicle-record-work />
      </FormField>
      <FormField for="vehicle-record-km" :label="t('car.mileage')" :error="form.error('km')">
        <Input id="vehicle-record-km" v-model="km" inputmode="numeric" data-vehicle-record-km />
      </FormField>
      <FormField for="vehicle-record-store" :label="t('vehicleLog.payFrom')" :hint="t('vehicleLog.payFromHint')">
        <StoreNodeSelect id="vehicle-record-store" v-model="payFrom" :nodes="nodes" :empty-label="t('vehicleLog.paidElsewhere')" />
      </FormField>
      <FormField for="vehicle-record-date" :label="t('car.serviceDate')" required :error="form.error('date')">
        <DateTimePicker id="vehicle-record-date" v-model="date" required />
      </FormField>
      <SwitchRow
        id="vehicle-record-remind"
        v-model="remind"
        plain
        :label="t('vehicleLog.remind')"
        :hint="t('vehicleLog.remindHint')"
        data-vehicle-record-remind
      />
    </div>
  </FormDialog>
</template>
