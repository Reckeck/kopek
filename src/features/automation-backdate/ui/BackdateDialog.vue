<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { firstError, required, useFormValidation } from '@/shared/lib/form'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'

import { defaultAsOf, localInputToIso, refusalText, toLocalInput } from '../lib/backdate'
import { useBackdateActions } from '../model/use-backdate'

/**
 * «Запустить задним числом…» (Q62, reworked 29.11): one question «Записать?» for the chosen past day and time, like
 * the one a live run asks — nothing is booked until it is answered (the amount of a repeat that differs is put in
 * there), then the operation gets that date. A day in the future or before the account was opened is refused under
 * the field.
 */
const props = defineProps<{ automationId: string; name: string }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()

const at = ref('')
watch(
  open,
  (shown) => {
    if (shown) at.value = defaultAsOf(new Date())
  },
  { immediate: true },
)
const now = computed(() => (open.value ? toLocalInput(new Date()) : ''))
const moment = computed(() => localInputToIso(at.value))
const future = computed(() => Boolean(moment.value && new Date(moment.value) > new Date()))

const { runOnce } = useBackdateActions()
const refusal = computed(() => refusalText(runOnce.error.value, t))
const form = useFormValidation(
  () => ({ at: firstError(required(at.value), future.value ? t('backdate.error.futureShort') : null) }),
  { resetOn: open },
)

function submit() {
  if (!moment.value) return
  runOnce.mutate({ id: props.automationId, at: moment.value }, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="automation-backdate"
    :title="t('backdate.title')"
    :description="t('backdate.lead', { name: props.name })"
    form-id="automation-backdate-form"
    :submit-label="t('backdate.submit')"
    :pending="runOnce.isPending.value"
    @submit="form.submit(submit, $event)"
  >
    <FormField for="backdate-at" :label="t('backdate.at')" required :error="form.error('at') ?? refusal ?? undefined">
      <DateTimePicker id="backdate-at" v-model="at" mode="datetime" required :max="now" :invalid="Boolean(form.error('at') ?? refusal)" data-backdate-at />
    </FormField>
  </FormDialog>
</template>
