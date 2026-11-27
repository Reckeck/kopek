<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { CalendarDays } from 'lucide-vue-next'

import { localDay, toLocalInput } from '@/shared/lib/datetime'
import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { DateTimePicker } from '@/shared/ui/date-time-picker'

/**
 * The day of a quick operation as chips (board 533529): «Сегодня» with the calendar, «Вчера» and
 * «Другая дата», which opens the date and time picker; the lit one is dark. Today and yesterday keep
 * the time of day the form holds. A phone has room for one chip (board 531451): the day it names
 * («Сегодня», «Вчера» or the date) opens the picker (board 463557). The model is the local
 * `YYYY-MM-DDTHH:mm`, blank meaning now.
 */
const props = defineProps<{ id?: string; invalid?: boolean }>()
const model = defineModel<string>({ default: '' })
const { t } = useI18n()
const phone = useIsPhone()

const DAY_MS = 86_400_000
const yesterday = () => localDay(new Date(Date.now() - DAY_MS))
const day = computed(() => (model.value ? model.value.slice(0, 10) : localDay()))
const which = computed(() => {
  if (day.value === localDay()) return 'today'
  return day.value === yesterday() ? 'yesterday' : 'other'
})
/** Only a day other than today and yesterday shows in the picker chip. */
const other = computed({
  get: () => (which.value === 'other' ? model.value : ''),
  set: (value: string | null) => {
    model.value = value ?? ''
  },
})

/** The phone's one chip: the whole moment, named by its day when that is today or yesterday. */
const moment = computed({
  get: () => model.value || toLocalInput(new Date().toISOString()),
  set: (value: string | null) => {
    model.value = value ?? ''
  },
})
const dayName = computed(() => (which.value === 'other' ? undefined : t(`quickAdd.${which.value}`)))

function pickDay(target: string) {
  const time = (model.value || toLocalInput(new Date().toISOString())).slice(11, 16)
  model.value = `${target}T${time}`
}

/** A lit chip is ink; the others are the sheet's own colour with a rule (board 533529). */
const chip = (lit: boolean) => `h-9 gap-1.5 rounded-full px-3 text-sm font-normal [&_svg]:size-4 ${lit ? '' : 'bg-card text-foreground'}`
</script>

<template>
  <DateTimePicker
    v-if="phone"
    :id="props.id"
    v-model="moment"
    chip
    required
    mode="datetime"
    :label="dayName"
    :invalid="props.invalid"
    class="bg-card text-foreground [&>svg]:text-foreground"
    data-date-chip="day"
  />
  <template v-else>
    <Button
      type="button"
      :class="chip(which === 'today')"
      :variant="which === 'today' ? 'default' : 'outline'"
      :aria-pressed="which === 'today'"
      data-date-chip="today"
      @click="pickDay(localDay())"
    >
      <CalendarDays aria-hidden="true" />{{ t('quickAdd.today') }}
    </Button>
    <Button
      type="button"
      :class="chip(which === 'yesterday')"
      :variant="which === 'yesterday' ? 'default' : 'outline'"
      :aria-pressed="which === 'yesterday'"
      data-date-chip="yesterday"
      @click="pickDay(yesterday())"
    >
      {{ t('quickAdd.yesterday') }}
    </Button>
    <DateTimePicker
      :id="props.id"
      v-model="other"
      chip
      mode="datetime"
      :placeholder="t('quickAdd.otherDate')"
      :invalid="props.invalid"
      :class="which === 'other' ? 'border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground' : 'bg-card text-foreground'"
    />
  </template>
</template>
