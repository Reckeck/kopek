<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { type MonthRange, type PeriodPreset, presetOf, presetRange } from '@/shared/lib/period'
import { Button } from '@/shared/ui/button'
import { PeriodPicker } from '@/shared/ui/period-picker'

import { dayPeriodLabel, filterMonths, monthsFilter } from '../../lib/filter-period'
import { FILTER_PERIODS } from '../../transaction-filter.constants'

/**
 * The filter's first block (board 06 «Фильтр»): the quick periods as chips, the chosen one dark;
 * after them the dashed «Даты» chip of the period picker for any other months.
 */
const draft = defineModel<TxFilter>({ required: true })
const { t, locale } = useI18n()
const thisMonth = presetRange('thisMonth')

const range = computed<MonthRange>({
  get: () => filterMonths(draft.value),
  set: (value) => {
    draft.value = { ...draft.value, ...monthsFilter(value) }
  },
})
/** A period of days (a chart's «Операции за период») is no quick period: the picker's chip shows its days. */
const days = computed(() => dayPeriodLabel(draft.value, locale.value))
const active = computed(() => (days.value ? '' : presetOf(range.value)))
/** A chip shows the period: the picker's chip stays dashed; months picked there make it the dark one. */
const onChip = computed(() => FILTER_PERIODS.some((item) => item.preset === active.value))

function choose(preset: PeriodPreset) {
  range.value = presetRange(preset)
}
</script>

<template>
  <div class="pb-2" data-filter-period>
    <div class="flex flex-wrap gap-2">
      <Button
        v-for="item in FILTER_PERIODS"
        :key="item.preset"
        type="button"
        size="chip"
        :variant="active === item.preset ? 'default' : 'outline'"
        :class="active !== item.preset && 'border-border-strong bg-card'"
        class="h-9 rounded-full text-sm font-medium"
        :aria-pressed="active === item.preset"
        @click="choose(item.preset)"
      >
        {{ t(item.label) }}
      </Button>
      <PeriodPicker
        v-model="range"
        :default-range="thisMonth"
        look="chip"
        :label="onChip ? t('filter.dates') : days || undefined"
        :trigger-class="onChip ? 'border-dashed border-border-strong text-muted-foreground' : 'border-primary bg-primary text-primary-foreground hover:bg-primary/90'"
      />
    </div>
  </div>
</template>
