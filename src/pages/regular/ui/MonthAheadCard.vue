<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { Skeleton } from '@/shared/ui/skeleton'

import type { useMonthAhead } from '../model/use-month-ahead'

/**
 * «Ещё в ноябре −60 900 ₽ и +30 000 ₽» (boards 481915, 478478): what the regular payments still move this month.
 * The calendar puts its month grid in the default slot.
 */
const props = defineProps<{ view: ReturnType<typeof useMonthAhead>; counts?: 'until' | 'plain' }>()
const { t } = useI18n()

const ahead = computed(() => props.view.ahead.value)
const monthName = computed(() => t(`regularScreen.monthIn.${Number(props.view.month.value.slice(5, 7))}`))
const line = computed(() => {
  const payments = t('regularScreen.ahead.payments', ahead.value.payments)
  const incomes = t('regularScreen.ahead.incomes', ahead.value.incomes)
  const parts = [ahead.value.payments ? payments : '', ahead.value.incomes ? incomes : ''].filter(Boolean).join(' · ')
  if (!parts) return t('regularScreen.ahead.nothing')
  return props.counts === 'plain' ? parts : t('regularScreen.ahead.until', { parts, date: formatDayMonth(props.view.monthEnd.value) })
})
</script>

<template>
  <Card data-month-ahead>
    <div class="grid min-w-0 gap-0.5">
      <p class="text-sm text-muted-foreground">{{ t('regularScreen.ahead.title', { month: monthName }) }}</p>
      <Skeleton v-if="props.view.calendar.isPending.value" class="h-9 w-full max-w-56" />
      <p v-else class="figure flex flex-wrap items-baseline gap-x-2">
        <Money v-if="ahead.out" :amount="ahead.out" :currency="props.view.currency.value" :decimals="0" />
        <span v-if="ahead.out && ahead.in">{{ t('regularScreen.ahead.and') }}</span>
        <Money v-if="ahead.in || !ahead.out" :amount="ahead.in" :currency="props.view.currency.value" :decimals="0" signed />
      </p>
      <p class="text-sm text-muted-foreground">{{ line }}</p>
    </div>
    <slot />
  </Card>
</template>
