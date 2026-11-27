<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { useIsPhone } from '@/shared/lib/phone'
import { Card } from '@/shared/ui/card'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { BALANCE_RANGES, type BalanceDay, type BalanceRange } from '../../lib/balance-chart'
import type { BalanceLine } from '../../lib/balance-line'
import AccountBalanceLine from '../AccountBalanceLine.vue'
import BalanceChart from './BalanceChart.vue'

/**
 * The balance box of «Account — balance history» (boards 442549 phone, 443248 desktop): on a phone the label, the
 * figure and the month's line as on the account page; on a desktop the label as the title and «52 000 ₽ · −49 400 ₽
 * за 30 дней» under it. Then the range switch and the chart.
 */
const props = defineProps<{ label: string; amount: string | number; currency?: string; line: BalanceLine; days: BalanceDay[] }>()
const range = defineModel<BalanceRange>('range', { required: true })
const { t } = useI18n()
const isPhone = useIsPhone()

const change = computed(() => {
  const first = props.days[0]
  const last = props.days.at(-1)
  return first && last ? last.value - first.value : null
})
</script>

<template>
  <Card flush class="grid min-w-0 grid-cols-1 gap-3 rounded-xl p-5" data-balance-history data-tour="account-history">
    <div v-if="isPhone" class="grid gap-0.5">
      <p class="truncate text-sm text-muted-foreground">{{ props.label }}</p>
      <p class="figure"><Money :amount="props.amount" :currency="props.currency" :decimals="0" /></p>
      <AccountBalanceLine :line="props.line" :currency="props.currency" />
    </div>
    <div v-else class="grid gap-0.5">
      <h2 class="truncate text-base font-medium">{{ props.label }}</h2>
      <p class="truncate text-xs text-muted-foreground tabular-nums">
        <Money :amount="props.amount" :currency="props.currency" :decimals="0" />
        <template v-if="change !== null">
          · <Money :amount="change" :currency="props.currency" :decimals="0" signed />
          {{ t(`accountScreen.history.over.${range}`) }}
        </template>
      </p>
    </div>
    <ToggleGroup
      :model-value="range"
      type="single"
      variant="segmented"
      :spacing="1"
      class="mt-2 justify-self-start"
      :aria-label="t('accountScreen.history.range')"
      data-balance-range
      @update:model-value="(value) => value && (range = value as BalanceRange)"
    >
      <ToggleGroupItem v-for="value in BALANCE_RANGES" :key="value" :value="value" class="px-3" :data-balance-range-item="value">
        {{ t(`accountScreen.history.ranges.${value}`) }}
      </ToggleGroupItem>
    </ToggleGroup>
    <BalanceChart :days="props.days" :currency="props.currency" />
  </Card>
</template>
