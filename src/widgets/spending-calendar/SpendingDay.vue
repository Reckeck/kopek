<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { ChevronRight } from 'lucide-vue-next'

import { TransactionRow } from '@/entities/transaction'
import { call } from '@/shared/api/ipc'
import { txId } from '@/shared/lib/transactions'
import { emptyTxFilter } from '@/shared/lib/tx-filter'
import { openTxDetails } from '@/shared/lib/tx-details'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import DayHeat from './ui/DayHeat.vue'

/**
 * One day of spending (board 409200), from the calendar's day: the day over its month's heat map, then
 * «Операции дня 3 ›» (the list cut to the day) with the day's operations. Another day of the map opens it here.
 */
const props = defineProps<{ date: string }>()
const { t } = useI18n()
const router = useRouter()

const month = computed(() => props.date.slice(0, 7))
const calendar = useQuery({
  queryKey: computed(() => ['calendar', month.value]),
  queryFn: () => call<CalendarMonth>('get_calendar', { month: month.value }),
  placeholderData: keepPreviousData,
})
const day = useQuery({
  queryKey: computed(() => ['transactions', 'day', props.date, null]),
  queryFn: () => call<Transaction[]>('list_transactions', { filter: { ...emptyTxFilter(), from: props.date, to: props.date } }),
  placeholderData: keepPreviousData,
})
const rows = computed(() => day.data.value ?? [])

function pick(date: string) {
  void router.replace({ name: 'transactions-day', params: { date } })
}
function openList() {
  void router.push({ name: 'transactions', query: { from: props.date, to: props.date } })
}
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-4 md:max-w-xl" data-spending-day>
    <SectionState skeleton="chart" :loading="calendar.isPending.value" :error="calendar.error.value" @retry="calendar.refetch()">
      <DayHeat v-if="calendar.data.value" :month="calendar.data.value" :date="props.date" @pick="pick" />
    </SectionState>
    <Card flush class="overflow-hidden" data-day-ops data-tour="day-ops">
      <Button variant="ghost" size="block" class="h-auto w-full justify-between gap-3 rounded-none px-4 pt-4 pb-2 hover:bg-transparent" data-day-ops-open @click="openList">
        <span class="text-base font-medium">{{ t('dayScreen.ops') }}</span>
        <span class="flex items-center gap-1 text-sm text-muted-foreground tabular-nums">{{ rows.length }}<ChevronRight class="size-4" /></span>
      </Button>
      <SectionState :loading="day.isPending.value" :error="day.error.value" :empty="!rows.length" :empty-title="t('calendar.dayEmpty')" compact :rows="3" @retry="day.refetch()">
        <div class="divide-y divide-border">
          <TransactionRow v-for="tx in rows" :key="txId(tx)" class="px-4" :tx="tx" :dated="false" openable @open="openTxDetails(tx, rows)" />
        </div>
      </SectionState>
    </Card>
  </div>
</template>
