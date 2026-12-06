<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { type ReportBasis, useReportBasisStore } from '@/shared/store'

import type { BasisDiff } from '../lib/basis-diff'

/**
 * What the reading changes in the shown month (budget rework W3c): under the reading bar, the chosen reading against
 * the other one — how much more or less income and spending it counts and how many operations belong to other
 * months — or that both readings agree. Rows whose sum differs carry the other reading's sum themselves.
 */
const props = defineProps<{ diff: BasisDiff; other: ReportBasis; currency: string }>()
const { t } = useI18n()
const reading = useReportBasisStore()
const parts = computed(() =>
  (['income', 'spent'] as const).filter((key) => Math.abs(props.diff[key]) >= 0.5).map((key) => ({ key, value: props.diff[key] })),
)
</script>

<template>
  <p class="text-sm text-muted-foreground" data-basis-note :data-basis="reading.basis" :data-basis-differs="!props.diff.same || undefined">
    <template v-if="props.diff.same">{{ t('reportBasis.note.same') }}</template>
    <template v-else>
      <span class="font-medium text-foreground">{{ t(`reportBasis.${reading.basis}`) }}:</span>
      <template v-for="(part, index) in parts" :key="part.key">
        <template v-if="index">, </template>
        {{ t(`reportBasis.note.${part.key}`) }}
        <span class="font-medium text-foreground tabular-nums" :data-basis-delta="part.key">
          {{ part.value > 0 ? '+' : '−' }}<Money :amount="Math.abs(part.value)" :currency="props.currency" :decimals="0" />
        </span>
      </template>
      <template v-if="!parts.length">{{ t('reportBasis.note.rows') }}</template>
      {{ t('reportBasis.note.against', { basis: t(`reportBasis.${props.other}`) }) }}
      <template v-if="props.diff.moved.length">
        · <span data-basis-moved>{{ t('reportBasis.note.moved', props.diff.moved.length) }}</span>
      </template>
    </template>
  </p>
</template>
