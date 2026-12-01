<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { Trash2 } from 'lucide-vue-next'

import { FormField } from '@/shared/ui/form-field'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { ConfirmButton } from '@/shared/ui/confirm-button'
import { OptionPicker } from '@/shared/ui/option-picker'
import { SyncChangedBanner } from '@/shared/ui/sync-changed-banner'
import { required, useEditBase, useFormValidation } from '@/shared/lib/form'
import { call } from '@/shared/api/ipc'
import { PLANNING_KEYS } from '@/shared/lib/planning'
import { formatDayMonth, formatWeekday } from '@/shared/lib/format'

import { REPEAT_UNITS } from './reminder-edit.constants'
import type { ReminderDialogProps } from './reminder-edit.types'
import {
  type ReminderFields,
  dueAtOfFields,
  fieldsOfReminder,
  reminderBaseOf,
  reminderInputOfFields,
} from './lib/reminder-fields'
import { QUICK_DUES, type QuickDue, WHEN_PRESETS, type WhenPreset, quickDue } from './lib/when-presets'
import { ReminderPayField } from './ui/reminder-pay-field'
import { ReminderWhenRow } from './ui/reminder-when-row'

const props = withDefaults(defineProps<ReminderDialogProps>(), { reminder: null })
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const queryClient = useQueryClient()

const text = ref('')
/** `YYYY-MM-DD` and `HH:MM`, local: two fields read better than one date-time picker. */
const date = ref('')
const time = ref('09:00')
const preset = ref<WhenPreset>('once')
/** `Other interval`: every `every` `unit`s. */
const unit = ref<RepeatUnit>('month')
const every = ref('1')
const pay = ref<ReminderPay | null>(null)

/** Writes fields into the form; `Refresh` and opening both go through it. */
function load(fields: ReminderFields) {
  text.value = fields.text
  date.value = fields.date
  time.value = fields.time
  preset.value = fields.preset
  unit.value = fields.unit
  every.value = fields.every
  pay.value = fields.pay
}
const currentFields = (): ReminderFields => ({
  text: text.value,
  date: date.value,
  time: time.value,
  preset: preset.value,
  unit: unit.value,
  every: every.value,
  pay: pay.value,
})

watch(open, (isOpen) => {
  if (isOpen) load(fieldsOfReminder(props.reminder))
}, { immediate: true })

/** The reminder as the sync keeps it now (`['reminders']` is re-read after `vault-synced`); the prop may be a stale copy. */
const reminders = useQuery({ queryKey: ['reminders'], queryFn: () => call<Reminder[]>('list_reminders'), enabled: open })
const edit = useEditBase({
  open,
  entity: () => props.reminder,
  live: () => (props.reminder ? reminders.data.value?.find((entry) => entry.id === props.reminder?.id) : undefined),
  model: (entity: Reminder) => fieldsOfReminder(entity),
})
function refreshFromOtherDevice() {
  edit.refresh(currentFields, load)
}

function pickQuick(kind: QuickDue) {
  const due = quickDue(kind)
  date.value = due.date
  time.value = due.time
}

const dueAt = computed(() => dueAtOfFields({ date: date.value, time: time.value }))

/** `Every 10th`, `Every week · Fri`: the day comes from the date. */
function presetLabel(entry: WhenPreset) {
  const day = date.value ? new Date(`${date.value}T12:00`) : null
  if (!day || Number.isNaN(day.getTime())) return t(`reminder.when.${entry}`, { day: '', date: '' })
  return t(`reminder.when.${entry}`, { day: day.getDate(), weekday: formatWeekday(day), date: formatDayMonth(date.value) })
}

const presetOptions = computed(() =>
  WHEN_PRESETS.map((entry) => ({ value: entry, label: entry === 'once' ? t('reminder.sheet.noRepeat') : presetLabel(entry) })),
)
const unitOptions = computed(() => REPEAT_UNITS.map((entry) => ({ value: entry, label: t(`reminder.unit.${entry}`, Number(every.value) || 1) })))

const form = useFormValidation(
  () => ({
    text: required(text.value),
    date: required(date.value) ?? (dueAt.value ? null : t('validation.date')),
    time: required(time.value),
  }),
  { resetOn: open },
)

