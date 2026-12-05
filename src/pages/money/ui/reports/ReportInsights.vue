<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { formatMonthKey, formatPct } from '@/shared/lib/format'
import { Badge } from '@/shared/ui/badge'

import { insightLines } from '../../lib/reports-view'

/** The facts a report states, as chips: the sentences are the core's insight codes, their sums drawn by `<Money>`. */
const props = defineProps<{ insights: Insight[] | undefined; currency: string }>()
const { t } = useI18n()
const categories = useCategories()
const lines = computed(() => insightLines(props.insights))
const MONTH = /^\d{4}-\d{2}$/
const subject = (value: string | null) => {
  if (!value) return ''
  return MONTH.test(value) ? formatMonthKey(value, { month: 'long' }) : categoryKeyLabel(value, categories.data.value, t)
}
</script>

<template>
  <ul v-if="lines.length" class="flex flex-wrap gap-2" data-report-insights>
    <li v-for="line in lines" :key="line.fact.code">
      <Badge variant="neutral" class="h-auto whitespace-normal py-1 font-medium">
        <i18n-t :keypath="line.key" tag="span">
          <template #amount><Money :amount="line.fact.amount" :currency="props.currency" :decimals="0" /></template>
          <template #pct>{{ formatPct(Math.abs(Number(line.fact.pct ?? 0)), { decimals: 0 }) }}</template>
          <template #subject>{{ subject(line.fact.subject) }}</template>
        </i18n-t>
      </Badge>
    </li>
  </ul>
</template>
