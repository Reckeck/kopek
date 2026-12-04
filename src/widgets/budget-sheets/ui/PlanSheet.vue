<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import BudgetSettings from './BudgetSettings.vue'
import FixedCosts from './FixedCosts.vue'
import { call } from '@/shared/api/ipc'
import { useAreas } from '@/shared/lib/areas'
import { Dialog } from '@/shared/ui/dialog'

import { planFormula } from '../lib/sheets-view'
import { settingsPartShown } from '../lib/settings-parts'
import PlanCarryOver from './PlanCarryOver.vue'
import PlanFormulaStrip from './PlanFormulaStrip.vue'
import PlanRegularLines from './PlanRegularLines.vue'
import PlanSetAside from './PlanSetAside.vue'

/**
 * «План месяца» (mockup «Бюджет — подменю»): how the sum for flexible spending comes out of the income — the strip
 * income − fixed − put aside = flexible, then the income, the fixed payments (and the utilities when some are on), what is
 * put aside (share, emergency fund, envelopes) and what the month's remainder does.
 */
const props = defineProps<{ month: string }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
const areas = useAreas()
const calendar = useQuery({
  queryKey: computed(() => ['calendar', props.month]),
  queryFn: () => call<CalendarMonth>('get_calendar', { month: props.month }),
  enabled: open,
  placeholderData: keepPreviousData,
})
const utilities = useQuery({ queryKey: ['utilities'], queryFn: () => call<UtilityItem[]>('list_utility_items'), enabled: open })
const formula = computed(() => planFormula(calendar.data.value?.pool))
const hasBills = computed(() => (utilities.data.value ?? []).some((item) => item.active))
const showCarry = computed(() =>
  settingsPartShown('carry', { advanced: areas.on.value.advanced, hasBills: false, hasFund: false, hasEnvelopes: false }),
)
const SECTION = 'pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase'
</script>

<template>
  <Dialog v-model:open="open" plain size="sheet" overlay="budget-plan" :title="t('budgetSheets.plan.title')" :description="t('budgetSheets.plan.lead')">
    <div class="grid gap-5" data-budget-plan>
      <PlanFormulaStrip v-if="formula && calendar.data.value" :formula="formula" :currency="calendar.data.value.currency" />
      <section>
        <h3 :class="SECTION">{{ t('budgetSheets.plan.income') }}</h3>
        <PlanRegularLines flow="income" :empty-text="t('budgetSheets.plan.incomeNone')" data-plan-income />
      </section>
      <section>
        <h3 :class="SECTION">{{ t('budgetSheets.plan.fixedTitle') }}</h3>
        <PlanRegularLines flow="expense" :empty-text="t('budgetSheets.plan.fixedNone')" data-plan-fixed />
        <FixedCosts v-if="hasBills" class="mt-2" />
      </section>
      <section>
        <h3 :class="SECTION">{{ t('budgetSheets.plan.setAside') }}</h3>
        <PlanSetAside />
      </section>
      <section v-if="showCarry" data-plan-carry>
        <h3 :class="SECTION">{{ t('budgetSheets.plan.leftover') }}</h3>
        <PlanCarryOver />
      </section>
      <section>
        <h3 :class="SECTION">{{ t('budgetSheets.plan.moreTitle') }}</h3>
        <BudgetSettings />
      </section>
    </div>
  </Dialog>
</template>
