<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'

import { useIsPhone } from '@/shared/lib/phone'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { MonthPicker } from '@/shared/ui/month-picker'

import { FIRST_MONTH } from '../lib/budget-month'
import { screenOf, type BudgetScreen } from '../lib/month-view'
import { monthTitle } from '../lib/month-title'
import { useBudgetMonth } from '../model/use-budget-month'

/**
 * The row over the Budget screens (boards 439638, 439865; phone 439319, 439483): the «Месяц / План» switch
 * and the month. On the phone the month comes first and the switch sits at the right.
 * The month lives in the address (`useBudgetMonth`) and both screens keep it: ‹ › step a month, the title opens the
 * month grid. Only the running month and the ones before it exist: the future has no history, and the plan is the
 * same every month, so › stops at the running month on both screens.
 */
const { t } = useI18n()
const route = useRoute()
/** `dense`: the phone row also holds the plan's «⋯», so the arrows take the smallest icon box (24 px, the touch hit area stays 40 px). */
const props = defineProps<{ dense?: boolean }>()
const isPhone = useIsPhone()
/** The board's 44 px round month arrows; 24 px where the phone row shares its width with «⋯». */
const arrowSize = computed(() => (isPhone.value && props.dense ? 'icon-xs' : 'icon-lg'))
// The arrows sit over the title (`z-10`): a 24 px arrow's finger area reaches past its box onto the title's.

const SCREENS: readonly { screen: BudgetScreen; to: string }[] = [
  { screen: 'month', to: 'money' },
  { screen: 'plan', to: 'money-plan' },
]
const open = computed(() => screenOf(typeof route.name === 'string' ? route.name : null))
const shown = useBudgetMonth()
/**
 * The running month reads «Ноябрь 2026» as on the boards; another month of the running year drops the year on a phone,
 * where «Сентябрь 2026» does not fit between the arrows and the switch.
 */
const title = computed(() => {
  const month = shown.month.value
  const short = isPhone.value && !shown.isCurrent.value && month.slice(0, 4) === shown.now.slice(0, 4)
  return monthTitle(month, !short)
})
const picked = computed({ get: () => shown.month.value, set: (value: string) => shown.go(value) })
</script>

<template>
  <div class="flex items-center justify-between gap-1 md:justify-start md:gap-4" data-budget-switch>
    <nav class="flex w-37.5 shrink-0 gap-1 rounded-md bg-muted p-1 md:order-first md:w-55" :aria-label="t('nav.section.budget')">
      <RouterLink
        v-for="item in SCREENS"
        :key="item.screen"
        :to="{ name: item.to, query: shown.query.value }"
        :aria-current="open === item.screen ? 'page' : undefined"
        :class="
          cn(
            'flex h-9 flex-1 items-center justify-center rounded-sm border text-sm font-medium transition-colors',
            'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            open === item.screen
              ? 'border-border bg-card text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )
        "
        :data-budget-screen="item.screen"
      >
        {{ t(`budgetScreen.screen.${item.screen}`) }}
      </RouterLink>
    </nav>
    <div v-if="open" class="order-first flex min-w-0 items-center md:order-last" data-budget-month data-tour="budget-month">
      <Button
        variant="ghost"
        :size="arrowSize"
        class="relative z-10 shrink-0"
        :disabled="!shown.prev.value"
        :aria-label="t('budgetScreen.prevMonth')"
        data-month-step="prev"
        @click="shown.go(shown.prev.value)"
      >
        <ChevronLeft class="size-5" />
      </Button>
      <MonthPicker v-model="picked" :label="title" :title="t('budgetScreen.pickMonth')" :min="FIRST_MONTH" :max="shown.now" />
      <Button
        variant="ghost"
        :size="arrowSize"
        class="relative z-10 shrink-0"
        :disabled="!shown.next.value"
        :aria-label="t('budgetScreen.nextMonth')"
        data-month-step="next"
        @click="shown.go(shown.next.value)"
      >
        <ChevronRight class="size-5" />
      </Button>
    </div>
  </div>
</template>
