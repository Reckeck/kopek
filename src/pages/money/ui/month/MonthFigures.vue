<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatMonthKey } from '@/shared/lib/format'
import { cn } from '@/shared/lib/utils'
import { Card } from '@/shared/ui/card'

import type { MonthView } from '../../model/use-month-view'
import MonthFigure from './MonthFigure.vue'

/**
 * The four figures over the columns (board 439638): left to the month's end, income, spent of the limits, saved.
 * A closed month leads with its result instead («Итог октября»: what the limits have left or went over by), which
 * opens nothing: the month's pace is about the running month.
 */
const props = defineProps<{ view: MonthView }>()
const { t } = useI18n()

const daily = computed(() => props.view.daily.data.value)
const figures = computed(() => props.view.figures.value)
const currency = computed(() => figures.value?.currency ?? daily.value?.currency)
const monthName = computed(() => formatMonthKey(props.view.drawnMonth.value, { month: 'long' }))
const past = computed(() => props.view.isPast.value)
const result = computed(() => props.view.result.value)
const lead = computed(() => (past.value ? {} : { to: { name: 'money-pace' } }))
</script>

<template>
  <div class="grid grid-cols-4 gap-6" data-tour="budget-figures">
    <!-- The running month opens «Темп месяца» (board 475196, «Бюджет › сводка месяца»). -->
    <component
      :is="past ? 'div' : RouterLink"
      v-bind="lead"
      :class="
        cn(
          'rounded-lg border border-transparent p-5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
          result?.over ? 'bg-destructive-soft' : 'bg-success-soft',
        )
      "
      :data-month-figure="past ? 'result' : 'left'"
    >
      <MonthFigure v-if="past" :label="t(`budgetScreen.resultOf.${Number(props.view.drawnMonth.value.slice(5, 7))}`)">
        <Money v-if="result" :amount="result.amount" :currency="result.currency" :decimals="0" />
        <template v-else>—</template>
        <template v-if="result" #note>{{ t(result.over ? 'budgetScreen.overLimits' : 'budgetScreen.leftOfLimits') }}</template>
      </MonthFigure>
      <MonthFigure v-else :label="t('budgetScreen.leftUntil', { date: formatDayMonth(props.view.monthEnd.value) })">
        <Money v-if="props.view.left.value !== null" :amount="props.view.left.value" :currency="currency" :decimals="0" />
        <template v-else>—</template>
        <template v-if="daily" #note>
          {{ t(props.view.onPace.value ? 'budgetScreen.onPace' : 'budgetScreen.offPace') }} ·
          <Money :amount="daily.per_day" :currency="daily.currency" :decimals="0" /> {{ t('budgetScreen.perDay') }}
        </template>
      </MonthFigure>
    </component>
    <Card flush class="p-5" data-month-figure="income">
      <MonthFigure :label="t('budgetScreen.income')">
        <Money v-if="figures" :amount="figures.income" :currency="currency" :decimals="0" />
        <template v-else>—</template>
        <template #note>{{ monthName }}</template>
      </MonthFigure>
    </Card>
    <Card flush class="p-5" data-month-figure="spent">
      <MonthFigure :label="t('budgetScreen.spent')">
        <Money v-if="figures" :amount="figures.spent" :currency="currency" :decimals="0" />
        <template v-else>—</template>
        <template v-if="props.view.limits.value?.limit" #note>
          {{ t('budgetScreen.of') }} <Money :amount="props.view.limits.value.limit" :currency="props.view.limits.value.currency" :decimals="0" />
          {{ t('budgetScreen.ofLimits') }}
        </template>
      </MonthFigure>
    </Card>
    <Card flush class="p-5" data-month-figure="saved">
      <MonthFigure :label="t('budgetScreen.saved')">
        <Money v-if="figures" :amount="figures.saved" :currency="currency" :decimals="0" />
        <template v-else>—</template>
        <!-- The board names the account it went to; the month's figures have only the sum, so the month stands there. -->
        <template #note>{{ monthName }}</template>
      </MonthFigure>
    </Card>
  </div>
</template>
