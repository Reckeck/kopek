<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { ChartRange } from '@/shared/lib/chart-span'
import { ChartRangeSwitch } from '@/shared/ui/chart-span'

import { CAPITAL_RANGES, type CapitalRange } from '../../lib/capital-chart'

/** Chart/Range switch of the capital card: 1М · 3М · 1Г · Всё · Период…. */
const range = defineModel<ChartRange<CapitalRange>>({ required: true })
const { t } = useI18n()
const items = computed(() => CAPITAL_RANGES.map((value) => ({ value, label: t(`accountScreen.history.ranges.${value}`) })))
</script>

<template>
  <ChartRangeSwitch
    :model-value="range"
    :items="items"
    size="sm"
    item-class="px-2.5 text-xs"
    :label="t('capitalScreen.range')"
    @update:model-value="(value) => (range = value as ChartRange<CapitalRange>)"
  />
</template>
