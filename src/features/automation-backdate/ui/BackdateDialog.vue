<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatDayMonth } from '@/shared/lib/format'
import { firstError, required, useFormValidation } from '@/shared/lib/form'
import { Button } from '@/shared/ui/button'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'

import {
  defaultAsOf,
  defaultFrom,
  defaultStart,
  hasNoSchedule,
  localInputToIso,
  refusalText,
  scheduleLine,
  toLocalInput,
} from '../lib/backdate'
import { useBackdateActions, useMissed, useRuleCard, useTakenDays } from '../model/use-backdate'

/**
 * «Задним числом…» (Q62, Q82; one action with «Догнать пропущенные» since Q88, 29.11): the chosen date is a start —
 * the earliest missed day when there are missed ones, else the 1st of last month. A repeat gets the question
 * «Записать?» for every day its schedule would have run from that date up to today — «Создать N напоминаний: 5 авг,
 * 5 сен…» — never one on the start day itself unless it is such a day; a day already run or asked is skipped. A rule
 * without a schedule (manual or trigger only) gets one question on the chosen day and time, and the dialog says so.
 * Nothing is booked until a question is answered. Above the list (Q86) the rule's schedule in the card's words, with
 * «Изменить расписание» — `editSchedule`, the host's «Изменить» — so a wrong month shows before anything is made.
 */
const props = defineProps<{ automationId: string; name: string; editSchedule?: () => void }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()

const fromDay = ref('')
const at = ref('')
/** The user picked «Начиная с» themselves: the missed days arriving later do not move it. */
let picked = false
const pick = (value: string | null) => {
  picked = true
  fromDay.value = value ?? ''
}
/** The missed days since the 1st two months ago (the card counts the same): the earliest one is the start. */
const probe = useMissed(() => (open.value ? props.automationId : null), localInputToIso(defaultFrom(new Date())))
watch(
  open,
  (shown) => {
    if (!shown) return
    picked = false
    at.value = defaultAsOf(new Date())
    fromDay.value = defaultStart(probe.data.value, new Date())
  },
  { immediate: true },
)
watch(
  () => probe.data.value,
  (list) => {
    if (open.value && !picked) fromDay.value = defaultStart(list, new Date())
  },
)
const now = computed(() => (open.value ? toLocalInput(new Date()) : ''))

const from = computed(() => localInputToIso(fromDay.value))
const missed = useMissed(() => (open.value ? props.automationId : null), from)
const manual = computed(() => hasNoSchedule(missed.error.value))
const occurrences = computed(() => (manual.value ? [] : (missed.data.value ?? [])))
const days = computed(() => occurrences.value.map((entry) => formatDayMonth(entry.date)).join(', '))
/** The days already run, asked or answered (Q109): not pickable in the calendar, listed as done under the missed ones. */
const takenFrom = computed(() => {
  const probeFrom = defaultFrom(new Date())
  return localInputToIso(fromDay.value && fromDay.value < probeFrom ? fromDay.value : probeFrom)
})
const taken = useTakenDays(() => (open.value && !manual.value ? props.automationId : null), takenFrom)
const takenDays = computed(() => (manual.value ? [] : (taken.data.value ?? [])))
const takenSince = computed(() =>
  takenDays.value
    .filter((day) => day >= fromDay.value)
    .map((day) => formatDayMonth(day))
    .join(', '),
)
const rule = useRuleCard(() => (open.value ? props.automationId : null))
const schedule = computed(() => {
  const card = rule.data.value?.id === props.automationId ? rule.data.value : null
  return card && !manual.value ? scheduleLine(card.schedule, card.workday, t) : null
})
function changeSchedule() {
  open.value = false
  props.editSchedule?.()
}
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
      <DateTimePicker
        id="backdate-from"
        :model-value="fromDay"
        mode="date"
        required
        :max="now.slice(0, 10)"
        :invalid="Boolean(fieldError)"
        :disabled-days="takenDays"
        :disabled-note="t('backdate.taken')"
        data-backdate-from
        @update:model-value="pick"
      />
    </FormField>
    <div v-if="schedule" class="flex flex-wrap items-center gap-x-2 text-sm" data-backdate-schedule>
      <span class="text-muted-foreground">{{ schedule }}</span>
      <Button v-if="props.editSchedule" variant="link" size="sm" class="h-auto px-0 text-sm" type="button" data-backdate-edit-schedule @click="changeSchedule">
        {{ t('backdate.editSchedule') }}
      </Button>
    </div>
    <!-- One line to read at a glance (owner, 30.11): the question and its days, no break between them. -->
    <p v-if="occurrences.length" class="text-sm" data-backdate-question>
      {{ t('backdate.createAsk', { count: occurrences.length }) }}
      <span class="text-muted-foreground" data-backdate-days>{{ days }}</span>
    </p>
    <p v-if="takenSince" class="text-sm text-muted-foreground" data-backdate-taken>{{ t('backdate.takenDays', { days: takenSince }) }}</p>
  </FormDialog>
</template>