const refresh = () => {
  for (const queryKey of PLANNING_KEYS) void queryClient.invalidateQueries({ queryKey })
}
/** Done and delete live here: the list's row only opens the reminder (board 1030089). */
const setDone = useMutation({
  mutationFn: (reminder: Reminder) => call<Reminder>('set_reminder_done', { id: reminder.id, done: !reminder.done }),
  onSuccess: () => {
    refresh()
    open.value = false
  },
  meta: {
    error: 'reminder.saveFailed',
    success: (_data, reminder) => ((reminder as Reminder).done ? t('reminder.reopened') : t('reminder.done')),
  },
})
/** «Закончить серию»: a repeating reminder stops for good instead of moving to its next date. */
const finishSeries = useMutation({
  mutationFn: (reminder: Reminder) => call<Reminder>('finish_reminder_series', { id: reminder.id }),
  onSuccess: () => {
    refresh()
    open.value = false
  },
  meta: { error: 'reminder.saveFailed', success: 'reminder.seriesFinished' },
})
const remove = useMutation({
  mutationFn: (id: string) => call('delete_reminder', { id }),
  onSuccess: () => {
    refresh()
    open.value = false
  },
  meta: { error: 'reminder.deleteFailed', success: 'reminder.deleted' },
})

const save = useMutation({
  mutationFn: () => {
    const input = reminderInputOfFields(currentFields())
    return props.reminder
      ? call<Reminder>('update_reminder', {
          input: { id: props.reminder.id, reminder: input, base: edit.base.value && reminderBaseOf(edit.base.value) },
        })
      : call<Reminder>('create_reminder', { input })
  },
  onSuccess: () => {
    refresh()
    open.value = false
  },
  meta: { error: 'reminder.saveFailed', success: () => props.reminder ? t('reminder.saved') : t('reminder.created') },
})
</script>

<template>
  <Dialog overlay="reminder" v-model:open="open" plain size="sheet" :title="t('reminder.sheet.title')">
    <form id="reminder-form" class="grid" data-reminder-form @submit.prevent="form.submit(save.mutate, $event)">
      <SyncChangedBanner v-if="edit.changedElsewhere.value" class="mb-3" @refresh="refreshFromOtherDevice" />
      <FormField for="reminder-text" :label="t('reminder.sheet.about')" required :error="form.error('text')" class="pb-1">
        <Input id="reminder-text" v-model="text" class="h-12 text-base" />
      </FormField>
      <FormField :error="form.error('date') ?? form.error('time')">
        <ReminderWhenRow v-model:date="date" v-model:time="time" :invalid="Boolean(form.error('date') ?? form.error('time'))" />
      </FormField>
      <OptionPicker
        v-model="preset"
        variant="row"
        class="border-b border-border"
        :label="t('reminder.sheet.repeat')"
        :title="t('reminder.sheet.repeat')"
        :options="presetOptions"
        data-tour="reminder-repeat"
      />
      <div v-if="preset === 'custom'" class="flex items-center gap-2 border-b border-border py-2">
        <span class="shrink-0 text-sm text-muted-foreground">{{ t('reminder.every') }}</span>
        <Input v-model="every" type="text" inputmode="numeric" class="w-16" :aria-label="t('reminder.everyCount')" />
        <OptionPicker id="reminder-unit" v-model="unit" class="flex-1" :title="t('reminder.repeat')" :options="unitOptions" />
      </div>
      <ReminderPayField v-model="pay" rows />
      <div class="flex flex-wrap gap-2 pt-3" data-reminder-quick>
        <Button v-for="kind in QUICK_DUES" :key="kind" type="button" variant="outline" size="sm" class="rounded-full" @click="pickQuick(kind)">
          {{ t(`reminder.sheet.quick.${kind}`) }}
        </Button>
      </div>
      <p v-if="props.reminder?.source" class="pt-2 text-xs text-muted-foreground">{{ t('reminder.autoEditHint') }}</p>
      <Button type="submit" class="mt-3 h-11 w-full text-base" :loading="save.isPending.value" data-reminder-save>{{ t('actions.save') }}</Button>
      <div v-if="props.reminder" class="flex flex-wrap items-center justify-center gap-2 pt-2">
        <Button type="button" variant="outline" :disabled="setDone.isPending.value" data-reminder-done @click="setDone.mutate(props.reminder)">
          {{ props.reminder.done ? t('reminder.reopen') : t('reminder.done') }}
        </Button>
        <Button
          v-if="props.reminder.repeat && !props.reminder.done"
          type="button"
          variant="outline"
          :disabled="finishSeries.isPending.value"
          data-reminder-finish-series
          data-tour="reminder-finish-series"
          @click="finishSeries.mutate(props.reminder)"
        >
          {{ t('reminder.finishSeries') }}
        </Button>
        <ConfirmButton
          show-label
          :label="t('reminder.delete')"
          :confirm-label="t('actions.confirmDelete')"
          :disabled="remove.isPending.value"
          @confirm="remove.mutate(props.reminder.id)"
        >
          <Trash2 class="size-4" />
        </ConfirmButton>
      </div>
    </form>
  </Dialog>
</template>
