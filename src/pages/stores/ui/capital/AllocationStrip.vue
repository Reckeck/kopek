<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { AccountGroupKey } from '@/entities/store'
import { formatPct } from '@/shared/lib/format'
import { ChartLegend, type ChartLegendTone } from '@/shared/ui/chart-legend'

import type { CapitalShare } from '../../lib/capital-shares'

/**
 * Chart/Allocation strip (boards 441287, 441799): one 10 px bar split by the account groups, 2 px apart, and the
 * legend «Имущество 76,5 %» under it. Colours are the chart tokens of the groups.
 */
const props = defineProps<{ shares: CapitalShare[] }>()
const { t } = useI18n()

const TONE: Record<AccountGroupKey, ChartLegendTone> = {
  property: 'property',
  crypto: 'crypto',
  savings: 'accent',
  everyday: 'bank',
  other: 'reference',
}
const FILL: Record<AccountGroupKey, string> = {
  property: 'bg-chart-property',
  crypto: 'bg-chart-crypto',
  savings: 'bg-chart-accent',
  everyday: 'bg-chart-bank',
  other: 'bg-chart-reference',
}
const legend = computed(() =>
  props.shares.map((share) => ({
    label: `${t(`accountsScreen.group.${share.key}`)} ${formatPct(share.pct, { decimals: 1 })}`,
    tone: TONE[share.key],
  })),
)
</script>

<template>
  <div v-if="props.shares.length" class="grid gap-2" data-capital-allocation>
    <div class="flex h-2.5 gap-0.5" role="img" :aria-label="legend.map((item) => item.label).join(', ')">
      <span
        v-for="share in props.shares"
        :key="share.key"
        class="min-w-1 rounded-[3px]"
        :class="FILL[share.key]"
        :style="{ flexGrow: share.pct, flexBasis: 0 }"
        :data-capital-share="share.key"
      />
    </div>
    <ChartLegend :items="legend" />
  </div>
</template>
