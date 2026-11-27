<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatMonthKey } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'

import type { MonthView } from '../../model/use-month-view'
import MonthFigure from './MonthFigure.vue'

/** The four figures over the columns (board 439638): left to the month's end, income, spent of the limits, saved. */
const props = defineProps<{ view: MonthView }>()
const { t } = useI18n()

const daily = computed(() => props.view.daily.data.value)
const pace = computed(() => props.view.pace.data.value)
const currency = computed(() => pace.value?.currency ?? daily.value?.currency)
</script>

<template>
  <div class="grid grid-cols-4 gap-6" data-tour="budget-figures">
    <!-- Opens «Темп месяца» (board 475196, «Бюджет › сводка месяца»). -->
    <RouterLink
      :to="{ name: 'money-pace' }"
      class="rounded-lg border border-transparent bg-success-soft p-5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      data-month-figure="left"
    >
      <MonthFigure :label="t('budgetScreen.leftUntil', { date: formatDayMonth(props.view.monthEnd.value) })">
        <Money v-if="props.view.left.value !== null" :amount="props.view.left.value" :currency="currency" :decimals="0" />
        <template v-else>—</template>
        <template v-if="daily" #note>
          {{ t(props.view.onPace.value ? 'budgetScreen.onPace' : 'budgetScreen.offPace') }} ·
          <Money :amount="daily.per_day" :currency="daily.currency" :decimals="0" /> {{ t('budgetScreen.perDay') }}
        </template>
      </MonthFigure>
    </RouterLink>
    <Card flush class="p-5" data-month-figure="income">
      <MonthFigure :label="t('budgetScreen.income')">
        <Money v-if="pace" :amount="pace.income.value" :currency="currency" :decimals="0" />
        <template v-else>—</template>
        <template #note>{{ formatMonthKey(props.view.month, { month: 'long' }) }}</template>
      </MonthFigure>
    </Card>
    <Card flush class="p-5" data-month-figure="spent">
      <MonthFigure :label="t('budgetScreen.spent')">
        <Money v-if="pace" :amount="pace.spent.value" :currency="currency" :decimals="0" />
        <template v-else>—</template>
        <template v-if="props.view.limits.value?.limit" #note>
          {{ t('budgetScreen.of') }} <Money :amount="props.view.limits.value.limit" :currency="props.view.limits.value.currency" :decimals="0" />
          {{ t('budgetScreen.ofLimits') }}
        </template>
      </MonthFigure>
    </Card>
    <Card flush class="p-5" data-month-figure="saved">
      <MonthFigure :label="t('budgetScreen.saved')">
        <Money v-if="pace" :amount="pace.saved.value" :currency="currency" :decimals="0" />
        <template v-else>—</template>
        <!-- The board names the account it went to; the month pace has only the sum, so the month stands there. -->
        <template #note>{{ formatMonthKey(props.view.month, { month: 'long' }) }}</template>
      </MonthFigure>
    </Card>
  </div>
</template>
