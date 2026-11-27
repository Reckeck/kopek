<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatChartSpan, spanDelta, spanIndexes, spanOperations } from '@/shared/lib/chart-span'
import { useChartSpan } from '@/shared/lib/use-chart-span'
import { Card } from '@/shared/ui/card'
import { ChartSpanHead, ChartSpanLink } from '@/shared/ui/chart-span'
import { SectionState } from '@/shared/ui/section-state'

import type { PeopleDebtsData } from '../model/use-people-debts'
import DebtsChart from './DebtsChart.vue'
import PeopleCardHeader from './PeopleCardHeader.vue'

/**
 * «Долги по месяцам» (boards 858694, 1013997): the balance with people now, the chart and its legend. Months dragged on
 * the chart turn the subtitle into what the balance did over them, with a link to the debt operations of those months.
 * `more`: the head links to «Долги» (the section on «Люди», owner 27.11 Q34).
 */
const props = defineProps<{ debts: PeopleDebtsData; more?: boolean }>()
const { t, locale } = useI18n()
const { span } = useChartSpan()
const spanned = computed(() => {
  const months = props.debts.months.value
  const ends = spanIndexes(
    months.map((month) => month.month),
    span.value,
  )
  if (!span.value || !ends) return null
  const { amount } = spanDelta(
    months.map((month) => month.balance),
    ends.first,
    ends.last,
  )
  return { amount, label: formatChartSpan(span.value, locale.value), to: spanOperations(span.value, { debt_only: true }) }
})

const balance = computed(() => props.debts.people.totals.value.owedToMe - props.debts.people.totals.value.iOwe)
const LEGEND = [
  { key: 'owedToMe', mark: 'size-2.5 rounded-xs bg-chart-income' },
  { key: 'iOwe', mark: 'size-2.5 rounded-xs bg-chart-over' },
  { key: 'balance', mark: 'w-3.5 border-t-2 border-foreground' },
] as const
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="debts-months" data-debts-months>
    <PeopleCardHeader
      :title="t('peopleScreen.debts.months')"
      :link="props.more ? t('peopleScreen.debts.more') : undefined"
      :to="props.more ? { name: 'people-debts' } : undefined"
    >
      <template #subtitle>
        <ChartSpanHead v-if="spanned" as="span" :label="spanned.label" class="h-4" @clear="span = null">
          <Money :amount="spanned.amount" :currency="props.debts.people.currency.value" :decimals="0" signed />
        </ChartSpanHead>
        <template v-else>
          {{ t('peopleScreen.debts.balance') }} <Money :amount="balance" :currency="props.debts.people.currency.value" :decimals="0" signed />
        </template>
      </template>
    </PeopleCardHeader>
    <SectionState
      :loading="props.debts.debts.isPending.value || props.debts.people.pending.value"
      :error="props.debts.debts.error.value"
      skeleton="chart"
      compact
      @retry="props.debts.debts.refetch()"
    >
      <div class="grid gap-3 px-4 pb-4">
        <DebtsChart v-model:span="span" :debts="props.debts" />
        <ChartSpanLink v-if="spanned" :to="spanned.to" class="-my-1" />
        <ul class="flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-muted-foreground">
          <li v-for="item in LEGEND" :key="item.key" class="flex h-4 items-center gap-1.5">
            <span :class="item.mark" aria-hidden="true" />{{ t(`peopleScreen.debts.legend.${item.key}`) }}
          </li>
        </ul>
      </div>
    </SectionState>
  </Card>
</template>
