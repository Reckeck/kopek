<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { formatMonthKey } from '@/shared/lib/format'
import { ChoiceCard, ChoiceCards } from '@/shared/ui/choice-card'
import { MonthPicker } from '@/shared/ui/month-picker'

import type { RatesFrom, RatesFromMode } from '../../model/use-rates-from'

/** «С какого месяца применить?» under a changed price (Q93): the next unbooked bill's month, or a month picked here. */
const props = defineProps<{ state: RatesFrom }>()
const { t } = useI18n()
const { mode, picked, fallback } = props.state
const MODES: RatesFromMode[] = ['next', 'pick']

function pick(value: string | null) {
  const next = MODES.find((entry) => entry === value)
  if (next) mode.value = next
}
</script>

<template>
  <div class="grid border-b border-border py-2" data-rates-from>
    <p class="text-body font-medium">{{ t('utilityRates.question') }}</p>
    <p class="text-sm text-muted-foreground">{{ t('utilityRates.hint') }}</p>
    <ChoiceCards :model-value="mode" stacked class="py-2" :label="t('utilityRates.question')" @update:model-value="pick">
      <ChoiceCard
        v-for="entry in MODES"
        :id="`rates-from-${entry}`"
        :key="entry"
        :value="entry"
        variant="option"
        :title="entry === 'next' ? t('utilityRates.next', { month: formatMonthKey(fallback) }) : t('utilityRates.pick')"
      />
    </ChoiceCards>
    <div v-if="mode === 'pick'" class="flex justify-end">
      <MonthPicker v-model="picked" :label="formatMonthKey(picked)" :title="t('utilityRates.pick')" />
    </div>
  </div>
</template>
