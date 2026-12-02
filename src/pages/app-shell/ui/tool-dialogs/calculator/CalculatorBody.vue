<script setup lang="ts">
import { ref } from 'vue'
import { CircleHelp } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

import { ScenarioBar, useScenarioAccess } from '@/features/calc-scenario-manage'
import { GoalDialog, type GoalFromCalc } from '@/features/goal-edit'
import { COMPARE_FACTOR, InvestCalculatorForm, useInvestCalc } from '@/features/invest-calculator'
import { useAreas } from '@/shared/lib/areas'
import { CALCULATOR_TOUR, useTour } from '@/shared/lib/tour'
import { Button } from '@/shared/ui/button'
import { calculatorScenario } from '@/shared/lib/tools'
import { formatPct } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { type CompareLine, CompareMenu, InvestResult, useCompareLines } from '@/widgets/invest-result'

const { t } = useI18n()
const calc = useInvestCalc()
const tour = useTour()
/** «Как пользоваться»: the calculator's own tour, over the open dialog. */
const showTour = () => tour.start(CALCULATOR_TOUR)
const phone = useIsPhone()
/** Saved scenarios and the comparison are the advanced level's; at the simple level only those already saved stay. */
const areas = useAreas()
const scenarios = useScenarioAccess(() => areas.on.value.advanced)

/** The open scenario: a goal card or a link asks for it by `openCalculator(id)`; the bar changes it in place. */
const scenarioId = calculatorScenario

/** `Compare`: the variants follow the form, the saved scenarios run with their own parameters. */
const compare = useCompareLines(
  () => scenarioId.value,
  () => calc.outcome.data.value?.input ?? null,
  (variant, input) =>
    variant === 'more_rate'
      ? t('invest.compareWith.rate', { pct: formatPct(Number(input.rate_pct), { decimals: Number.isInteger(Number(input.rate_pct)) ? 0 : 2 }) })
      : t('invest.compareWith.contribution', { pct: formatPct((COMPARE_FACTOR - 1) * 100, { decimals: 0 }) }),
)

/** An opened line leaves the comparison: it is the run on the form now. */
function openCompared(target: CompareLine['open']) {
  if ('variant' in target) {
    calc.applyCompare(target.variant)
    compare.picked.value = compare.picked.value.filter((key) => key !== `variant:${target.variant}`)
  } else {
    scenarioId.value = target.scenario
    compare.picked.value = compare.picked.value.filter((key) => key !== `scenario:${target.scenario}`)
  }
}

const goalOpen = ref(false)
const goalDraft = ref<GoalInput | null>(null)
const goalFrom = ref<GoalFromCalc | null>(null)

function load(scenario: CalcScenario) {
  calc.load(scenario.input, scenario.source, scenario.prefilled_at)
  calc.calculate()
}

const bar = ref<InstanceType<typeof ScenarioBar> | null>(null)
/** A found contribution goes into the form first: the goal then saves with the amount the answer named. */
function wantGoal() {
  const solved = calc.outcome.data.value?.solved
  if (solved?.reachable && solved.unknown === 'contribution') calc.acceptSolved()
  bar.value?.createGoal()
}

function openGoal(draft: GoalInput) {
  goalDraft.value = draft
  goalFrom.value = { scenario: draft.name, initial: calc.outcome.data.value?.input.initial ?? '0' }
  goalOpen.value = true
}
</script>

<template>
  <!-- One reading column (owner, 27.11): the scenario bar, the form, then the result under it, in a dialog since 2026-12-02. -->
  <div class="@container grid gap-4" data-calculator>
    <ScenarioBar
      ref="bar"
      v-model:scenario-id="scenarioId"
      :snapshot="calc.snapshot"
      :goal-button="!phone"
      :scenarios="scenarios"
      @load="load"
      @goal="openGoal"
      @want-goal="wantGoal"
    >
      <template #actions>
        <Button variant="ghost" size="icon" :aria-label="t('calculator.tourHelp')" :title="t('calculator.tourHelp')" data-calc-tour @click="showTour">
          <CircleHelp class="size-5" />
        </Button>
        <CompareMenu v-if="scenarios" :compare="compare" />
      </template>
    </ScenarioBar>
    <InvestCalculatorForm :calc="calc" />
    <InvestResult :calc="calc" :compare="compare" @goal="wantGoal" @open="openCompared" />
    <GoalDialog v-model:open="goalOpen" :draft="goalDraft" :from-calc="goalFrom" />
  </div>
</template>
