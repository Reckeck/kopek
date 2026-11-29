<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { positionResult } from '@/entities/crypto-position'
import { Money } from '@/entities/currency'
import { formatPct } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { ChartLegend, type ChartLegendTone } from '@/shared/ui/chart-legend'

import { protocolShares } from '../lib/positions-overview'
import PositionsChart from './PositionsChart.vue'

/**
 * «Результат по всем позициям» as a card (owner, 27.11, beyond board 1020853): the net result of the open positions,
 * «вложено → сейчас» under it, and the open value split by protocol as one strip with its legend — the same strip
 * as the capital's allocation.
 */
const props = defineProps<{ positions: CryptoPositionView[] }>()
const { t } = useI18n()

const result = computed(() => positionResult(props.positions))
const shares = computed(() => protocolShares(props.positions))
const TONES: { tone: ChartLegendTone; fill: string }[] = [
  { tone: 'crypto', fill: 'bg-chart-crypto' },
  { tone: 'accent', fill: 'bg-chart-accent' },
  { tone: 'bank', fill: 'bg-chart-bank' },
  { tone: 'property', fill: 'bg-chart-property' },
  { tone: 'reference', fill: 'bg-chart-reference' },
]
const parts = computed(() =>
  shares.value.map((share, index) => ({
    ...share,
    ...(TONES[index] ?? TONES[TONES.length - 1]),
    text: `${share.label || t('cryptoTrack.overview.other')} ${formatPct(share.pct, { decimals: 1 })}`,
  })),
)
const legend = computed(() => parts.value.map((part) => ({ label: part.text, tone: part.tone })))
</script>

<template>
  <Card flush class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 rounded-3xl p-5" data-tour="defi-net" data-positions-total>
    <div class="grid gap-0.5">
      <p class="text-sm text-muted-foreground">{{ t('cryptoTrack.result.title') }}</p>
      <p class="figure"><Money :amount="result.net" currency="USD" :decimals="0" signed /></p>
      <p class="truncate text-sm font-medium tabular-nums" :class="result.net < 0 ? 'text-destructive' : 'text-success'">
        {{ t('cryptoTrack.result.invested') }} <Money :amount="result.invested" currency="USD" :decimals="0" /> ·
        {{ t('cryptoTrack.result.now') }} <Money :amount="result.value" currency="USD" :decimals="0" />
      </p>
    </div>
    <PositionsChart />
    <div v-if="parts.length" class="grid gap-2 pt-2" data-positions-split>
      <div class="flex h-2.5 gap-0.5" role="img" :aria-label="legend.map((item) => item.label).join(', ')">
        <span
          v-for="part in parts"
          :key="part.key"
          class="min-w-1 rounded-[3px]"
          :class="part.fill"
          :style="{ flexGrow: part.pct, flexBasis: 0 }"
          :data-positions-share="part.key"
        />
      </div>
      <ChartLegend v-if="legend.length > 1" :items="legend" />
      <p v-else class="text-xs text-muted-foreground">{{ legend[0]?.label }}</p>
    </div>
  </Card>
</template>
