<script setup lang="ts">
import { type Component, computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { Money } from '@/entities/currency'
import { tintStyle } from '@/shared/lib/store-tint'
import { cn } from '@/shared/lib/utils'
import { Card } from '@/shared/ui/card'
import { interactiveVariants } from '@/shared/ui/interactive'

import type { BalanceLine } from '../lib/balance-line'
import AccountBalanceLine from './AccountBalanceLine.vue'

/**
 * The account's sum (boards 385143, 385851, Box): «Тинькофф · Карта» over the figure, then the month's
 * inflow and outflow — or a loan's rate and payment. With `to` the box opens the balance history (board 442549). An
 * account read in its own currency (Q72) names the base-currency equivalent under the figure (`equivalent`, «≈ 12 300 ₽»).
 * The `badge` slot goes above the label and the default one under the lines (a business account's band, ADR 07).
 */
const props = defineProps<{
  label: string
  amount: string | number
  currency?: string
  line: BalanceLine
  to?: RouteLocationRaw
  /** The account's kind (a property's, Q75): its icon before the label. */
  icon?: Component
  /** The account's colour (Q96): tints that icon. */
  color?: string
  /** Q72: the sum in the base currency under a figure in the account's own one. */
  equivalent?: { amount: string; currency: string } | null
  /**
   * Q100b: a word in place of the figure (a rented home without a rent reads «Аренда», not «0 ₽»), muted, in the
   * figure's line. The `figure` slot replaces both: a rented home's rent a month (owner 07.12, D4).
   */
  figureLabel?: string | null
}>()
const boxClass = computed(() => cn('block rounded-xl', props.to && [interactiveVariants({ kind: 'card' }), 'bg-card']))
/**
 * The account's own balance is exact (owner, 29.11: a reconcile to 207 976,90 must read 207 976,90, not 207 977):
 * kopecks shown when there are any, a whole amount stays without «,00».
 */
const figureDecimals = computed(() => (Number.isInteger(Number(props.amount)) ? 0 : 2))
</script>

<template>
  <component :is="props.to ? RouterLink : 'div'" :to="props.to" :class="boxClass" data-account-balance>
    <Card flush class="grid gap-0.5 rounded-xl p-5" :class="props.to && 'bg-transparent'">
      <slot name="badge" />
      <p class="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
        <component
          :is="props.icon"
          v-if="props.icon"
          class="size-4 shrink-0"
          :class="props.color && 'store-tint'"
          :style="tintStyle(props.color)"
          :data-store-color="props.color || undefined"
          data-account-kind-icon
        />
        <span class="truncate">{{ props.label }}</span>
      </p>
      <p class="figure">
        <slot v-if="$slots.figure" name="figure" />
        <span v-else-if="props.figureLabel" class="text-muted-foreground" data-account-figure-label>{{ props.figureLabel }}</span>
        <Money v-else :amount="props.amount" :currency="props.currency" :decimals="figureDecimals" />
      </p>
      <p v-if="props.equivalent && !props.figureLabel" class="truncate text-sm text-muted-foreground tabular-nums" data-account-equivalent>
        ≈ <Money :amount="props.equivalent.amount" :currency="props.equivalent.currency" :decimals="0" />
      </p>
      <AccountBalanceLine :line="props.line" :currency="props.currency" />
      <slot />
    </Card>
  </component>
</template>
