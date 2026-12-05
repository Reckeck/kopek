<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { type ChartSpan, monthEndDay, spanOf } from '@/shared/lib/chart-span'
import { dayKey } from '@/shared/lib/period'
import { Button } from '@/shared/ui/button'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { MonthGrid } from '@/shared/ui/month-grid'

/**
 * A chart's own period (owner, 27.11: one month grid for every period picker): the months on the shared grid (a click,
 * Shift + click or a second tap, a drag), the first and the last day as fields for a period of days, «Готово». The
 * draft starts from the chart's period and lands only on «Готово».
 */
const props = defineProps<{ touch?: boolean }>()
const model = defineModel<ChartSpan | null>({ default: null })
const emit = defineEmits<{ done: [] }>()
const { t } = useI18n()

const today = dayKey()
const draft = ref<ChartSpan>(model.value ?? { from: `${today.slice(0, 7)}-01`, to: today })
watch(model, (value) => {
  if (value) draft.value = { ...value }
})
/** Whole months picked on the grid: from the first day to the last, the running month to today. */
const months = computed({
  get: () => ({ from: draft.value.from.slice(0, 7), to: draft.value.to.slice(0, 7) }),
  set: (value: { from: string; to: string }) => {
    const end = monthEndDay(value.to)
    // biome-ignore lint/complexity/useMathMinMax: ISO date strings, not numbers
    draft.value = { from: `${value.from}-01`, to: end < today ? end : today }
  },
})
const from = computed({
  get: () => draft.value.from,
  set: (value: string | null) => {
    if (value) draft.value = spanOf(value, draft.value.to) ?? draft.value
  },
})
const to = computed({
  get: () => draft.value.to,
  set: (value: string | null) => {
    if (value) draft.value = spanOf(draft.value.from, value) ?? draft.value
  },
})
function apply() {
  model.value = { ...draft.value }
  emit('done')
}
</script>

<template>
  <div class="grid w-[20.5rem] max-w-full gap-3 p-3" data-chart-period-panel>
    <MonthGrid v-model:range="months" :max="today.slice(0, 7)" :touch="props.touch" />
    <div class="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 text-sm">
      <span class="text-muted-foreground">{{ t('period.from') }}</span>
      <DateTimePicker v-model="from" mode="date" required :max="today" data-period-from />
      <span class="text-muted-foreground">{{ t('period.to') }}</span>
      <DateTimePicker v-model="to" mode="date" required :max="today" data-period-to />
    </div>
    <Button class="w-full" data-chart-period-apply @click="apply">{{ t('period.done') }}</Button>
  </div>
</template>
