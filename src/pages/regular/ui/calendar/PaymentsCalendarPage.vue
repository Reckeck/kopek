<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import { formatDayMonth } from '@/shared/lib/format'
import { SectionState } from '@/shared/ui/section-state'

import { chosenDay, itemsAfter, itemsOn } from '../../lib/payments-calendar'
import { useMonthAhead } from '../../model/use-month-ahead'
import MonthAheadCard from '../MonthAheadCard.vue'
import PaymentsList from './PaymentsList.vue'
import PaymentsMonthGrid from './PaymentsMonthGrid.vue'

/**
 * «Календарь платежей» (boards 478478, 1032584): what the regular payments still move this month, the month grid with
 * each day's planned sum; the chosen day (`?day=`, today by default) and what comes after it. Desktop: the grid left,
 * the two lists right.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const view = useMonthAhead()
const { calendar } = view

const day = computed(() => chosenDay(route.query.day, view.month, view.today))
const items = computed(() => view.upcoming.value)
const onDay = computed(() => itemsOn(items.value, day.value))
const later = computed(() => itemsAfter(items.value, day.value))

function pick(date: string) {
  void router.replace({ query: { ...route.query, day: date === view.today ? undefined : date } })
}
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2 lg:gap-6">
    <MonthAheadCard :view="view" counts="plain" data-tour="payments-month">
      <PaymentsMonthGrid :month="view.month" :today="view.today" :selected="day" :items="items" @pick="pick" />
    </MonthAheadCard>
    <div class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6">
      <SectionState
        compact
        :loading="calendar.isPending.value"
        :error="calendar.error.value"
        :rows="2"
        @retry="calendar.refetch()"
      >
        <PaymentsList :title="formatDayMonth(`${day}T12:00:00`)" :items="onDay" data-tour="payments-days">
          <template #empty>
            <p class="px-4 pb-4 text-sm text-muted-foreground" data-payments-day-empty>{{ t('paymentsCalendar.dayEmpty') }}</p>
          </template>
        </PaymentsList>
        <PaymentsList v-if="later.length" :title="t('paymentsCalendar.later')" :items="later" dated />
      </SectionState>
    </div>
  </div>
</template>
