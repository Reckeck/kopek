<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'

import { PERIOD_KINDS, periodLabel, periodProblem, spansMonths, wholeMonthHint } from '@/entities/operation-period'
import { MAX_PERIOD_DAYS } from '@/shared/lib/limits'
import { Button } from '@/shared/ui/button'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormField } from '@/shared/ui/form-field'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { stepPeriod, switchKind } from '../../lib/period-step'

/**
 * The body of the period picker (board «Period picker — Phone»): Месяц / Половина / Квартал / Год / Свой диапазон,
 * the unit stepped with ‹ › or the two days of a range. A range longer than `MAX_PERIOD_DAYS` says so under the days
 * on «Готово» and is not taken (B5). A period over several months says the budget counts it in the month of the money
 * date (B7). The owner's footer calls `done`.
 */
const props = defineProps<{ moneyDate: string }>()
const draft = defineModel<OpPeriod>({ required: true })
const emit = defineEmits<{ done: [period: OpPeriod] }>()
const { t } = useI18n()
const tried = ref(false)

const problem = computed(() => periodProblem(draft.value))
const message = computed(() => (tried.value && problem.value ? t(`period.error.${problem.value}`, { max: MAX_PERIOD_DAYS }) : undefined))
const day = (edge: 'start' | 'end') =>
  computed({
    get: () => draft.value[edge],
    set: (value: string | null) => (draft.value = { ...draft.value, [edge]: value ?? '' }),
  })
const start = day('start')
const end = day('end')

function pickKind(value: unknown) {
  if (typeof value === 'string' && PERIOD_KINDS.includes(value as PeriodKind)) draft.value = switchKind(draft.value, value as PeriodKind)
}
/** «Готово» lives in the panel's sticky footer (`PeriodChip`), so a low window still shows it. */
function done() {
  tried.value = true
  if (!problem.value) emit('done', draft.value)
}
defineExpose({ done })
</script>

<template>
  <div class="grid gap-3" data-period-panel>
    <ToggleGroup type="single" variant="segmented" :spacing="1" class="w-full" :model-value="draft.kind" @update:model-value="pickKind">
      <ToggleGroupItem v-for="kind in PERIOD_KINDS" :key="kind" :value="kind" class="h-auto min-h-9 flex-1 px-1 text-xs leading-tight whitespace-normal" :data-period-kind="kind">
        {{ t(`period.kind.${kind}`) }}
      </ToggleGroupItem>
    </ToggleGroup>
    <div v-if="draft.kind !== 'range'" class="flex items-center gap-2">
      <Button type="button" variant="outline" size="icon" :aria-label="t('period.picker.prev')" data-period-step="prev" @click="draft = stepPeriod(draft, -1)">
        <ChevronLeft aria-hidden="true" />
      </Button>
      <span class="min-w-0 flex-1 truncate text-center text-sm font-medium" data-period-current>{{ periodLabel(draft, t, props.moneyDate) }}</span>
      <Button type="button" variant="outline" size="icon" :aria-label="t('period.picker.next')" data-period-step="next" @click="draft = stepPeriod(draft, 1)">
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
    <FormField v-else :error="message">
      <div class="grid grid-cols-2 gap-2">
        <DateTimePicker id="period-from" v-model="start" mode="date" required :placeholder="t('period.picker.from')" :invalid="Boolean(message)" />
        <DateTimePicker id="period-to" v-model="end" mode="date" required :placeholder="t('period.picker.to')" :invalid="Boolean(message)" />
      </div>
    </FormField>
    <p v-if="spansMonths(draft)" class="text-xs text-muted-foreground" data-period-hint>{{ wholeMonthHint(props.moneyDate, t) }}</p>
  </div>
</template>
