<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

import { monthTitle } from '../../lib/month-title'
import type { FlowMonth } from '../../lib/report-flow'
import { monthShort } from '../../lib/reports-view'

/**
 * The numbers behind the «Поток» chart, the newest month first: income, mandatory and flexible spending, what was put
 * aside and what stayed. A phone keeps the income, the spending as one sum and what stayed. A row picks its month.
 */
const props = defineProps<{ months: FlowMonth[]; currency: string; picked: string | null }>()
const emit = defineEmits<{ pick: [month: string] }>()
const { t } = useI18n()
const rows = computed(() => [...props.months].reverse())
const WIDE = 'max-md:hidden'
</script>

<template>
  <Card flush class="overflow-hidden" data-report-table>
    <Table>
      <TableHeader>
        <TableRow plain>
          <TableHead>{{ t('budgetReports.flow.col.month') }}</TableHead>
          <TableHead class="text-right">{{ t('budgetReports.flow.col.income') }}</TableHead>
          <TableHead class="text-right md:hidden">{{ t('budgetReports.flow.col.spent') }}</TableHead>
          <TableHead class="text-right" :class="WIDE">{{ t('budgetReports.flow.col.fixed') }}</TableHead>
          <TableHead class="text-right" :class="WIDE">{{ t('budgetReports.flow.col.flexible') }}</TableHead>
          <TableHead class="text-right" :class="WIDE">{{ t('budgetReports.flow.col.aside') }}</TableHead>
          <TableHead class="text-right">
            <span class="max-md:hidden">{{ t('budgetReports.flow.col.net') }}</span>
            <span class="md:hidden">{{ t('budgetReports.flow.col.netShort') }}</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow v-for="row in rows" :key="row.month" plain :class="row.month === props.picked && 'bg-accent'" :data-flow-row-month="row.month">
          <TableCell class="p-0">
            <Button
              variant="row"
              class="h-auto min-h-10 w-full justify-start rounded-none px-3 py-2 font-normal"
              :aria-pressed="row.month === props.picked"
              @click="emit('pick', row.month)"
            >
              <span class="max-md:hidden">{{ monthTitle(row.month) }}</span>
              <span class="capitalize md:hidden">{{ monthShort(row.month) }} {{ row.month.slice(2, 4) }}</span>
              <template v-if="row.partial">*</template>
            </Button>
          </TableCell>
          <TableCell class="text-right tabular-nums"><Money :amount="row.income" :currency="props.currency" :decimals="0" /></TableCell>
          <TableCell class="text-right tabular-nums md:hidden"><Money :amount="row.spent" :currency="props.currency" :decimals="0" /></TableCell>
          <TableCell class="text-right tabular-nums" :class="WIDE"><Money :amount="row.fixed" :currency="props.currency" :decimals="0" /></TableCell>
          <TableCell class="text-right tabular-nums" :class="WIDE"><Money :amount="row.flexible" :currency="props.currency" :decimals="0" /></TableCell>
          <TableCell class="text-right tabular-nums" :class="WIDE"><Money :amount="row.aside" :currency="props.currency" :decimals="0" /></TableCell>
          <TableCell class="text-right tabular-nums"><Money :amount="row.net" :currency="props.currency" :decimals="0" signed colored /></TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </Card>
</template>
