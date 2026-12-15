<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { formatMonthKey, formatPct } from '@/shared/lib/format'
import { MetricTile } from '@/shared/ui/metric-tile'

/** «Официальная за год» with the month it is for: it always spans a year and often lags behind the user's own figure. */
const props = defineProps<{ official: InflationReading }>()
const { t } = useI18n()
</script>

<template>
  <MetricTile :label="t('personalInflation.official')" :base-label="formatMonthKey(props.official.month)" data-personal-official>
    {{ formatPct(props.official.yoy_pct, { decimals: 1, signed: true }) }}
  </MetricTile>
</template>
