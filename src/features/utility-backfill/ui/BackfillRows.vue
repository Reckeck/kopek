<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { fromSumIssueText } from '@/shared/lib/from-sum-issue'
import { formatMonthKey, formatQuantity } from '@/shared/lib/format'

import type { BackfillLine } from '../lib/backfill-rows'

/** The months of the preview: was → now and the used with the unit, or why the month cannot be counted. */
const props = defineProps<{ lines: BackfillLine[]; unit: string; currency: string }>()
const { t, locale } = useI18n()
const quantity = (value: string) => formatQuantity(value, 2)
</script>

<template>
  <ul class="grid" data-backfill-rows>
    <li
      v-for="line in props.lines"
      :key="line.period"
      class="grid gap-0.5 border-b border-border py-2"
      :data-backfill-month="line.period"
    >
      <div class="flex min-h-9 items-center justify-between gap-3">
        <span class="text-body">{{ formatMonthKey(line.period) }}</span>
        <Money :amount="line.paid" :currency="props.currency" :decimals="2" class="text-sm text-muted-foreground" />
      </div>
      <p v-if="line.reading !== null" class="text-sm" data-backfill-reading>
        <span v-if="line.previous !== null" class="text-muted-foreground">{{ quantity(line.previous) }} → </span>
        <b>{{ quantity(line.reading) }}</b>
        <span v-if="line.consumption !== null" class="text-muted-foreground">
          · {{ t('utilityBackfill.used') }} {{ quantity(line.consumption) }} {{ props.unit }}
        </span>
      </p>
      <p v-else-if="line.issue" class="text-sm text-muted-foreground" data-backfill-issue>
        {{ fromSumIssueText(line.issue, t, locale) }}
      </p>
    </li>
  </ul>
</template>
