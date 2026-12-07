<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Briefcase, Building2, ChevronDown, Coins, Landmark, PiggyBank, Wallet } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatPct } from '@/shared/lib/format'
import { CollapsibleTrigger } from '@/shared/ui/collapsible'
import { IconBadge } from '@/shared/ui/icon-badge'

import { interactiveVariants } from '@/shared/ui/interactive'
import type { CapitalChange, CapitalClass, CapitalClassKey } from '../../lib/capital-classes'

/**
 * A class row of «Из чего состоит» (Q37): its icon, name and how many accounts; the sum and its change over the
 * chart's period; a share bar of the capital in the class's chart colour. The whole row opens the class in place.
 * «Долги» has no share.
 */
const props = defineProps<{ entry: CapitalClass; change?: CapitalChange; open: boolean; currency?: string }>()
const { t } = useI18n()

const ICON = { business: Briefcase, everyday: Wallet, crypto: Coins, property: Building2, invest: PiggyBank, debts: Landmark } as const
const FILL: Record<CapitalClassKey, string> = {
  business: 'bg-chart-income',
  everyday: 'bg-chart-bank',
  crypto: 'bg-chart-crypto',
  property: 'bg-chart-property',
  invest: 'bg-chart-accent',
  debts: 'bg-destructive',
}
/** «Долги» is owed, not a part of what is owned: its bar and percent keep their place and stay empty. */
const owed = computed(() => props.entry.key === 'debts')
const name = computed(() => t(`capitalScreen.class.${props.entry.key}`))
const accounts = computed(() => props.entry.nodes.length)
</script>

<template>
  <CollapsibleTrigger
    class="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left"
    :class="interactiveVariants({ kind: 'row' })"
    :aria-label="t('capitalScreen.classes.toggle', { name })"
    data-capital-class-toggle
  >
    <IconBadge :icon="ICON[props.entry.key]" size="md" />
    <span class="grid min-w-0 flex-1 gap-1.5">
      <span class="flex items-baseline justify-between gap-3">
        <span class="min-w-0 truncate text-base font-medium">{{ name }}</span>
        <span class="shrink-0 text-base font-medium tabular-nums">
          <Money :amount="props.entry.total" :currency="props.currency" :decimals="0" />
        </span>
      </span>
      <span class="flex items-center gap-3 text-sm text-muted-foreground">
        <span class="w-24 shrink-0 truncate max-sm:hidden">{{ t('capitalScreen.classes.accounts', accounts) }}</span>
        <!-- The share of the capital: a fill that slides by transform, never a width (rule 17). -->
        <span class="relative h-1.5 min-w-8 flex-1 overflow-hidden rounded-full bg-muted" :class="owed && 'invisible'" aria-hidden="true">
          <span
            class="absolute inset-0 rounded-full"
            :class="FILL[props.entry.key]"
            :style="{ transform: `translateX(${Math.min(100, props.entry.pct) - 100}%)` }"
            data-capital-class-share
          />
        </span>
        <span class="w-10 shrink-0 text-right tabular-nums" :class="owed && 'invisible'">{{ formatPct(props.entry.pct, { decimals: 0 }) }}</span>
        <span
          class="shrink-0 truncate text-right tabular-nums sm:w-36"
          :class="props.change && (props.change.amount < 0 ? 'text-destructive' : props.change.amount > 0 ? 'text-success' : '')"
          data-capital-class-change
        >
          <!-- No change over the period reads as nothing, not «0 $ (0,0 %)». -->
          <template v-if="props.change && props.change.amount !== 0">
            <Money :amount="props.change.amount" :currency="props.currency" :decimals="0" signed />
            <span v-if="props.change.pct !== null" class="max-sm:hidden">
              ({{ formatPct(props.change.pct, { signed: true, decimals: 1 }) }})
            </span>
          </template>
        </span>
      </span>
    </span>
    <ChevronDown class="size-4.5 shrink-0 text-tertiary transition-transform" :class="props.open && 'rotate-180'" aria-hidden="true" />
  </CollapsibleTrigger>
</template>
