<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { formatDayMonth } from '@/shared/lib/format'
import { localDate } from '@/shared/lib/planning'
import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { Button } from '@/shared/ui/button'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormField } from '@/shared/ui/form-field'
import { TimeInput } from '@/shared/ui/time-input'

/** «Когда · Завтра, 10:00» (board 483316): the reminder's date and time in a row; both are set in its panel. */
const props = defineProps<{ invalid?: boolean }>()
const date = defineModel<string>('date', { required: true })
const time = defineModel<string>('time', { required: true })
const { t } = useI18n()
const open = ref(false)

const shown = computed(() => {
  if (!date.value) return t('reminder.sheet.pick')
  const today = localDate(new Date())
  const tomorrow = localDate(new Date(Date.now() + 86_400_000))
  const day = date.value === today ? t('reminder.sheet.today') : date.value === tomorrow ? t('reminder.sheet.tomorrow') : formatDayMonth(date.value)
  return time.value ? `${day}, ${time.value}` : day
})
</script>

<template>
  <AdaptivePanel v-model:open="open" :title="t('reminder.sheet.when')" overlay="reminder-when" width="sm:w-80" align="end" show-title>
    <template #trigger>
      <Button
        type="button"
        variant="ghost"
        class="h-auto w-full justify-between gap-3 rounded-none border-b border-border px-0 py-3 font-normal hover:bg-transparent
          active:bg-transparent data-[state=open]:bg-transparent"
        :aria-invalid="props.invalid || undefined"
        data-reminder-when
      >
        <span class="shrink-0 text-body text-muted-foreground">{{ t('reminder.sheet.when') }}</span>
        <span class="ml-auto min-w-0 truncate text-right text-body font-medium" :class="props.invalid && 'text-destructive'">{{ shown }}</span>
        <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
      </Button>
    </template>
    <div class="grid gap-3">
      <FormField for="reminder-date" :label="t('reminder.date')"><DateTimePicker id="reminder-date" v-model="date" /></FormField>
      <FormField for="reminder-time" :label="t('reminder.time')"><TimeInput id="reminder-time" v-model="time" /></FormField>
      <Button type="button" @click="open = false">{{ t('rule.done') }}</Button>
    </div>
  </AdaptivePanel>
</template>
