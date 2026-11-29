<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatAsOf } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'

import type { AssetView } from '../model/use-asset-view'
import AssetCardHead from './AssetCardHead.vue'

/**
 * «Цена» (board 1017793): today's price with its time and source in plain sight, the average buy, the result not yet
 * taken, and whether the user set a price of their own. A figure nobody knows is a dash.
 */
const props = defineProps<{ view: AssetView }>()
const { t } = useI18n()

const SOURCES: Record<string, string> = { coingecko: 'CoinGecko', coincap: 'CoinCap', binance: 'Binance', bybit: 'Bybit' }
const held = computed(() => props.view.holdings.data.value?.rows[0] ?? null)
const totals = computed(() => props.view.totals.value)
const currency = computed(() => props.view.currency.value)
/** «14:02, CoinGecko»; a hand-set or pegged price says so instead. */
const stamp = computed(() => {
  const info = held.value?.price_info
  if (!info) return ''
  if (info.origin === 'manual') return t('assetScreen.price.manual')
  if (info.origin === 'peg') return t('assetScreen.price.peg')
  const source = info.source ? (SOURCES[info.source] ?? info.source) : ''
  return [info.at ? formatAsOf(info.at) : '', source].filter(Boolean).join(', ')
})
const own = computed(() => held.value?.price_info.origin === 'manual')
const ROW = 'flex min-h-11 items-center justify-between gap-3 border-b border-border py-2.5 text-sm'
</script>

<template>
  <Card v-if="held" flush class="overflow-hidden" data-tour="asset-price" data-asset-price>
    <AssetCardHead :title="t('assetScreen.price.title')" />
    <div class="grid px-4 pb-3">
      <div :class="ROW" data-asset-price-now>
        <span class="text-muted-foreground">{{ t('assetScreen.price.now') }}</span>
        <span class="min-w-0 truncate text-right font-medium tabular-nums">
          <Money :amount="held.price_base" :currency="currency" /><template v-if="stamp"> · {{ stamp }}</template>
        </span>
      </div>
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('assetScreen.price.average') }}</span>
        <span class="font-medium tabular-nums">
          <Money v-if="totals?.averageBuy != null" :amount="totals.averageBuy" :currency="currency" />
          <template v-else>—</template>
        </span>
      </div>
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('assetScreen.price.unrealized') }}</span>
        <span class="font-medium tabular-nums">
          <Money v-if="totals?.unrealized != null" :amount="totals.unrealized" :currency="currency" :decimals="0" signed colored />
          <template v-else>—</template>
        </span>
      </div>
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('assetScreen.price.own') }}</span>
        <span class="font-medium tabular-nums" :class="!own && 'text-muted-foreground'">
          <Money v-if="own" :amount="held.price_base" :currency="currency" />
          <template v-else>{{ t('assetScreen.price.ownNone') }}</template>
        </span>
      </div>
    </div>
  </Card>
</template>
