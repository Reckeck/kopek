<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatWeekday } from '@/shared/lib/format'
import { DayOfMonthPicker } from '@/shared/ui/day-of-month-picker'
import { FormField } from '@/shared/ui/form-field'
import { Label } from '@/shared/ui/label'
import { OptionPicker, type PickerOption } from '@/shared/ui/option-picker'

/**
 * «Повтор» and «День» of «Регулярный» (Q116) as two of the form's rows: every month on a day (`DayOfMonthPicker`) or every
 * week on a weekday. The model is the repeat form's `when` (`m<day>` / `w<weekday>`); a quarter or «every N days» stays.
 */
const when = defineModel<string>({ required: true })
const props = defineProps<{ error?: string | null }>()
const { t } = useI18n()
const period = computed({
  get: () => (when.value.startsWith('w') ? 'w' : 'm'),
  set: (value: string) => {
    if (value !== period.value) when.value = value === 'w' ? 'w0' : 'm1'
  },
})
const periods = computed<PickerOption[]>(() => ['m', 'w'].map((value) => ({ value, label: t(`automationGoals.regular.period.${value}`) })))
/** 1 January 2024 is a Monday: the core's weekday 0. */
const weekdays = computed<PickerOption[]>(() =>
  [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ value: String(weekday), label: formatWeekday(new Date(2024, 0, 1 + weekday), 'long') })),
)
const day = computed({
  get: () => (when.value.startsWith('m') ? Number(when.value.slice(1)) || null : null),
  set: (value: number | null) => (when.value = `m${value ?? 1}`),
})
const weekday = computed({ get: () => when.value.slice(1), set: (value: string) => (when.value = `w${value}`) })
</script>

<template>
  <OptionPicker v-model="period" variant="row" :label="t('automationGoals.regular.repeat')" :title="t('automationGoals.regular.repeat')" :options="periods" data-goal-period />
  <FormField :error="props.error ?? undefined" data-tour="goal-regular-when">
    <div v-if="period === 'm'" class="flex h-11 items-center justify-between gap-3" data-goal-day>
      <Label for="goal-regular-day" class="shrink-0 text-body font-normal text-muted-foreground">{{ t('automationGoals.regular.day') }}</Label>
      <DayOfMonthPicker id="goal-regular-day" v-model="day" :title="t('automationGoals.regular.day')" :invalid="Boolean(props.error)" />
    </div>
    <OptionPicker
      v-else
      v-model="weekday"
      variant="row"
      :label="t('automationGoals.regular.day')"
      :title="t('automationGoals.regular.day')"
      :options="weekdays"
      data-goal-weekday
    />
  </FormField>
</template>
