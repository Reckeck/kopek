<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQuery } from '@tanstack/vue-query'
import { ChartColumn, Copy } from 'lucide-vue-next'

import { useBudgetRows } from '@/widgets/budget-list'
import { type LimitsFillSource, limitsFill, useCategoryHistory, useLimitsFill } from '@/features/budget-edit'
import { Money } from '@/entities/currency'
import { call } from '@/shared/api/ipc'
import { numberFormat } from '@/shared/lib/format'
import { currentMonth, shiftMonth } from '@/shared/lib/period'
import { Button } from '@/shared/ui/button'

import { freeAfterLimits } from '../lib/limits-view'
import { monthLimits } from '../lib/month-view'

/**
 * Over the month's limits (board 528012): «Свободно после лимитов» — the income less the limits and the savings plan —
 * and the chips that set every limit from history: «Как в октябре», «По среднему».
 */
const { t } = useI18n()
const month = currentMonth()
const calendar = useQuery({ queryKey: ['calendar', month], queryFn: () => call<CalendarMonth>('get_calendar', { month }) })
const budgets = useBudgetRows()
const limits = computed(() => monthLimits(budgets.rows.value.flatMap((row) => (row.status ? [row.status] : []))))
const summary = computed(() => freeAfterLimits(calendar.data.value?.pool, calendar.data.value?.currency, limits.value))
const currency = computed(() => limits.value?.currency ?? null)
const { histories } = useCategoryHistory(currency)
const fill = useLimitsFill()
const plain = (value: number) => numberFormat({ maximumFractionDigits: 0 }).format(value)
const previous = t(`limitEditor.like.${Number(shiftMonth(month, -1).slice(5, 7))}`)

const fills = (source: LimitsFillSource) =>
  limitsFill(
    budgets.rows.value.map((row) => row.budget),
    histories.value,
    source,
  )
/** A chip with nothing to change (no history, or every limit already there) stays off. */
const idle = computed(() => ({ last: !fills('last').length, average: !fills('average').length }))
function apply(source: LimitsFillSource) {
  fill.mutate({ fills: fills(source), label: source === 'last' ? previous : t('limitsFill.average') })
}
</script>

<template>
  <div class="grid gap-3" data-limits-summary>
    <section class="grid gap-0.5 rounded-xl border border-border bg-card p-5" data-limits-free>
      <p class="text-sm text-muted-foreground">{{ t('limitsFill.free') }}</p>
      <p class="figure truncate">
        <Money v-if="summary" :amount="summary.free" :currency="calendar.data.value?.currency" :decimals="0" />
        <template v-else>—</template>
      </p>
      <p class="min-h-5 text-sm text-muted-foreground tabular-nums">
        <template v-if="summary">
          {{ t('limitsFill.formula', { income: plain(summary.income), limits: plain(summary.limits), savings: plain(summary.savings) }) }}
        </template>
      </p>
    </section>
    <div class="flex flex-wrap gap-2">
      <Button variant="chip" class="h-9 bg-card px-3 text-sm" :disabled="fill.isPending.value || idle.last" data-limits-fill="last" @click="apply('last')">
        <Copy class="size-4.5" />{{ previous }}
      </Button>
      <Button variant="chip" class="h-9 bg-card px-3 text-sm" :disabled="fill.isPending.value || idle.average" data-limits-fill="average" @click="apply('average')">
        <ChartColumn class="size-4.5" />{{ t('limitsFill.average') }}
      </Button>
    </div>
  </div>
</template>
