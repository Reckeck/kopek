<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { protocolLabel } from '@/entities/crypto-position'
import { Money } from '@/entities/currency'
import { CHAIN_LABELS } from '@/shared/lib/chains'
import { formatDayMonth, formatPct } from '@/shared/lib/format'

/**
 * The result card of a position (boards 383915, 384058): «Чистый итог» on a tint of its sign, where it lives and since
 * when under it, then «Вложено по цене депозита» and «Стоимость» side by side. A figure nobody knows is a dash; an
 * approximate one carries «≈».
 */
const props = defineProps<{ position: CryptoPositionView }>()
const { t } = useI18n()

const has = (value: string | null | undefined): value is string => value !== undefined && value !== null
const net = computed(() => (has(props.position.net_usd) ? Number(props.position.net_usd) : null))
const tint = computed(() => {
  if (net.value === null) return 'bg-muted'
  return net.value < 0 ? 'bg-destructive-soft' : 'bg-success-soft'
})
/** «Uniswap v3 · открыта 12 августа · APR 14,2 %» for a pool; «Aave v3 · Ethereum · открыта 3 марта» for a loan. */
const meta = computed(() => {
  const { position } = props
  const parts = [protocolLabel(position.protocol)]
  if (position.kind !== 'pool') parts.push(CHAIN_LABELS[position.chain])
  if (position.opened_at) parts.push(t('positionScreen.opened', { date: formatDayMonth(position.opened_at) }))
  if (position.closed_at) parts.push(t('positionScreen.closed', { date: formatDayMonth(position.closed_at) }))
  if (has(position.apr) && position.kind !== 'lending')
    parts.push(t('positionScreen.apr', { rate: formatPct(Number(position.apr) * 100, { decimals: 1 }) }))
  return parts.join(' · ')
})
</script>

<template>
  <div class="grid gap-4 rounded-3xl p-5" :class="tint" data-tour="position-hero" data-position-hero>
    <div class="grid min-w-0 gap-0.5">
      <p class="text-sm text-muted-foreground">{{ t('positionScreen.net') }}</p>
      <p class="figure" data-position-hero-net>
        <template v-if="net !== null">
          <template v-if="props.position.approximate">≈ </template>
          <Money :amount="net" currency="USD" :decimals="0" signed />
        </template>
        <template v-else>—</template>
      </p>
      <p class="truncate text-sm text-muted-foreground">{{ meta }}</p>
    </div>
    <div class="flex flex-wrap gap-x-4 gap-y-2">
      <div class="grid gap-0.5">
        <p class="text-sm text-muted-foreground">{{ t('positionScreen.putIn') }}</p>
        <p class="figure">
          <Money v-if="has(props.position.put_in_usd)" :amount="props.position.put_in_usd" currency="USD" :decimals="0" />
          <template v-else>—</template>
        </p>
      </div>
      <div class="grid gap-0.5">
        <p class="text-sm text-muted-foreground">{{ t('positionScreen.value') }}</p>
        <p class="figure">
          <Money v-if="has(props.position.value_usd)" :amount="props.position.value_usd" currency="USD" :decimals="0" />
          <template v-else>—</template>
        </p>
      </div>
    </div>
  </div>
</template>
