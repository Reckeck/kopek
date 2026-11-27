<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

import type { BalanceLine } from '../lib/balance-line'
import AccountBalanceLine from './AccountBalanceLine.vue'

/**
 * The account's sum (boards 385143, 385851, Box): «Тинькофф · Карта» over the figure, then the month's
 * inflow and outflow — or a loan's rate and payment. With `to` the box opens the balance history (board 442549).
 */
const props = defineProps<{ label: string; amount: string | number; currency?: string; line: BalanceLine; to?: RouteLocationRaw }>()
</script>

<template>
  <component
    :is="props.to ? RouterLink : 'div'"
    :to="props.to"
    class="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
    data-account-balance
  >
    <Card flush class="grid gap-0.5 rounded-xl p-5" :class="props.to && 'pointer-fine:hover:bg-muted/30'">
      <p class="truncate text-sm text-muted-foreground">{{ props.label }}</p>
      <p class="figure"><Money :amount="props.amount" :currency="props.currency" :decimals="0" /></p>
      <AccountBalanceLine :line="props.line" :currency="props.currency" />
    </Card>
  </component>
</template>
