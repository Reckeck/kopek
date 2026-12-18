<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { ChevronLeft, ChevronRight, Gauge, PiggyBank } from 'lucide-vue-next'

import { BasisSwitch } from '@/features/basis-switch'
import { useIsPhone } from '@/shared/lib/phone'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import type { UiAction } from '@/shared/ui/context-menu'
import { MonthPicker } from '@/shared/ui/month-picker'

import { FIRST_MONTH } from '../lib/budget-month'
import { monthTitle } from '../lib/month-title'
import type { BudgetSheetKind } from '../lib/sheet-link'
import type { BudgetMonth } from '../model/use-budget-month'

/**
 * The head of the Budget page: the title, the month (‹ › step a month, the title opens the month grid; only the running
 * month and the ones before it exist) and, in the same bar, the reading as a quiet chip («По периоду ▾») whose menu
 * explains the two readings — a setting, so it does not look like the section's tabs. A month both readings count the
 * same way has no chip. A closed month says it only reads.
 * «Отчёты» put the same bar above their report (`plain`, budget rework W3d): one way to choose the month and the reading.
 * «Месяц» keeps «Лимиты» and «Копилки» in the bar's «⋯» menu (D10; «План месяца» is on the headline): a `?sheet=` the
 * page's sheets open.
 */
const props = defineProps<{
  shown: BudgetMonth
  /** Only the reading bar: «Отчёты» say themselves what a past month is. */
  plain?: boolean
  /** Both readings give the same month: there is nothing to switch, so the chip is not shown. */
  oneReading?: boolean
}>()
const { t } = useI18n()
const isPhone = useIsPhone()

const title = computed(() => {
  const month = props.shown.month.value
  const short = isPhone.value && !props.shown.isCurrent.value && month.slice(0, 4) === props.shown.now.slice(0, 4)
  return monthTitle(month, !short)
})
const picked = computed({ get: () => props.shown.month.value, set: (value: string) => props.shown.go(value) })

const route = useRoute()
const router = useRouter()
const openSheet = (kind: BudgetSheetKind) => void router.replace({ query: { ...route.query, sheet: kind } })
const sheets = computed<UiAction[]>(() => [
  { id: 'limits', label: t('budgetTabs.action.limits'), icon: Gauge, run: () => openSheet('limits') },
  { id: 'goals', label: t('budgetTabs.action.goals'), icon: PiggyBank, run: () => openSheet('goals') },
])
</script>

<template>
  <div class="grid gap-2" data-budget-head>
    <div class="flex flex-wrap items-center justify-between gap-2" data-reading-bar>
      <div class="flex shrink-0 items-center gap-3">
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
      <div class="ml-auto flex shrink-0 items-center gap-1" data-budget-tools>
        <BasisSwitch v-if="!props.oneReading" />
        <ActionMenu v-if="!props.plain" :actions="sheets" :label="t('monthBudget.savings.menu')" />
      </div>
    </div>
    <p v-if="!props.plain && !props.shown.isCurrent.value" class="text-sm text-muted-foreground" data-budget-past>{{ t('budgetOne.pastNote') }}</p>
  </div>
</template>
