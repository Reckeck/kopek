<script setup lang="ts">
import type { Component } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

import type { BalanceLine } from '../lib/balance-line'
import AccountBalanceLine from './AccountBalanceLine.vue'

/**
 * The account's sum (boards 385143, 385851, Box): «Тинькофф · Карта» over the figure, then the month's
 * inflow and outflow — or a loan's rate and payment. With `to` the box opens the balance history (board 442549). An
 * account read in its own currency (Q72) names the base-currency equivalent under the figure (`equivalent`, «≈ 12 300 ₽»).
 */
const props = defineProps<{
  label: string
  amount: string | number
  currency?: string
  line: BalanceLine
  to?: RouteLocationRaw
  /** A property's kind (Q75): its icon before the label. */
  icon?: Component
  /** Q72: the sum in the base currency under a figure in the account's own one. */
  equivalent?: { amount: string; currency: string } | null
}>()
</script>

<template>
  <component
    :is="props.to ? RouterLink : 'div'"
    :to="props.to"
    class="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
    data-account-balance
  >
    <Card flush class="grid gap-0.5 rounded-xl p-5" :class="props.to && 'pointer-fine:hover:bg-muted/30'">
      <p class="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
        <component :is="props.icon" v-if="props.icon" class="size-4 shrink-0" data-account-kind-icon />
        <span class="truncate">{{ props.label }}</span>
      </p>
      <p class="figure"><Money :amount="props.amount" :currency="props.currency" :decimals="0" /></p>
      <p v-if="props.equivalent" class="truncate text-sm text-muted-foreground tabular-nums" data-account-equivalent>
        ≈ <Money :amount="props.equivalent.amount" :currency="props.equivalent.currency" :decimals="0" />
      </p>
      <AccountBalanceLine :line="props.line" :currency="props.currency" />
    </Card>
  </component>
</template>
