<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { type MonthRange, type PeriodPreset, presetOf, presetRange } from '@/shared/lib/period'
import { Button } from '@/shared/ui/button'
import { PeriodPicker } from '@/shared/ui/period-picker'

import { filterMonths, monthsFilter } from '../../lib/filter-period'
import { FILTER_PERIODS } from '../../transaction-filter.constants'

/**
 * The filter's first block (board 06 «Фильтр»): the quick periods as chips, the chosen one dark;
 * under them the dashed chip of the period picker for any other months.
 */
const draft = defineModel<TxFilter>({ required: true })
const { t } = useI18n()
const thisMonth = presetRange('thisMonth')

const range = computed<MonthRange>({
  get: () => filterMonths(draft.value),
  set: (value) => {
    draft.value = { ...draft.value, ...monthsFilter(value) }
  },
})
const active = computed(() => presetOf(range.value))
/** A chip shows the period: the picker's chip stays dashed; months picked there make it the dark one. */
const onChip = computed(() => FILTER_PERIODS.some((item) => item.preset === active.value))

function choose(preset: PeriodPreset) {
  range.value = presetRange(preset)
}
</script>

<template>
  <div class="grid justify-items-start gap-2 pb-2" data-filter-period>
    <div class="flex flex-wrap gap-2">
      <Button
        v-for="item in FILTER_PERIODS"
        :key="item.preset"
        type="button"
        size="chip"
        :variant="active === item.preset ? 'default' : 'outline'"
        class="h-9 rounded-full text-sm font-medium"
        :aria-pressed="active === item.preset"
        @click="choose(item.preset)"
      >
        {{ t(item.label) }}
      </Button>
    </div>
    <PeriodPicker
      v-model="range"
      :default-range="thisMonth"
      look="chip"
      :trigger-class="onChip ? 'border-dashed text-muted-foreground' : 'border-primary bg-primary text-primary-foreground hover:bg-primary/90'"
    />
  </div>
</template>
