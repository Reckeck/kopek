<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatMonthKey } from '@/shared/lib/format'
import { type MonthRange, presetRange } from '@/shared/lib/period'
import { PeriodPicker } from '@/shared/ui/period-picker'

import { forPeriodFilter, forPeriodMonths } from '../../lib/filter-period'

/**
 * «За период» (spec redesign-b, operations filter; `TxFilter.period`): the months an operation is for, beside the
 * money-date chips above it — a salary for October paid on 5 November is found by October here and by November there.
 * Both set means both hold (AND). Unset, the chip is dashed; «All time» in the picker takes it off.
 */
const draft = defineModel<TxFilter>({ required: true })
const { t } = useI18n()
const thisMonth = presetRange('thisMonth')

const months = computed(() => forPeriodMonths(draft.value))
const range = computed<MonthRange>({
  get: () => months.value ?? presetRange('all'),
  set: (value) => {
    draft.value = { ...draft.value, period: forPeriodFilter(value) }
  },
})
const short = (key: string) => formatMonthKey(key, { month: 'short', year: 'numeric' }).replace(/\s*г\.$/, '')
const label = computed(() => {
  const value = months.value
  if (!value) return t('filter.forPeriod.empty')
  const span = value.from === value.to ? short(value.from) : `${short(value.from)} — ${short(value.to)}`
  return t('filter.forPeriod.chip', { period: span })
})
</script>

<template>
  <div class="flex flex-wrap items-center gap-2 pb-2" data-filter-for-period>
    <PeriodPicker
      v-model="range"
      :default-range="thisMonth"
      look="chip"
      :label="label"
      :trigger-class="months ? 'border-primary bg-primary text-primary-foreground hover:bg-primary/90' : 'border-dashed border-border-strong text-muted-foreground'"
    />
    <p class="basis-full text-xs text-muted-foreground">{{ t('filter.forPeriod.hint') }}</p>
  </div>
</template>
