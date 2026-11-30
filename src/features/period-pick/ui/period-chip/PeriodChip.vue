<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { CalendarRange, ChevronRight, X } from 'lucide-vue-next'

import { monthPeriod, periodLabel, spansMonths, wholeMonthHint } from '@/entities/operation-period'
import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { Button } from '@/shared/ui/button'

import PeriodPanel from './PeriodPanel.vue'
import PeriodPresets from './PeriodPresets.vue'

/**
 * «За что» of an income or an expense (boards «Income — Phone», «Period picker — Phone»): a chip next to the money
 * date — «Период» while empty, else «за окт» / «за 16–31 окт» — that opens the picker (a sheet on a phone, a popover
 * on a desktop); «×» removes the period. `row` is the line of «Изменить операцию». Any pick or removal marks the period
 * as the user's own (`own`), so no category rule overwrites it. A period over several months adds the B7 hint line.
 */
const props = defineProps<{ moneyDate: string; invalid?: boolean; row?: boolean; rowClass?: string }>()
const period = defineModel<OpPeriod | null>('period', { required: true })
const own = defineModel<boolean>('own', { default: false })
const { t } = useI18n()
const open = ref(false)
const panel = ref<InstanceType<typeof PeriodPanel> | null>(null)
const draft = ref<OpPeriod>(monthPeriod(props.moneyDate))
watch(open, (isOpen) => {
  if (isOpen) draft.value = period.value ? { ...period.value } : monthPeriod(props.moneyDate)
})

/** The chip of the quick form (lit while set, like a picked day) or the line of the edit form. */
const trigger = computed(() => {
  if (props.row) return [props.rowClass, 'flex-1']
  return ['h-9 gap-1.5 rounded-full px-3 text-sm font-normal [&_svg]:size-4', period.value ? '' : 'bg-card text-foreground', props.invalid ? 'border-destructive' : '']
})
const label = computed(() => (period.value ? periodLabel(period.value, t, props.moneyDate) : t('period.chip.empty')))

function pick(next: OpPeriod | null) {
  period.value = next
  own.value = true
  open.value = false
}
</script>

<template>
  <!-- The chip and its «×» wrap together, never apart. -->
  <div :class="props.row ? 'flex items-center gap-2' : 'inline-flex min-w-0 max-w-full items-center gap-2'">
    <AdaptivePanel v-model:open="open" :title="t('period.picker.title')" overlay="period-pick" show-title>
      <template #trigger>
        <Button
          id="quick-period"
          type="button"
          :variant="props.row ? 'ghost' : period ? 'default' : 'outline'"
          :class="trigger"
          :aria-label="props.row ? undefined : `${t('period.chip.label')}: ${label}`"
          :aria-invalid="props.invalid || undefined"
          data-period-chip
          data-tour="quick-period"
        >
          <span v-if="props.row" class="shrink-0 text-body text-muted-foreground">{{ t('period.chip.label') }}</span>
          <CalendarRange v-else aria-hidden="true" />
          <span :class="props.row ? 'ml-auto min-w-0 truncate text-right text-body font-medium' : 'truncate'">{{ label }}</span>
          <ChevronRight v-if="props.row" class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Button>
      </template>
      <div class="grid gap-4">
        <PeriodPresets :money-date="props.moneyDate" :current="period" @pick="pick" />
        <PeriodPanel ref="panel" v-model="draft" :money-date="props.moneyDate" @done="pick" />
      </div>
      <template #footer>
        <Button type="button" class="w-full" data-period-done @click="panel?.done()">{{ t('period.picker.done') }}</Button>
      </template>
    </AdaptivePanel>
    <Button
      v-if="period"
      type="button"
      :variant="props.row ? 'ghost' : 'outline'"
      :size="props.row ? 'icon-xs' : 'icon'"
      :class="props.row ? 'text-muted-foreground' : 'rounded-full bg-card text-foreground'"
      :aria-label="t('period.chip.remove')"
      data-period-remove
      @click="pick(null)"
    >
      <X aria-hidden="true" />
    </Button>
  </div>
  <p v-if="!props.row && spansMonths(period)" class="basis-full text-xs text-muted-foreground" data-period-hint>
    {{ wholeMonthHint(props.moneyDate, t) }}
  </p>
</template>
