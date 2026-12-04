<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { Money } from '@/entities/currency'

import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/shared/ui/table'
import { ColumnsMenu, SortHead } from '@/shared/ui/table-head'
import { useTableView } from '@/shared/lib/use-table-view'
import { call } from '@/shared/api/ipc'
import { formatMonthKey } from '@/shared/lib/format'
import { Scroller } from '@/shared/ui/scroller'

const { t } = useI18n()

const year = ref(new Date().getFullYear())
const calendar = useQuery({
  queryKey: computed(() => ['goal-calendar', year.value]),
  placeholderData: keepPreviousData,
  queryFn: () => call<GoalCalendar>('get_goal_calendar', { year: year.value }),
})

const view = useTableView('goal-calendar', [{ id: 'month', locked: true }, { id: 'need' }, { id: 'saved' }, { id: 'status' }])
const columnItems = computed(() => [
  { id: 'month', label: t('goalCalendar.month'), locked: true },
  { id: 'need', label: t('goalCalendar.need') },
  { id: 'saved', label: t('goalCalendar.saved') },
  { id: 'status', label: t('goalCalendar.status') },
])
const months = computed(() =>
  view.sorted(calendar.data.value?.months ?? [], {
    month: (row) => row.month,
    need: (row) => Number(row.need),
    saved: (row) => Number(row.saved),
    status: (row) => Number(row.shortfall),
  }),
)
const monthName = (key: string) => formatMonthKey(key, { month: 'short' })
const isFuture = (key: string) => key > new Date().toISOString().slice(0, 7)
</script>

<template>
  <Card>
    <template #header>
      <div class="flex items-center justify-between gap-2">
        <h3 class="heading-card">{{ t('goalCalendar.title') }}</h3>
        <div class="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm"  :aria-label="t('goalCalendar.prev')" @click="year -= 1">
            <ChevronLeft class="size-4" />
          </Button>
          <span class="w-12 text-center text-sm tabular-nums">{{ year }}</span>
          <Button variant="ghost" size="icon-sm"  :aria-label="t('goalCalendar.next')" @click="year += 1">
            <ChevronRight class="size-4" />
          </Button>
        </div>
      </div>
    </template>
    <Scroller orientation="horizontal">
      <Table class="tabular-nums">
        <TableHeader>
          <TableRow plain>
            <SortHead :label="t('goalCalendar.month')" :dir="view.dirOf('month')" @sort="view.cycle('month')">
              <template #trail><ColumnsMenu :columns="columnItems" :shown="view.isShown" @toggle="view.toggle" /></template>
            </SortHead>
            <SortHead v-if="view.isShown('need')" :label="t('goalCalendar.need')" :dir="view.dirOf('need')" align="right" @sort="view.cycle('need')" />
            <SortHead v-if="view.isShown('saved')" :label="t('goalCalendar.saved')" :dir="view.dirOf('saved')" align="right" @sort="view.cycle('saved')" />
            <SortHead v-if="view.isShown('status')" :label="t('goalCalendar.status')" :dir="view.dirOf('status')" align="right" @sort="view.cycle('status')" />
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-for="month in months" :key="month.month">
            <TableCell class="capitalize">{{ monthName(month.month) }}</TableCell>
            <TableCell v-if="view.isShown('need')" class="text-right"><Money :amount="month.need" :currency="calendar.data.value?.currency" /></TableCell>
            <TableCell v-if="view.isShown('saved')" class="text-right"><Money :amount="month.saved" :currency="calendar.data.value?.currency" /></TableCell>
            <TableCell v-if="view.isShown('status')" class="text-right text-xs">
              <span v-if="Number(month.need) === 0" class="text-muted-foreground">—</span>
              <span v-else-if="month.done" class="text-success">✓ {{ t('goalCalendar.done') }}</span>
              <span v-else-if="isFuture(month.month)" class="text-muted-foreground">{{ t('goalCalendar.ahead') }}</span>
              <i18n-t v-else keypath="goalCalendar.short" tag="span" class="text-warning">
                <template #amount><Money :amount="month.shortfall" :currency="calendar.data.value?.currency" /></template>
              </i18n-t>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </Scroller>
  </Card>
</template>
