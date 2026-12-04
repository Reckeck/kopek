<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { TransactionRow } from '@/entities/transaction'
import { formatDayMonth, formatWeekday, numberFormat } from '@/shared/lib/format'
import { txId } from '@/shared/lib/transactions'
import { openTxDetails } from '@/shared/lib/tx-details'
import { emptyTxFilter, txFilterToQuery } from '@/shared/lib/tx-filter'
import { Button } from '@/shared/ui/button'
import { SectionState } from '@/shared/ui/section-state'

import { weekdayIndex, weekdayRatio } from '../lib/day-heat'
import CalendarAhead from './CalendarAhead.vue'
import DayShares from './DayShares.vue'

/**
 * The chosen day in the calendar's panel (boards 375046 and 409200 in one, owner 27.11: no separate day page):
 * «Суббота, 14 ноября», what it spent, how that compares with the usual day of its weekday and the day's limit, what
 * each day may still spend («можно 802 ›», the month's rest); a day ahead lists what is planned on it; then
 * «Операции дня 3 ›» (the list cut to the day) and every operation of the day, like the cell counts them (`tx_count`,
 * Q101: no list filter), then my shares of shared events the day spent with no operation of mine.
 */
const props = defineProps<{
  date: string
  today: string
  month: CalendarMonth | undefined
  day: CalendarDay | null
  transactions: Transaction[] | undefined
  loading: boolean
  error: unknown
}>()
const emit = defineEmits<{ retry: [] }>()
const { t } = useI18n()
const router = useRouter()

const currency = computed(() => props.month?.currency ?? '')
const ahead = computed(() => props.date > props.today)
const spent = computed(() => Number(props.day?.spent ?? 0))
const limit = computed(() => (props.month?.allowance == null ? null : Number(props.month.allowance)))
const over = computed(() => !ahead.value && limit.value !== null && Number(props.day?.daily ?? 0) > limit.value)
const perDay = computed(() => props.day?.per_day_left ?? null)
const planned = computed(() => (props.month?.upcoming ?? []).filter((item) => item.date === props.date))
const heading = computed(() => {
  const weekday = formatWeekday(props.date, 'long')
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${formatDayMonth(`${props.date}T12:00:00`)}`
})
const compare = computed(() => {
  if (ahead.value || !props.month) return null
  const days = props.month.days.map((entry) => ({ date: entry.date, spent: Number(entry.spent) }))
  const ratio = weekdayRatio(days, props.date, props.today)
  if (!ratio) return null
  const weekday = t(`dayScreen.weekdayOf.${weekdayIndex(props.date)}`)
  const times = (value: number) => numberFormat({ maximumFractionDigits: 1 }).format(value)
  if (ratio >= 1.5) return t('dayScreen.timesMore', { times: times(ratio), weekday })
  if (ratio <= 0.67) return t('dayScreen.timesLess', { times: times(1 / ratio), weekday })
  return t('dayScreen.usual', { weekday })
})
const rows = computed(() => props.transactions ?? [])
const shares = computed(() => props.day?.shared ?? [])

function openList() {
  const filter = emptyTxFilter({ from: props.date, to: props.date })
  void router.push({ name: 'transactions', query: txFilterToQuery(filter) })
}
</script>

<template>
  <div class="grid min-w-0" data-calendar-day-panel data-tour="calendar-day">
    <div class="grid gap-0.5 px-4 pt-4 pr-14 pb-3">
      <p class="text-sm text-muted-foreground" data-calendar-day-title>{{ heading }}</p>
      <p v-if="!ahead" class="figure truncate"><Money :amount="spent" :currency="currency" :decimals="0" :at="`${props.date}T12:00:00Z`" /></p>
      <p v-if="compare || (limit !== null && !ahead)" class="text-sm" :class="over ? 'text-destructive' : 'text-muted-foreground'" data-day-compare>
        <template v-if="compare">{{ compare }}</template>
        <template v-if="compare && limit !== null"> · </template>
        <template v-if="limit !== null">{{ t('dayScreen.limit') }} <Money :amount="limit" :currency="currency" :decimals="0" :convert="false" /></template>
      </p>
      <RouterLink
        v-if="perDay !== null"
        :to="{ name: 'money' }"
        class="mt-1 inline-flex w-fit items-center gap-0.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground
          focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        data-tour="calendar-balance"
      >
        {{ t('calendar.canToday') }}&nbsp;<Money :amount="perDay" :decimals="0" :currency="currency" :convert="false" />
        <ChevronRight class="size-4" />
      </RouterLink>
    </div>
    <CalendarAhead v-if="planned.length" :items="planned" :title="t('monthCalendar.plannedOnDay')" bare />
    <template v-if="!ahead">
      <Button variant="ghost" size="block" class="h-auto w-full justify-between gap-3 rounded-none border-t border-border px-4 pt-3 pb-2" data-day-ops-open @click="openList">
        <span class="text-base font-medium">{{ t('dayScreen.ops') }}</span>
        <span class="flex items-center gap-1 text-sm text-muted-foreground tabular-nums">{{ rows.length }}<ChevronRight class="size-4" /></span>
      </Button>
      <SectionState
        :loading="props.loading"
        :error="props.error"
        :empty="!rows.length && !shares.length"
        :empty-title="t('calendar.dayEmpty')"
        compact
        :rows="3"
        @retry="emit('retry')"
      >
        <div class="divide-y divide-border">
          <TransactionRow v-for="tx in rows" :key="txId(tx)" class="px-4" :tx="tx" :dated="false" openable @open="openTxDetails(tx, rows)" />
        </div>
      </SectionState>
      <DayShares v-if="shares.length && !props.loading" :shares="shares" :currency="currency" />
    </template>
  </div>
</template>
