<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { resultPeriod } from '@/features/transaction-filter'
import { Money } from '@/entities/currency'
import { formatMonthKey, pluralForm } from '@/shared/lib/format'

/**
 * The head of a result (board 437954): «46 операций за 2026 год» on the left, «всего 38 420 ₽» on the
 * right. Spending reads as what was spent, money in keeps its plus.
 */
const props = defineProps<{ filter: TxFilter; count: number; sum: number | null; currency?: string }>()
const { t, locale } = useI18n()

const period = computed(() => {
  const value = resultPeriod(props.filter)
  if (value.kind === 'year') return t('filter.result.year', { year: value.year })
  if (value.kind === 'month') {
    const name = formatMonthKey(value.month, { month: 'long' })
    return t('filter.result.month', { month: locale.value === 'ru' ? name.toLowerCase() : name })
  }
  return t(`filter.result.${value.kind}`)
})
const count = computed(() => t(`filter.result.count.${pluralForm(props.count, locale.value)}`, { count: props.count }))
</script>

<template>
  <div class="flex items-center justify-between gap-3 px-4 pt-4 pb-1.5 text-xs text-muted-foreground" data-filter-result-head>
    <span class="font-medium">{{ count }} {{ period }}</span>
    <span v-if="props.sum !== null && props.currency" class="tabular-nums">
      {{ t('filter.result.total') }} <Money :amount="Math.abs(props.sum)" :currency="props.currency" :decimals="0" :signed="props.sum > 0" />
    </span>
  </div>
</template>
