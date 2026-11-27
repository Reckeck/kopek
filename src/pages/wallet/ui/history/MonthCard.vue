<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatMonthKey } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { Card } from '@/shared/ui/card'

import type { MonthSummary } from '../../lib/month-summary'
import AccountCardHead from '../AccountCardHead.vue'

/**
 * «Ноябрь» of «Account — balance history» (boards 442549, 443248): what came in, what was spent, what went to the
 * user's other accounts and — on a phone, as drawn — the month's lowest balance with its day.
 */
const props = defineProps<{ summary: MonthSummary; currency?: string }>()
const { t } = useI18n()
const isPhone = useIsPhone()

const title = computed(() => {
  const name = formatMonthKey(props.summary.month, { month: 'long' })
  return name.charAt(0).toUpperCase() + name.slice(1)
})
const ROW = 'flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0'
</script>

<template>
  <Card flush class="overflow-hidden" data-account-card="month">
    <AccountCardHead :title="title" />
    <div class="px-4 pb-3">
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('accountScreen.month.inflow') }}</span>
        <span class="font-medium text-money-income tabular-nums">
          <Money :amount="props.summary.inflow" :currency="props.currency" :decimals="0" />
        </span>
      </div>
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('accountScreen.month.spent') }}</span>
        <span class="font-medium tabular-nums"><Money :amount="props.summary.spent" :currency="props.currency" :decimals="0" flow="expense" /></span>
      </div>
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('accountScreen.month.moved') }}</span>
        <span class="font-medium tabular-nums"><Money :amount="props.summary.moved" :currency="props.currency" :decimals="0" flow="expense" /></span>
      </div>
      <div v-if="isPhone && props.summary.lowest" :class="ROW">
        <span class="text-muted-foreground">{{ t('accountScreen.month.lowest') }}</span>
        <span class="truncate font-medium tabular-nums">
          <Money :amount="props.summary.lowest.value" :currency="props.currency" :decimals="0" />
          · {{ formatDayMonth(`${props.summary.lowest.date}T12:00:00`) }}
        </span>
      </div>
    </div>
  </Card>
</template>
