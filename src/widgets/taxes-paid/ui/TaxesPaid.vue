<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { CalendarDays, Receipt } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { usePersonalTaxes } from '@/features/tax-export'
import { useTaxesPaid } from '@/shared/api/queries'
import { formatMonthKey } from '@/shared/lib/format'
import { type MonthRange, presetRange, rangeDays } from '@/shared/lib/period'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { EmptyState } from '@/shared/ui/empty-state'
import { ListRow } from '@/shared/ui/list-row'
import { PeriodPicker } from '@/shared/ui/period-picker'
import { SectionState } from '@/shared/ui/section-state'
import { Skeleton } from '@/shared/ui/skeleton'

import { rowTitleKey, splitRows } from '../lib/taxes-paid-rows'
import TaxesPaidCryptoEstimate from './TaxesPaidCryptoEstimate.vue'

/**
 * «Сколько заплатил налогов»: the taxes of the purchase receipts and the tagged tax payments of a period, valued at
 * each operation's day. The total leaves out a service charge, which has a line of its own (owner question Q2).
 */
const { t } = useI18n()
const THIS_YEAR: MonthRange = presetRange('thisYear')
const range = ref<MonthRange>({ ...THIS_YEAR })
const days = computed(() => rangeDays(range.value))
const report = useTaxesPaid(
  () => days.value.first,
  () => days.value.last,
)
// The crypto estimate below reads the same query: waiting for it here keeps the estimate line from appearing late.
const personal = usePersonalTaxes(computed(() => Number(days.value.first.slice(0, 4))))
const data = computed(() => report.data.value ?? null)
const lines = computed(() => splitRows(data.value?.rows ?? []))
const titleOf = (row: TaxPaidRow) => row.label || t(rowTitleKey(row))
const monthName = (key: string) => formatMonthKey(key, { month: 'long', year: 'numeric' })
const addTaxes = () => openQuickAdd({ kind: 'payment' })
</script>

<template>
  <Card size="sm" data-taxes-paid>
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p data-widget-title class="text-sm text-muted-foreground">{{ t('taxesPaid.title') }}</p>
        <PeriodPicker v-model="range" :default-range="THIS_YEAR" look="chip" size="sm" data-tour="taxes-paid-period" />
      </div>
    </template>
    <Skeleton v-if="report.isPending.value || personal.isPending.value" class="h-24 w-full" />
    <SectionState v-else-if="report.error.value" :error="report.error.value" compact @retry="report.refetch()" />
    <div v-else-if="data" class="grid grid-cols-[minmax(0,1fr)] gap-4 text-sm" data-tour="taxes-paid-total">
      <div class="grid gap-1">
        <Money :amount="data.total" :currency="data.currency" :convert="false" class="text-xl font-semibold @xs:text-2xl" data-taxes-total />
        <p class="min-h-4 text-xs text-muted-foreground">{{ t('taxesPaid.totalNote') }}</p>
      </div>
      <Alert v-if="data.missing_rates.length" variant="warning" data-taxes-missing-rates>
        {{ t('taxesPaid.missingRates', { currencies: data.missing_rates.map((code) => code.toUpperCase()).join(', ') }) }}
      </Alert>

      <EmptyState v-if="!data.rows.length" compact :icon="Receipt" :title="t('taxesPaid.empty.title')" :description="t('taxesPaid.empty.body')">
        <Button type="button" variant="outline" data-taxes-add @click="addTaxes">{{ t('taxesPaid.empty.action') }}</Button>
      </EmptyState>

      <template v-else>
        <div class="grid grid-cols-[minmax(0,1fr)]">
          <p class="text-xs text-muted-foreground">{{ t('taxesPaid.byKind') }}</p>
          <ul class="divide-y divide-border" data-taxes-rows>
            <li v-for="row in lines.counted" :key="`${row.kind}:${row.label}`" data-taxes-row>
              <ListRow :title="titleOf(row)" :subtitle="t('taxesPaid.operations', { count: row.operations }, row.operations)" :icon="Receipt">
                <template #value><Money :amount="row.amount" :currency="data.currency" :convert="false" /></template>
              </ListRow>
            </li>
          </ul>
        </div>
        <div v-if="lines.apart.length" class="grid grid-cols-[minmax(0,1fr)]">
          <p class="text-xs text-muted-foreground">{{ t('taxesPaid.apart') }}</p>
          <ul class="divide-y divide-border" data-taxes-apart>
            <li v-for="row in lines.apart" :key="`${row.kind}:${row.label}`" data-taxes-row>
              <ListRow :title="titleOf(row)" :subtitle="t('taxesPaid.notInTotal')" :icon="Receipt">
                <template #value><Money :amount="row.amount" :currency="data.currency" :convert="false" /></template>
              </ListRow>
            </li>
          </ul>
        </div>
        <div v-if="data.by_month.length" class="grid grid-cols-[minmax(0,1fr)]">
          <p class="text-xs text-muted-foreground">{{ t('taxesPaid.byMonth') }}</p>
          <ul class="divide-y divide-border" data-taxes-months>
            <li v-for="month in data.by_month" :key="month.month">
              <ListRow :title="monthName(month.month)" :icon="CalendarDays">
                <template #value><Money :amount="month.amount" :currency="data.currency" :convert="false" /></template>
              </ListRow>
            </li>
          </ul>
        </div>
      </template>
      <TaxesPaidCryptoEstimate :first="days.first" :last="days.last" />
    </div>
  </Card>
</template>
