<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { CALENDAR_METRICS, type CalendarMetric } from '../spending-calendar.lib'

/** What the calendar's cells count (owner, 27.11): траты · итог · операций. */
const metric = defineModel<CalendarMetric>({ required: true })
const { t } = useI18n()

function pick(value: unknown) {
  if (typeof value === 'string' && value) metric.value = value as CalendarMetric
}
</script>

<template>
  <ToggleGroup
    :model-value="metric"
    type="single"
    variant="segmented"
    size="sm"
    :spacing="1"
    :aria-label="t('monthCalendar.metric.label')"
    data-tour="calendar-metric"
    @update:model-value="pick"
  >
    <ToggleGroupItem v-for="item in CALENDAR_METRICS" :key="item" :value="item" class="px-3" :data-metric="item">{{ t(`monthCalendar.metric.${item}`) }}</ToggleGroupItem>
  </ToggleGroup>
</template>
