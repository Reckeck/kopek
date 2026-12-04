<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { currencySymbol } from '@/shared/lib/format'

/**
 * The calendar's key: the currency of every sum in it (cells, weeks, month — owner 04.12: «не написано в чем
 * считается»), the fill from nothing to twice the day's limit (with the limit named), then the marks — money in,
 * over the limit, planned.
 */
const props = defineProps<{ allowance: string | null; currency: string }>()
const { t } = useI18n()
const HEAT = ['bg-chart-heat-1', 'bg-chart-heat-2', 'bg-chart-heat-3', 'bg-chart-heat-4']
</script>

<template>
  <span class="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1" data-heat-legend>
    <span v-if="props.currency" data-heat-currency>{{ t('monthCalendar.amountsIn', { currency: currencySymbol(props.currency) }) }}</span>
    <span class="flex items-center gap-1">
      <span v-for="tone in HEAT" :key="tone" class="h-2 w-3.5 rounded-xs" :class="tone" aria-hidden="true" />
      <span class="ml-1">
        <template v-if="props.allowance !== null">
          {{ t('monthCalendar.limit') }} <Money :amount="props.allowance" :currency="props.currency" :decimals="0" :convert="false" />
        </template>
        <template v-else>{{ t('monthCalendar.heat') }}</template>
      </span>
    </span>
    <span class="flex items-center gap-1"><span class="size-1.5 rounded-full bg-success" aria-hidden="true" />{{ t('monthCalendar.income') }}</span>
    <span class="flex items-center gap-1"><span class="size-1.5 rounded-full bg-destructive" aria-hidden="true" />{{ t('monthCalendar.over') }}</span>
    <span class="flex items-center gap-1"><span class="size-1.5 rounded-full bg-muted-foreground" aria-hidden="true" />{{ t('dayScreen.planned') }}</span>
  </span>
</template>
