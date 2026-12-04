<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus, X } from 'lucide-vue-next'

import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { OptionPicker } from '@/shared/ui/option-picker'

import { FREQS, newStage } from '../model/calc-form'
import type { InvestCalc } from '../model/use-invest-calc'

/**
 * Contribution stages, one row each: the first runs from the start, each next
 * one replaces it from its year — a «step-up» plan (10 000 now, 20 000 from year 3).
 * In the `Contribution` mode the amount is what the calculator looks for.
 */
const props = defineProps<{ calc: InvestCalc }>()

const { t } = useI18n()
const form = props.calc.form
const freqOptions = computed(() => FREQS.map((freq) => ({ value: freq, label: t(`invest.freqShort.${freq}`) })))
const timingOptions = computed(() => (['start', 'end'] as const).map((timing) => ({ value: timing, label: t(`invest.timingShort.${timing}`) })))

function addStage() {
  const last = form.stages.at(-1)
  const nextYear = String(Math.max(2, Number(last?.fromYear ?? 1) + 2))
  form.stages.push({ ...newStage(nextYear), amount: last?.amount ?? '' })
}
</script>

<template>
  <fieldset class="grid gap-3" data-tour="calc-stages">
    <div class="flex items-center justify-between gap-2">
      <legend class="text-sm font-medium">{{ t('invest.stages') }}</legend>
      <Button variant="link" size="sm" class="h-auto px-0 touch-hit-xl pointer-coarse:min-h-10" @click="addStage">
        <Plus class="size-3.5" />{{ t('invest.addStageShort') }}
      </Button>
    </div>
    <div v-for="(stage, index) in form.stages" :key="index" class="grid gap-1.5" data-calc-stage>
      <div class="flex items-center justify-between gap-2">
        <span v-if="index === 0" class="text-xs text-muted-foreground">{{ t('invest.stageStartShort') }}</span>
        <AmountInput
          v-else
          :id="`calc-stage-from-${index}`"
          v-model="stage.fromYear"
          :decimals="0"
          class="w-36"
          :aria-label="t('invest.stageFrom')"
        >
          <template #suffix><span class="pr-2 text-xs whitespace-nowrap text-muted-foreground">{{ t('invest.stageFromUnit') }}</span></template>
        </AmountInput>
        <Button
          v-if="index > 0"
          variant="ghost"
          size="icon-sm"
          class="text-muted-foreground"
          :aria-label="t('invest.removeStage')"
          :title="t('invest.removeStage')"
          @click="form.stages.splice(index, 1)"
        >
          <X class="size-4" />
        </Button>
      </div>
      <div class="grid gap-2 @md:grid-cols-2 @md:gap-3">
        <p v-if="form.mode === 'contribution'" class="text-sm text-muted-foreground">{{ t('invest.stageSolved') }}</p>
        <AmountInput
          v-else
          :id="`calc-stage-amount-${index}`"
          v-model="stage.amount"
          :decimals="2"
          placeholder="0"
          :aria-label="t('invest.stageAmount')"
          :aria-invalid="index === 0 && Boolean(props.calc.validation.error('stages'))"
        >
          <template #suffix><span class="px-2 text-xs text-muted-foreground uppercase">{{ form.currency }}</span></template>
        </AmountInput>
        <div class="grid grid-cols-2 gap-2">
          <OptionPicker v-model="stage.freq" :title="t('invest.freq')" :aria-label="t('invest.freq')" :options="freqOptions" />
          <OptionPicker v-model="stage.timing" :title="t('invest.timing')" :aria-label="t('invest.timing')" :options="timingOptions" />
        </div>
      </div>
    </div>
    <p v-if="props.calc.validation.error('stages')" class="text-xs text-destructive">{{ props.calc.validation.error('stages') }}</p>
  </fieldset>
</template>
