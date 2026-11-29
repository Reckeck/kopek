<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatDayMonth } from '@/shared/lib/format'
import { firstError, required, useFormValidation } from '@/shared/lib/form'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'

import { defaultAsOf, hasNoSchedule, localInputToIso, refusalText, toLocalInput } from '../lib/backdate'
import { useBackdateActions, useMissed } from '../model/use-backdate'

/**
 * «Запустить задним числом…» (Q62, reworked for Q82 29.11): the chosen date is a start. A repeat gets the question
 * «Записать?» for every day its schedule would have run from that date up to today — «Создать N напоминаний: 5 авг,
 * 5 сен…» — never one on the start day itself unless it is such a day; a day already run or asked is skipped. A rule
 * without a schedule (manual or trigger only) gets one question on the chosen day and time, and the dialog says so.
 * Nothing is booked until a question is answered.
 */
const props = defineProps<{ automationId: string; name: string }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()

const fromDay = ref('')
const at = ref('')
watch(
  open,
  (shown) => {
    if (!shown) return
    at.value = defaultAsOf(new Date())
    fromDay.value = at.value.slice(0, 10)
  },
  { immediate: true },
)
const now = computed(() => (open.value ? toLocalInput(new Date()) : ''))

const from = computed(() => localInputToIso(fromDay.value))
const missed = useMissed(() => (open.value ? props.automationId : null), from)
const manual = computed(() => hasNoSchedule(missed.error.value))
const occurrences = computed(() => (manual.value ? [] : (missed.data.value ?? [])))
const days = computed(() => occurrences.value.map((entry) => formatDayMonth(entry.date)).join(', '))
const moment = computed(() => localInputToIso(at.value))
const future = computed(() => Boolean(moment.value && new Date(moment.value) > new Date()))

const { runOnce, catchUp } = useBackdateActions()
const refusal = computed(() =>
  manual.value ? refusalText(runOnce.error.value, t) : refusalText(missed.error.value ?? catchUp.error.value, t),
)
const form = useFormValidation<string>(
  () =>
    manual.value
      ? { at: firstError(required(at.value), future.value ? t('backdate.error.futureShort') : null) }
      : {
          from: required(fromDay.value) ?? (missed.isSuccess.value && !occurrences.value.length ? t('backdate.noneMissed') : null),
        },
  { resetOn: open },
)
const fieldError = computed(() => form.error(manual.value ? 'at' : 'from') ?? refusal.value ?? undefined)
const close = { onSuccess: () => (open.value = false) }

function submit() {
  if (manual.value) {
    if (moment.value) runOnce.mutate({ id: props.automationId, at: moment.value }, close)
    return
  }
  if (refusal.value || !occurrences.value.length) return
  catchUp.mutate({ id: props.automationId, ats: occurrences.value.map((entry) => entry.at) }, close)
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="automation-backdate"
    :title="t('backdate.title')"
    :description="t(manual ? 'backdate.manualLead' : 'backdate.lead', { name: props.name })"
    form-id="automation-backdate-form"
    :submit-label="manual ? t('backdate.submit') : t('backdate.catchUpSubmit', { count: occurrences.length })"
    :pending="runOnce.isPending.value || catchUp.isPending.value"
    @submit="form.submit(submit, $event)"
  >
    <FormField v-if="manual" for="backdate-at" :label="t('backdate.at')" required :error="fieldError">
      <DateTimePicker id="backdate-at" v-model="at" mode="datetime" required :max="now" :invalid="Boolean(fieldError)" data-backdate-at />
    </FormField>
    <FormField v-else for="backdate-from" :label="t('backdate.from')" required :error="fieldError">
      <DateTimePicker id="backdate-from" v-model="fromDay" mode="date" required :max="now.slice(0, 10)" :invalid="Boolean(fieldError)" data-backdate-from />
    </FormField>
    <p v-if="occurrences.length" class="text-sm" data-backdate-question>
      {{ t('backdate.createAsk', { count: occurrences.length }) }}
    </p>
    <p v-if="occurrences.length" class="text-sm text-muted-foreground" data-backdate-days>{{ days }}</p>
  </FormDialog>
</template>
