<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth, formatMonthKey } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import type { PaceScenario } from '../../lib/pace-view'
import type { PaceView } from '../../model/use-pace-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'

/**
 * «Если тратить иначе» (boards 475205, 996696): spend evenly and end at zero, keep the last days' rate, or spend a
 * fifth less, and what each leaves on the month's last day: zero, a shortfall in red, or a rest carried into the next month.
 */
const props = defineProps<{ view: PaceView }>()
const { t } = useI18n()

const currency = computed(() => props.view.currency.value)
const nextMonth = computed(() => {
  const [year, month] = props.view.month.split('-').map(Number)
  return formatMonthKey(`${month === 12 ? year + 1 : year}-${String((month % 12) + 1).padStart(2, '0')}`, { month: 'long' })
})
/** Within half a unit of zero the month simply ends at zero. */
const outcome = (scenario: PaceScenario): 'zero' | 'short' | 'rest' => (Math.abs(scenario.end) < 0.5 ? 'zero' : scenario.end < 0 ? 'short' : 'rest')
const TONE = { zero: 'text-foreground', short: 'text-destructive', rest: 'text-success' } as const
const rows = computed(() => (props.view.scenarios.value ?? []).map((scenario) => ({ scenario, outcome: outcome(scenario) })))
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="pace-scenarios" data-pace-scenarios>
    <BudgetCardHeader :title="t('budgetPace.scenarios')" />
    <SectionState
      :loading="props.view.calendar.isPending.value"
      :error="props.view.calendar.error.value"
      :empty="!props.view.scenarios.value"
      :empty-title="t('budgetPace.noScenarios')"
      compact
      :rows="3"
      @retry="props.view.calendar.refetch()"
    >
      <ul class="px-4 pb-3">
        <li
          v-for="{ scenario, outcome: result } in rows"
          :key="scenario.kind"
          class="flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0"
          :data-pace-scenario="scenario.kind"
        >
          <span class="min-w-0 text-muted-foreground">
            <i18n-t :keypath="`budgetPace.scenario.${scenario.kind}`" :plural="scenario.kind === 'recent' ? scenario.days : undefined" tag="span">
              <template #amount><Money :amount="scenario.perDay" :currency="currency" :decimals="0" /></template>
              <template #count>{{ scenario.days }}</template>
            </i18n-t>
          </span>
          <span class="shrink-0 font-medium tabular-nums" :class="TONE[result]">
            <template v-if="result === 'zero'">
              <i18n-t keypath="budgetPace.endZero" tag="span">
                <template #amount><Money :amount="0" :currency="currency" :decimals="0" /></template>
                <template #date>{{ formatDayMonth(props.view.monthEnd.value) }}</template>
              </i18n-t>
            </template>
            <Money v-else-if="result === 'short'" :amount="scenario.end" :currency="currency" :decimals="0" />
            <i18n-t v-else keypath="budgetPace.endRest" tag="span">
              <template #amount><Money :amount="scenario.end" :currency="currency" :decimals="0" signed /></template>
              <template #month>{{ nextMonth }}</template>
            </i18n-t>
          </span>
        </li>
      </ul>
    </SectionState>
  </Card>
</template>
