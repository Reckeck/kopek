<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatChartSpan, spanOperations } from '@/shared/lib/chart-span'
import { activeLocale } from '@/shared/lib/locale'
import { useIsPhone } from '@/shared/lib/phone'
import { Card } from '@/shared/ui/card'
import { ChartSpanHead, ChartSpanLink } from '@/shared/ui/chart-span'
import { DetailPanel, DetailPanelScroll } from '@/shared/ui/detail-panel'
import { MonthCalendar } from '@/shared/ui/month-calendar'

import { useSpendingCalendar } from './model/use-spending-calendar'
import CalendarAhead from './ui/CalendarAhead.vue'
import DayPanel from './ui/DayPanel.vue'
import DayPreview from './ui/DayPreview.vue'
import HeatLegend from './ui/HeatLegend.vue'
import MetricSwitch from './ui/MetricSwitch.vue'

/**
 * The spending calendar (board 375046, reworked by the owner 27.11 on the shared month calendar): ‹ month ›, the
 * metric switch, the month's days filled by spending against the day's allowance, week totals and the month's total;
 * hover previews a day, a click opens it in the panel (`aside`: the page's column on the right of a wide window; under
 * the calendar otherwise), a drag across days picks a period with its sum and «Операции за период ›». «Впереди» follows
 * the calendar in the one reading column.
 */
const props = defineProps<{ filter?: TxFilter; aside?: string }>()
/** The chosen day's operations: the page puts its operations feed here (a widget imports no other widget). */
defineSlots<{ 'day-operations'?(scope: { date: string }): unknown }>()
const { t } = useI18n()
const phone = useIsPhone()
const view = useSpendingCalendar()
const { day, month, metric, span, calendar } = view

const spanSum = computed(() => {
  if (!span.value) return 0
  const range = span.value
  return (calendar.data.value?.days ?? []).filter((entry) => entry.date >= range.from && entry.date <= range.to).reduce((sum, entry) => sum + Number(entry.spent), 0)
})
const spanLabel = computed(() => (span.value ? formatChartSpan(span.value, activeLocale.value) : ''))
const spanRoute = computed(() => (span.value ? spanOperations(span.value, props.filter ? { ...props.filter, from: null, to: null } : {}) : null))
const countFormat = (value: number) => String(value)

function pick(date: string) {
  day.value = date === day.value ? null : date
}
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6" data-spending-calendar>
    <Card flush class="grid gap-3 p-4" data-tour="calendar-grid">
      <MonthCalendar
        v-model:month="month"
        v-model:span="span"
        :label="t('monthCalendar.spending')"
        :cells="view.cells.value"
        :selected="day"
        :today="view.today"
        :loading="calendar.isPending.value"
        :format="metric === 'count' ? countFormat : undefined"
        week-totals
        :week-currency="calendar.data.value?.currency"
        spans
        :total-label="t('monthCalendar.monthTotal')"
        @pick="pick"
      >
        <template #toolbar><MetricSwitch v-model="metric" /></template>
        <template #preview="{ date }"><DayPreview :date="date" :today="view.today" :month="calendar.data.value" /></template>
        <template #total="{ value }">
          <span v-if="metric === 'count' || value === null">{{ value ?? '—' }}</span>
          <Money v-else :amount="value" :currency="calendar.data.value?.currency" :decimals="0" :convert="false" signed />
        </template>
        <template #footer><HeatLegend :allowance="calendar.data.value?.allowance ?? null" :currency="calendar.data.value?.currency ?? ''" /></template>
      </MonthCalendar>
      <div v-if="span && spanRoute" class="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm" data-calendar-span>
        <ChartSpanHead :label="spanLabel" @clear="span = null">
          <Money :amount="-spanSum" :currency="calendar.data.value?.currency" :decimals="0" :convert="false" />
        </ChartSpanHead>
        <ChartSpanLink :to="spanRoute" />
      </div>
    </Card>

    <Teleport defer :to="`#${props.aside}`" :disabled="!props.aside || phone">
      <DetailPanel v-if="day" :content-key="day" @close="day = null">
        <DetailPanelScroll>
          <DayPanel
            :date="day"
            :today="view.today"
            :month="calendar.data.value"
            :day="view.shownDay.value"
          >
            <template #operations="{ date }"><slot name="day-operations" :date="date" /></template>
          </DayPanel>
        </DetailPanelScroll>
      </DetailPanel>
    </Teleport>
    <CalendarAhead v-if="view.ahead.value.length" :items="view.ahead.value" />
  </div>
</template>
