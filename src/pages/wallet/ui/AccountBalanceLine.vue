<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatPct } from '@/shared/lib/format'

import type { BalanceLine } from '../lib/balance-line'

/** The line under an account's sum (boards 385143, 385851): the month's inflow and outflow, or a loan's rate and payment. */
const props = defineProps<{ line: BalanceLine; currency?: string }>()
const { t } = useI18n()

const rate = computed(() => {
  if (props.line?.kind !== 'loan' || props.line.rate === null) return ''
  const value = Number(props.line.rate)
  return t('accountScreen.line.rate', { rate: formatPct(value, { decimals: Number.isInteger(value) ? 0 : 1 }) })
})
</script>

<template>
  <p v-if="props.line?.kind === 'flow'" class="truncate text-sm text-muted-foreground" data-account-balance-line>
    <template v-if="props.line.inflow !== null">
      {{ t('accountScreen.line.in') }} <Money :amount="props.line.inflow" :currency="props.currency" :decimals="0" />
    </template>
    <template v-if="props.line.inflow !== null && props.line.outflow !== null"> · </template>
    <template v-if="props.line.outflow !== null">
      {{ t('accountScreen.line.out') }} <Money :amount="props.line.outflow" :currency="props.currency" :decimals="0" />
    </template>
    {{ t(`period.in.${props.line.month.slice(5, 7)}`) }}
  </p>
  <p v-else-if="props.line?.kind === 'loan'" class="truncate text-sm text-muted-foreground" data-account-balance-line>
    {{ rate }}
    <template v-if="rate && props.line.payment !== null"> · </template>
    <template v-if="props.line.payment !== null">
      {{ t('accountScreen.line.payment') }} <Money :amount="props.line.payment" :currency="props.currency" :decimals="0" />
      <template v-if="props.line.dueDay">{{ t('accountScreen.line.due', { day: props.line.dueDay }) }}</template>
    </template>
  </p>
</template>
