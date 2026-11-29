<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { HeatLegend, spendingCells } from '@/widgets/spending-calendar'
import { Money } from '@/entities/currency'
import { call } from '@/shared/api/ipc'
import { formatDayMonth } from '@/shared/lib/format'
import { currentMonth, dayKey } from '@/shared/lib/period'
import { Card } from '@/shared/ui/card'
import { MonthCalendar } from '@/shared/ui/month-calendar'
import { SectionState } from '@/shared/ui/section-state'

import type { PaceView } from '../../model/use-pace-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'

/**
 * «Траты по дням» (boards 475205, 996696) on the shared month calendar (owner, 27.11): the month's spending against the
 * day's allowance under its dearest day, ‹ month › to look back; a day opens in the operations calendar's panel,
 * «Календарь ›» the calendar itself. The running month comes from the page's query (the same cache entry).
 */
const props = defineProps<{ view: PaceView }>()
const { t } = useI18n()
const router = useRouter()

const today = dayKey()
const month = ref(currentMonth())
const calendar = useQuery({
  queryKey: computed(() => ['calendar', month.value]),
  placeholderData: keepPreviousData,
  queryFn: () => call<CalendarMonth>('get_calendar', { month: month.value }),
})
const cells = computed(() => (calendar.data.value ? spendingCells(calendar.data.value, 'spent', today) : {}))
const priciest = computed(() => {
  const days = (calendar.data.value?.days ?? []).filter((day) => day.date <= today && Number(day.spent) > 0)
  return days.reduce<CalendarDay | null>((best, day) => (!best || Number(day.spent) > Number(best.spent) ? day : best), null)
})
const currency = computed(() => calendar.data.value?.currency ?? props.view.currency.value)

const dayTo = (date: string) => ({ name: 'transactions', query: { view: 'calendar', day: date, month: date.slice(0, 7) } })
function pick(date: string) {
  void router.push(dayTo(date))
}
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="pace-days" data-pace-days>
    <BudgetCardHeader :title="t('budgetPace.days')" :link="t('budgetPace.calendar')" :to="{ name: 'transactions', query: { view: 'calendar' } }" />
    <p class="-mt-1 px-4 text-xs text-muted-foreground">
      <!-- The dearest day opens in the calendar's panel, as a tap on its cell (LINKS-AUDIT, Budget). -->
      <RouterLink
        v-if="priciest"
        :to="dayTo(priciest.date)"
        class="rounded-sm underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        data-pace-priciest
      >
        {{ t('budgetPace.priciest', { date: formatDayMonth(`${priciest.date}T12:00:00`) }) }}
        <Money :amount="priciest.spent" :currency="currency" :decimals="0" />
      </RouterLink>
      <template v-else>&nbsp;</template>
    </p>
    <SectionState :error="calendar.error.value" @retry="calendar.refetch()">
      <div class="p-4 pt-3">
        <MonthCalendar
          v-model:month="month"
          :label="t('budgetPace.days')"
          :cells="cells"
          :today="today"
          :max="currentMonth()"
          :loading="calendar.isPending.value"
          compact
          @pick="pick"
        >
          <template #footer><HeatLegend :allowance="calendar.data.value?.allowance ?? null" :currency="currency ?? ''" /></template>
        </MonthCalendar>
      </div>
    </SectionState>
  </Card>
</template>
