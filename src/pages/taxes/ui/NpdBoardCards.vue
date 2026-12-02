<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { CalendarDays, Check, TriangleAlert } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatMonthKey } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { IconBadge } from '@/shared/ui/icon-badge'

import TaxCardHead from './TaxCardHead.vue'

/**
 * The self-employed board (board «Tax board — self-employed»): the current month's tax, its income split by payer, the
 * past months with their deadlines, and the year's income against the limit. Receipts «Мой налог» have no model yet.
 */
const props = defineProps<{ npd: NpdBoard; asOf: string }>()
const { t } = useI18n()
const monthName = (month: number) => formatMonthKey(`${props.npd.year}-${String(month).padStart(2, '0')}`, { month: 'long' })
const months = computed(() => [...props.npd.months].sort((left, right) => right.month - left.month))
const current = computed(() => months.value[0])
const past = computed(() =>
  months.value
    .slice(1)
    .filter((month) => Number(month.income) > 0)
    .map((month) => ({ ...month, name: monthName(month.month), done: Number(month.paid) >= Number(month.tax), due: formatDayMonth(month.due_date) })),
)
// While the deduction lasts the rates are 1 and 2 points lower (422-ФЗ ст.12): 4 → 3 %, 6 → 4 %.
const lowered = computed(() => Number(current.value?.deduction_used ?? 0) > 0)
const individualRate = computed(() => Number(props.npd.individual_rate) - (lowered.value ? 1 : 0))
const companyRate = computed(() => Number(props.npd.company_rate) - (lowered.value ? 2 : 0))
const share = computed(() => Math.min(100, (Number(props.npd.year_income) / Math.max(1, Number(props.npd.limit))) * 100))
</script>

<template>
  <Card v-if="current" flush class="grid gap-1 rounded-xl p-5" data-tax-hero>
    <p class="text-sm text-muted-foreground">{{ t('taxBoard.npd.heroTitle', { month: monthName(current.month) }) }}</p>
    <p class="figure"><Money :amount="current.tax" currency="rub" :decimals="0" /></p>
    <p class="text-sm text-muted-foreground">{{ t('taxBoard.npd.heroLine', { date: formatDayMonth(current.due_date) }) }}</p>
  </Card>
  <Card v-if="current" flush class="overflow-hidden" data-tax-npd-income>
    <div class="flex items-center gap-1 px-4 pt-4 pb-2 text-base font-medium">
      {{ t('taxBoard.npd.income', { month: monthName(current.month) }) }} · <Money :amount="current.income" currency="rub" :decimals="0" />
    </div>
    <div class="divide-y divide-border px-4 pb-1">
      <div class="flex items-center justify-between gap-3 py-3 text-sm">
        <span class="text-muted-foreground">{{ t('taxBoard.npd.individuals', { rate: individualRate }) }}</span>
        <span class="font-medium tabular-nums">
          <Money :amount="current.from_individuals" currency="rub" :decimals="0" /> → <Money :amount="current.individuals_tax" currency="rub" :decimals="0" />
        </span>
      </div>
      <div class="flex items-center justify-between gap-3 py-3 text-sm">
        <span class="text-muted-foreground">{{ t('taxBoard.npd.companies', { rate: companyRate }) }}</span>
        <span class="font-medium tabular-nums">
          <Money :amount="current.from_companies" currency="rub" :decimals="0" /> → <Money :amount="current.companies_tax" currency="rub" :decimals="0" />
        </span>
      </div>
    </div>
  </Card>
  <Card v-if="current" flush class="grid gap-1 p-4" data-tax-npd-deduction>
    <h3 class="text-base font-medium">{{ t('taxBoard.npd.deduction') }}</h3>
    <p class="text-sm text-muted-foreground">
      <Money :amount="npd.deduction_left" currency="rub" :decimals="0" /> · {{ t('taxBoard.npd.deductionNote') }}
    </p>
  </Card>
  <p v-if="npd.unmarked.length" class="grid gap-1 rounded-md bg-muted px-4 py-3 text-sm" data-tax-npd-unmarked>
    <span class="flex items-center gap-2 font-medium"><TriangleAlert class="size-4.5 shrink-0" />{{ t('taxBoard.npd.unmarked', { count: npd.unmarked.length }) }}</span>
    <span v-for="receipt in npd.unmarked" :key="`${receipt.date}-${receipt.amount}`" class="text-muted-foreground tabular-nums" data-tax-npd-unmarked-row>
      {{ formatDayMonth(receipt.date) }} · <Money :amount="receipt.amount" currency="rub" :decimals="0" />
    </span>
  </p>
  <Card v-if="past.length" flush class="overflow-hidden" data-tax-npd-months>
    <TaxCardHead :title="t('taxBoard.npd.months')" />
    <div class="divide-y divide-border">
      <div v-for="month in past" :key="month.month" class="flex items-center gap-3 px-4 py-3" :data-tax-npd-month="month.month">
        <IconBadge :icon="month.done ? Check : CalendarDays" />
        <span class="grid min-w-0 flex-1 gap-0.5">
          <span class="text-base font-medium capitalize">{{ month.name }}</span>
          <span class="text-sm text-muted-foreground">
            <Money :amount="month.income" currency="rub" :decimals="0" />
            <template v-if="!month.done"> · {{ t('taxBoard.until', { date: month.due }) }}</template>
          </span>
        </span>
        <span class="grid shrink-0 justify-items-end gap-0.5 text-right">
          <Money :amount="month.tax" currency="rub" :decimals="0" class="font-medium" :class="month.done && 'text-success'" />
          <span class="text-xs text-muted-foreground">{{ t(month.done ? 'taxBoard.npd.paid' : 'taxBoard.npd.toPay') }}</span>
        </span>
      </div>
    </div>
  </Card>
  <Card flush class="grid gap-2 p-4" data-tax-npd-limit>
    <h3 class="text-base font-medium">{{ t('taxBoard.npd.limit') }}</h3>
    <div class="h-2 rounded-full bg-muted" aria-hidden="true"><div class="h-2 rounded-full bg-foreground" :style="{ width: `${share}%` }" /></div>
    <p class="text-xs text-muted-foreground tabular-nums">
      <Money :amount="npd.year_income" currency="rub" :decimals="0" /> {{ t('taxBoard.npd.of') }} <Money :amount="npd.limit" currency="rub" :decimals="0" />
      {{ t('taxBoard.npd.forYear', { year: npd.year }) }} · {{ Math.round(share) }} %
    </p>
  </Card>
</template>
