<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { ReminderPayField, ReminderWhenRow, WHEN_PRESETS, type WhenPreset } from '@/features/reminder-edit'
import { formatDayMonth, formatWeekday } from '@/shared/lib/format'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { OptionPicker, type PickerOption } from '@/shared/ui/option-picker'

import { useRemindGoal } from '../model/use-remind-goal'
import GoalShell from './GoalShell.vue'

/**
 * «Напомнить» (Q116): what about, when (date and time), how it repeats, and — if it is a payment — from which account and
 * on what. Saved as a reminder (`reminder-edit`'s mapping); the name is its text. «Другой интервал» stays the dialog's.
 */
const props = defineProps<{ automationId: string | null; account?: string | null }>()
const emit = defineEmits<{ saved: [id: string]; close: [] }>()
const { t } = useI18n()
const goal = useRemindGoal({ automationId: () => props.automationId, account: () => props.account }, (id) => emit('saved', id))
const fields = goal.fields
const presets = computed<PickerOption[]>(() => {
  const day = fields.value.date ? new Date(`${fields.value.date}T12:00`) : null
  const valid = day && !Number.isNaN(day.getTime())
  const said = (entry: WhenPreset) =>
    entry === 'once'
      ? t('reminder.sheet.noRepeat')
      : valid
        ? t(`reminder.when.${entry}`, { day: day.getDate(), weekday: formatWeekday(day), date: formatDayMonth(fields.value.date) })
        : t(`reminder.when.${entry}`, { day: '', weekday: '', date: '' })
  // A custom interval is kept when stored, not offered: «каждые N» is the dialog's.
  return WHEN_PRESETS.filter((entry) => entry !== 'custom' || fields.value.preset === 'custom').map((entry) => ({ value: entry, label: said(entry) }))
})
const preset = computed({ get: () => fields.value.preset, set: (value: string) => (fields.value.preset = value as WhenPreset) })
const text = computed({
  get: () => fields.value.text,
  set: (value: string) => (fields.value.text = value),
})
const summary = computed(() => presets.value.find((entry) => entry.value === fields.value.preset)?.label ?? '')
const removeIt = () => goal.removeIt(() => emit('close'))
defineExpose({ remove: removeIt })
</script>

<template>
  <GoalShell
    v-model:name="text"
    form-id="goal-remind"
    :summary="summary"
    :placeholder="t('automationGoals.remind.placeholder')"
    :saving="goal.save.isPending.value"
    :checkable="false"
    nameless
    data-goal="remind"
    @save="goal.submit"
  >
    <FormField for="goal-remind-text" :label="t('reminder.sheet.about')" required :error="goal.form.error('text')" data-tour="goal-remind-text">
      <Input id="goal-remind-text" v-model="text" :aria-invalid="Boolean(goal.form.error('text')) || undefined" data-goal-remind-text />
    </FormField>
    <div class="grid grid-cols-[minmax(0,1fr)] divide-y divide-border border-y border-border" data-goal-rows>
      <FormField :error="goal.form.error('date')">
        <ReminderWhenRow v-model:date="fields.date" v-model:time="fields.time" :invalid="Boolean(goal.form.error('date'))" />
      </FormField>
      <OptionPicker v-model="preset" variant="row" :label="t('reminder.sheet.repeat')" :title="t('reminder.sheet.repeat')" :options="presets" data-goal-repeat />
      <div><ReminderPayField v-model="fields.pay" rows /></div>
    </div>
  </GoalShell>
</template>
