<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { numberFormat } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'

import { holdComparison, positionBreakdown } from '../lib/position-breakdown'
import PositionCardHead from './PositionCardHead.vue'
import PositionField from './PositionField.vue'

/**
 * «Как сложился чистый итог» (boards 383915, 384058): the rows that add up to the net result, the result itself in ink,
 * and for a pool the comparison with simply holding — for reference, outside the sum.
 */
const props = defineProps<{ position: CryptoPositionView }>()
const { t } = useI18n()

const rows = computed(() => positionBreakdown(props.position))
const hold = computed(() => holdComparison(props.position))
const ratio = computed(() =>
  hold.value?.ratio === null || hold.value === null ? '' : numberFormat({ minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(hold.value.ratio),
)
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="position-breakdown" data-position-breakdown>
    <PositionCardHead :title="t('positionScreen.breakdown.title')" />
    <div class="grid px-4 pb-3">
      <PositionField v-for="row in rows" :key="row.key" :label="t(`positionScreen.breakdown.${row.key}`)" :data-breakdown="row.key">
        <template v-if="row.value === null">—</template>
        <Money v-else :amount="row.value" currency="USD" :decimals="0" signed :colored="row.key !== 'net'" />
      </PositionField>
      <i18n-t v-if="hold" keypath="positionScreen.hold" tag="p" class="pt-3 text-xs text-muted-foreground" data-position-hold>
        <template #loss><Money :amount="hold.loss" currency="USD" :decimals="0" signed /></template>
        <template #ratio>{{ ratio }}</template>
      </i18n-t>
    </div>
  </Card>
</template>
