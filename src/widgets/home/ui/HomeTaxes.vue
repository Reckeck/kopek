<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { CalendarDays, Percent } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatMoney } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

import { useTaxDue } from '../model/use-tax-due'
import HomeCardHeader from './HomeCardHeader.vue'
import HomeIncomeSort from './HomeIncomeSort.vue'
import HomeRow from './HomeRow.vue'

/**
 * «Налоги» on Home (boards «Home — taxes», «Home — tax deadline», «Tax payment done»; T135), only for an entrepreneur:
 * the nearest deadline — set aside or not — with «Оплатил», which opens the quick add as an expense «Налоги и взносы»
 * tagged with what it pays (v35-q6), «Это доход от деятельности?» for an unsorted business income, and the year's
 * estimate with what is left.
 */
defineProps<{ home?: unknown }>()
const { t } = useI18n()
const { on, board, stores, next: nearest, todo, paid } = useTaxDue()
/** The deadline row, unless it is a «Нужно сделать» card already. */
const next = computed(() => (todo.value ? null : nearest.value))
const total = computed(() => {
  const data = board.data.value
  return data?.usn_income?.total ?? data?.usn_expense?.payable ?? null
})
/** «осталось 88 590 ₽» under the year: a line of text, the figure is the row's value. */
const left = computed(() =>
  t('homeTaxes.left', { amount: formatMoney(board.data.value?.reserve.need ?? 0, { currency: 'rub', decimals: 0 }) }),
)
</script>

<template>
  <Card v-if="on && board.data.value" flush class="overflow-hidden" data-home-card="taxes">
    <HomeCardHeader
      :title="t('taxBoard.title')"
      :subtitle="t(`taxSettings.regime.${board.data.value.regime}`)"
      :link="t('taxBoard.open')"
      :to="{ name: 'money-taxes' }"
    />
    <div class="divide-y divide-border">
      <div v-if="next" class="flex items-center gap-2 pr-4" data-home-tax-deadline>
        <div class="min-w-0 flex-1">
          <HomeRow
            :title="t(`taxBoard.kind.${next.deadline.kind}`)"
            :subtitle="`${t('taxBoard.until', { date: formatDayMonth(next.deadline.date) })} · ${t(next.reserved ? 'taxBoard.reserved' : 'taxBoard.notReserved')}`"
            :icon="CalendarDays"
            :to="{ name: 'money-tax-calendar' }"
          >
            <template #value>
              <Money :amount="next.left" currency="rub" :decimals="0" :class="!next.reserved && 'text-destructive'" />
            </template>
          </HomeRow>
        </div>
        <Button size="sm" class="shrink-0" data-home-tax-paid @click="paid">{{ t('homeTaxes.paid') }}</Button>
      </div>
      <HomeIncomeSort :stores="stores" />
      <!-- money: plain — «осталось N» is a line of text under the row; the row's figure is <Money> -->
      <HomeRow
        :title="t('homeTaxes.year', { year: board.data.value.year })"
        :subtitle="left"
        :icon="Percent"
        :to="{ name: 'money-taxes' }"
        data-home-tax-year
      >
        <template #value>
          <Money v-if="total" :amount="total" currency="rub" :decimals="0" />
        </template>
      </HomeRow>
    </div>
  </Card>
</template>
