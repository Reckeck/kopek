<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { useQueryPatch } from '@/shared/lib/query-patch'
import { currentMonth, shiftMonth } from '@/shared/lib/period'
import { useIsPhone } from '@/shared/lib/phone'
import { DetailPanel } from '@/shared/ui/detail-panel'
import { MonthCalendar } from '@/shared/ui/month-calendar'
import { SectionState } from '@/shared/ui/section-state'

import { MONTHS_AHEAD, chosenDay, itemsAfter, itemsOn, paymentCells, shownMonth } from '../../lib/payments-calendar'
import { useMonthAhead } from '../../model/use-month-ahead'
import { useTaxDays, withTaxCells } from '../../model/use-tax-days'
import MonthAheadCard from '../MonthAheadCard.vue'
import PaymentsList from './PaymentsList.vue'
import TaxDeadlinesList from './TaxDeadlinesList.vue'

/**
 * «Календарь платежей» (boards 478478, 1032584; one reading column, owner 27.11): what the regular payments still move
 * in the month, the shared month calendar with each day's planned sum (‹ month › steps up to a year ahead, `?month=`),
 * then «Дальше»; an entrepreneur's tax deadlines join the days and «Дальше · налоги» (T135). A day (`?day=`) opens
 * its items in the panel on the right (under the calendar on a phone).
 */
const { t } = useI18n()
const route = useRoute()
const patch = useQueryPatch()
const phone = useIsPhone()
const current = currentMonth()
const month = computed({
  get: () => shownMonth(route.query.month, current),
  set: (value: string) => patch({ month: value === current ? undefined : value, day: undefined }),
})
const view = useMonthAhead(month)
const { calendar } = view

const day = computed(() => chosenDay(route.query.day, month.value))
const items = computed(() => view.upcoming.value)
const taxes = useTaxDays()
const cells = computed(() => withTaxCells(paymentCells(items.value), taxes.lines.value))
const onDay = computed(() => (day.value ? itemsOn(items.value, day.value) : []))
const later = computed(() => itemsAfter(items.value, day.value ?? view.today))

function pick(date: string) {
  patch({ day: date === day.value ? undefined : date })
}
function close() {
  patch({ day: undefined })
}
</script>

<template>
  <div :class="['grid items-start gap-4 lg:gap-6', day && !phone ? 'grid-cols-[minmax(0,1fr)_minmax(0,25rem)]' : 'grid-cols-[minmax(0,1fr)]']">
    <div class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <MonthAheadCard :view="view" counts="plain" data-tour="payments-month">
        <MonthCalendar
          v-model:month="month"
          class="pt-4"
          :label="t('paymentsCalendar.title')"
          :cells="cells"
          :selected="day"
          :today="view.today"
          :min="current"
          :max="shiftMonth(current, MONTHS_AHEAD)"
          :loading="calendar.isPending.value"
          total-planned
          week-totals
          :week-currency="view.currency.value"
          :total-label="t('monthCalendar.monthTotal')"
          @pick="pick"
        >
          <template #total="{ value }">
            <Money v-if="value !== null" :amount="value" :currency="view.currency.value" :decimals="0" signed />
            <template v-else>—</template>
          </template>
        </MonthCalendar>
      </MonthAheadCard>
      <PaymentsList v-if="day && phone" :title="formatDayMonth(`${day}T12:00:00`)" :items="onDay" data-tour="payments-days">
        <template #empty>
          <p class="px-4 pb-4 text-sm text-muted-foreground" data-payments-day-empty>{{ t('paymentsCalendar.dayEmpty') }}</p>
        </template>
      </PaymentsList>
      <SectionState compact :loading="calendar.isPending.value" :error="calendar.error.value" :rows="2" @retry="calendar.refetch()">
        <PaymentsList v-if="later.length" :title="t('paymentsCalendar.later')" :items="later" dated />
      </SectionState>
      <TaxDeadlinesList v-if="taxes.lines.value.length" :lines="taxes.lines.value" />
    </div>
    <DetailPanel v-if="day && !phone" :content-key="day" @close="close">
      <PaymentsList class="border-0 shadow-none" :title="formatDayMonth(`${day}T12:00:00`)" :items="onDay" data-tour="payments-days">
        <template #empty>
          <p class="px-4 pb-4 text-sm text-muted-foreground" data-payments-day-empty>{{ t('paymentsCalendar.dayEmpty') }}</p>
        </template>
      </PaymentsList>
    </DetailPanel>
  </div>
</template>
