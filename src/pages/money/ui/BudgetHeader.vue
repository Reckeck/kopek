<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'

import { BasisSwitch } from '@/features/basis-switch'
import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { MonthPicker } from '@/shared/ui/month-picker'
import { PropertyInfo } from '@/shared/ui/property-info'

import { FIRST_MONTH } from '../lib/budget-month'
import { monthTitle } from '../lib/month-title'
import { useBasisSame } from '../model/use-basis-same'
import type { BudgetMonth } from '../model/use-budget-month'

/**
 * The head of the Budget page: the title, the month (‹ › step a month, the title opens the month grid; only the running
 * month and the ones before it exist) and the reading switch «По периоду / По дате денег» with its ⓘ, which explains
 * the two readings (and says when they agree this month). A closed month says it only reads.
 */
const props = defineProps<{ shown: BudgetMonth }>()
const { t } = useI18n()
const isPhone = useIsPhone()
const basisSame = useBasisSame(props.shown.month)

const title = computed(() => {
  const month = props.shown.month.value
  const short = isPhone.value && !props.shown.isCurrent.value && month.slice(0, 4) === props.shown.now.slice(0, 4)
  return monthTitle(month, !short)
})
const picked = computed({ get: () => props.shown.month.value, set: (value: string) => props.shown.go(value) })
const info = computed(() => (basisSame.value ? `${t('reportBasis.hint')} ${t('reportBasis.sameMonth')}` : t('reportBasis.hint')))
</script>

<template>
  <div class="grid gap-2" data-budget-head>
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div class="flex min-w-0 items-center gap-3">
        <div class="-ml-3 flex min-w-0 items-center" data-budget-month data-tour="budget-month">
          <Button
            variant="ghost"
            size="icon-lg"
            class="relative z-10 shrink-0"
            :disabled="!props.shown.prev.value"
            :aria-label="t('budgetScreen.prevMonth')"
            data-month-step="prev"
            @click="props.shown.go(props.shown.prev.value)"
          >
            <ChevronLeft class="size-5" />
          </Button>
          <MonthPicker v-model="picked" :label="title" :title="t('budgetScreen.pickMonth')" :min="FIRST_MONTH" :max="props.shown.now" />
          <Button
            variant="ghost"
            size="icon-lg"
            class="relative z-10 shrink-0"
            :disabled="!props.shown.next.value"
            :aria-label="t('budgetScreen.nextMonth')"
            data-month-step="next"
            @click="props.shown.go(props.shown.next.value)"
          >
            <ChevronRight class="size-5" />
          </Button>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <BasisSwitch />
        <PropertyInfo label="" label-class="hidden" :info="info" :data-basis-same="basisSame || undefined" data-basis-info />
      </div>
    </div>
    <p v-if="!props.shown.isCurrent.value" class="text-sm text-muted-foreground" data-budget-past>{{ t('budgetOne.pastNote') }}</p>
  </div>
</template>
