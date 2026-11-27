<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { positionTitle } from '@/entities/crypto-position'
import { Money } from '@/entities/currency'
import { formatPct } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'

import { positionYield } from '../lib/positions-overview'

/**
 * «Доходность» (owner, 27.11): the rate of the open positions weighted by what went in, the fees earned and what
 * accrued, the gas spent, and the best and the worst position — each opens its screen.
 */
const props = defineProps<{ positions: CryptoPositionView[] }>()
const { t } = useI18n()

const stats = computed(() => positionYield(props.positions))
const extremes = computed(() =>
  (
    [
      ['best', stats.value.best],
      ['worst', stats.value.worst],
    ] as const
  ).flatMap(([key, position]) => (position ? [{ key, position }] : [])),
)
const ROW = 'flex min-h-11 items-center justify-between gap-3 border-b border-border py-2.5 text-sm'
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="defi-yield" data-positions-yield>
    <div class="flex min-h-14 items-center px-4 pt-2">
      <h3 class="min-w-0 truncate text-base font-medium">{{ t('cryptoTrack.overview.yield') }}</h3>
    </div>
    <div class="grid grid-cols-1 px-4 pb-3">
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('cryptoTrack.overview.apr') }}</span>
        <span class="font-medium tabular-nums">{{ stats.apr === null ? '—' : formatPct(stats.apr, { decimals: 1 }) }}</span>
      </div>
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('cryptoTrack.overview.fees') }}</span>
        <span class="font-medium tabular-nums"><Money :amount="stats.fees" currency="USD" :decimals="0" signed colored /></span>
      </div>
      <div v-if="stats.accrued" :class="ROW">
        <span class="text-muted-foreground">{{ t('cryptoTrack.overview.accrued') }}</span>
        <span class="font-medium tabular-nums"><Money :amount="stats.accrued" currency="USD" :decimals="0" signed colored /></span>
      </div>
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('cryptoTrack.overview.gas') }}</span>
        <span class="font-medium tabular-nums"><Money :amount="-stats.gas" currency="USD" :decimals="0" signed colored /></span>
      </div>
      <RouterLink
        v-for="entry in extremes"
        :key="entry.key"
        :to="{ name: 'capital-position', params: { id: entry.position.id } }"
        class="-mx-4 flex min-h-11 items-center gap-3 border-b border-border px-4 py-2.5 text-sm outline-none focus-visible:ring-2
          focus-visible:ring-ring focus-visible:ring-inset pointer-fine:hover:bg-muted/50"
        :data-positions-extreme="entry.key"
      >
        <span class="shrink-0 text-muted-foreground">{{ t(`cryptoTrack.overview.${entry.key}`) }}</span>
        <span class="min-w-0 flex-1 truncate text-right font-medium">{{ positionTitle(entry.position) }}</span>
        <span class="shrink-0 font-medium tabular-nums">
          <Money :amount="entry.position.net_usd ?? 0" currency="USD" :decimals="0" signed colored />
        </span>
        <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
      </RouterLink>
    </div>
  </Card>
</template>
