<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatDayMonth } from '@/shared/lib/format'
import { required, useFormValidation } from '@/shared/lib/form'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'

import { defaultFrom, localInputToIso, refusalText, toLocalInput } from '../lib/backdate'
import { useBackdateActions, useMissed } from '../model/use-backdate'

/**
 * «Догнать пропущенные» (Q62, reworked 29.11): a short confirm «Создать N напоминаний с <дата>?» — for every planned
 * day of a repeat from the chosen date up to today that never ran, the question «Записать?» a live run would ask,
 * dated that day. Nothing is booked until each is answered; a day already run or asked is never offered.
 */
const props = defineProps<{ automationId: string; name: string; start?: string }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()

const fromDay = ref('')
watch(
  open,
  (shown) => {
    if (shown) fromDay.value = props.start ?? defaultFrom(new Date())
  },
  { immediate: true },
)
const today = computed(() => (open.value ? toLocalInput(new Date()).slice(0, 10) : ''))

const from = computed(() => localInputToIso(fromDay.value))
const missed = useMissed(() => (open.value ? props.automationId : null), from)
const occurrences = computed(() => missed.data.value ?? [])
const days = computed(() => occurrences.value.map((entry) => formatDayMonth(entry.date)).join(', '))

const { catchUp } = useBackdateActions()
const refusal = computed(() => refusalText(missed.error.value ?? catchUp.error.value, t))
const form = useFormValidation<string>(
  () => ({
    from: required(fromDay.value) ?? (missed.isSuccess.value && !occurrences.value.length ? t('backdate.noneMissed') : null),
  }),
  { resetOn: open },
)

function submit() {
  if (refusal.value || !occurrences.value.length) return
  const ats = occurrences.value.map((entry) => entry.at)
  catchUp.mutate({ id: props.automationId, ats }, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="automation-catch-up"
    :title="t('backdate.catchUpTitle')"
    :description="t('backdate.catchUpLead', { name: props.name })"
    form-id="automation-catch-up-form"
    :submit-label="t('backdate.catchUpSubmit', { count: occurrences.length })"
    :pending="catchUp.isPending.value"
    @submit="form.submit(submit, $event)"
  >
    <FormField for="catch-up-from" :label="t('backdate.from')" required :error="form.error('from') ?? refusal ?? undefined">
      <DateTimePicker id="catch-up-from" v-model="fromDay" mode="date" required :max="today" :invalid="Boolean(form.error('from') ?? refusal)" data-catch-up-from />
    </FormField>
    <p v-if="occurrences.length" class="text-sm" data-catch-up-question>
      {{ t('backdate.catchUpAsk', { count: occurrences.length, date: formatDayMonth(fromDay) }) }}
    </p>
    <p v-if="occurrences.length" class="text-sm text-muted-foreground" data-catch-up-days>{{ days }}</p>
  </FormDialog>
</template>
