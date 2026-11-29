<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatWeekday } from '@/shared/lib/format'

/**
 * The day under the pointer (owner, 27.11: a preview before the click): its date and weekday, what it spent and got,
 * its operations, and what is planned on it; a day over the allowance says so.
 */
const props = defineProps<{ date: string; today: string; month: CalendarMonth | undefined }>()
const { t } = useI18n()

const day = computed(() => props.month?.days.find((entry) => entry.date === props.date) ?? null)
const currency = computed(() => props.month?.currency ?? '')
const planned = computed(() => (props.month?.upcoming ?? []).filter((item) => item.date === props.date).slice(0, 3))
const over = computed(() => {
  const limit = props.month?.allowance
  return limit != null && day.value !== null && props.date <= props.today && Number(day.value.daily) > Number(limit)
})
const title = computed(() => `${formatDayMonth(`${props.date}T12:00:00`)}, ${formatWeekday(props.date, 'short')}`)
</script>

<template>
  <div class="grid min-w-40 gap-1" data-day-preview>
    <p class="font-medium">{{ title }}</p>
    <template v-if="day && props.date <= props.today">
      <p class="flex justify-between gap-4">
        <span class="text-muted-foreground">{{ t('monthCalendar.metric.spent') }}</span>
        <Money :amount="day.spent" :currency="currency" :decimals="0" :convert="false" />
      </p>
      <p v-if="Number(day.income) > 0" class="flex justify-between gap-4">
        <span class="text-muted-foreground">{{ t('monthCalendar.income') }}</span>
        <Money :amount="day.income" :currency="currency" :decimals="0" :convert="false" flow="income" />
      </p>
      <p class="flex justify-between gap-4">
        <span class="text-muted-foreground">{{ t('monthCalendar.metric.count') }}</span>
        <span class="tabular-nums">{{ day.tx_count }}</span>
      </p>
      <p v-if="over" class="text-destructive">{{ t('monthCalendar.over') }}</p>
    </template>
    <p v-for="item in planned" :key="`${item.kind}:${item.source_id}`" class="flex justify-between gap-4">
      <span class="truncate text-muted-foreground">{{ item.title }}</span>
      <Money v-if="item.amount !== null" :amount="item.amount" :currency="item.asset?.symbol" :decimals="0" :flow="Number(item.amount) > 0 ? 'income' : 'expense'" />
    </p>
    <p v-if="props.date > props.today && !planned.length" class="text-muted-foreground">{{ t('paymentsCalendar.dayEmpty') }}</p>
  </div>
</template>
