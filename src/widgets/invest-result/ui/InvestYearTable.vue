<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDate } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { useTableView } from '@/shared/lib/use-table-view'
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/shared/ui/table'
import { ColumnsMenu, SortHead } from '@/shared/ui/table-head'
import { Scroller } from '@/shared/ui/scroller'

const COLUMNS = ['contributed', 'interest', 'tax', 'withdrawn', 'balance'] as const

/** Year by year, each opening into its months. */
const props = defineProps<{ years: InvestYear[]; currency: string }>()

const { t } = useI18n()
const opened = ref<number[]>([])
const view = useTableView('invest-years', [{ id: 'period', locked: true }, ...COLUMNS.map((id) => ({ id }))])
const columnHeads = computed(() => COLUMNS.map((id) => ({ id, label: t(`invest.col.${id}`) })))
const columnItems = computed(() => [
  { id: 'period', label: t('invest.col.period'), locked: true },
  ...columnHeads.value,
])
/** The years sort by the column; a year's months stay in their order under it. */
const rows = computed(() =>
  view
    .sorted(props.years, {
      period: (row) => row.year,
      ...Object.fromEntries(COLUMNS.map((id) => [id, (row: InvestYear) => Number(row[id])])),
    })
    .map((row) => ({ ...row, open: opened.value.includes(row.year) })),
)

function toggle(year: number) {
  opened.value = opened.value.includes(year) ? opened.value.filter((entry) => entry !== year) : [...opened.value, year]
}
</script>

<template>
  <Scroller orientation="horizontal" class="[scrollbar-gutter:stable]" data-tour="calc-table">
    <Table>
      <TableHeader>
        <TableRow>
          <SortHead :label="t('invest.col.period')" :dir="view.dirOf('period')" @sort="view.cycle('period')">
            <template #trail><ColumnsMenu :columns="columnItems" :shown="view.isShown" @toggle="view.toggle" /></template>
          </SortHead>
          <template v-for="head in columnHeads" :key="head.id">
            <SortHead v-if="view.isShown(head.id)" :label="head.label" :dir="view.dirOf(head.id)" align="right" @sort="view.cycle(head.id)" />
          </template>
        </TableRow>
      </TableHeader>
      <TableBody>
        <template v-for="row in rows" :key="row.year">
          <TableRow>
            <TableCell class="whitespace-nowrap">
              <Button
                variant="ghost"
                size="sm"
                class="-ml-2"
                :aria-expanded="row.open"
                @click="toggle(row.year)"
              >
                <ChevronRight class="size-4 transition-[rotate]" :class="row.open && 'rotate-90'" />
                {{ t('invest.yearN', { year: row.year }) }}
              </Button>
            </TableCell>
            <template v-for="id in COLUMNS" :key="id">
              <TableCell v-if="view.isShown(id)" :class="['text-right', id === 'balance' && 'font-medium']">
                <Money :amount="row[id]" :currency="props.currency" :decimals="0" />
              </TableCell>
            </template>
          </TableRow>
          <template v-if="row.open">
            <TableRow v-for="month in row.months" :key="month.month" class="text-muted-foreground">
              <TableCell class="pl-8 whitespace-nowrap">{{ formatDate(month.date) }}</TableCell>
              <template v-for="id in COLUMNS" :key="id">
                <TableCell v-if="view.isShown(id)" class="text-right"><Money :amount="month[id]" :currency="props.currency" :decimals="0" /></TableCell>
              </template>
            </TableRow>
          </template>
        </template>
      </TableBody>
    </Table>
  </Scroller>
</template>
