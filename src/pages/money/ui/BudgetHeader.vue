<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-vue-next'

import { BasisSwitch } from '@/features/basis-switch'
import { useIsPhone } from '@/shared/lib/phone'
import { openTools } from '@/shared/lib/tools'
import { Button } from '@/shared/ui/button'
import { MonthPicker } from '@/shared/ui/month-picker'
import { PropertyInfo } from '@/shared/ui/property-info'

import { FIRST_MONTH } from '../lib/budget-month'
import { monthTitle } from '../lib/month-title'
import type { BudgetMonth } from '../model/use-budget-month'
import { useBasisSame } from '../model/use-basis-same'

/**
 * The head of the one Budget page (owner, 27.11, Q36; it replaced the «Месяц / План» switch): the month — ‹ › step a
 * month, the title opens the month grid; only the running month and the ones before it exist — and «Настроить бюджет»
 * (`settings`), which opens what the plan does beyond the page. Under it the ways on (owner option A, Q9):
 * «Регулярные · Категории · Инструменты», then the reading switch «По периоду / По дате денег» (B12).
 * When both readings give the month the same figures, a muted line beside the switch says so; on a phone it is an ⓘ in a
 * slot kept beside the switch, so the page never moves when the two readings land. A closed month says it only reads.
 */
const props = defineProps<{ shown: BudgetMonth }>()
const emit = defineEmits<{ settings: [] }>()
const { t } = useI18n()
const isPhone = useIsPhone()
const basisSame = useBasisSame(props.shown.month)

/** «Ноябрь 2026» for the running month; another month of the running year drops the year on a phone. */
const title = computed(() => {
  const month = props.shown.month.value
  const short = isPhone.value && !props.shown.isCurrent.value && month.slice(0, 4) === props.shown.now.slice(0, 4)
  return monthTitle(month, !short)
})
const picked = computed({ get: () => props.shown.month.value, set: (value: string) => props.shown.go(value) })

const LINKS = [
  { key: 'regular', to: { name: 'money-regular' } },
  { key: 'categories', to: { name: 'money-categories' } },
] as const
</script>

<template>
  <div class="grid gap-2" data-budget-head>
    <div class="flex items-center justify-between gap-2">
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
      <Button
        variant="outline"
        :size="isPhone ? 'icon' : 'default'"
        class="shrink-0"
        :aria-label="t('budgetOne.settings.title')"
        data-budget-settings
        data-tour="budget-settings"
        @click="emit('settings')"
      >
        <SlidersHorizontal class="size-4" />
        <span v-if="!isPhone">{{ t('budgetOne.settings.title') }}</span>
      </Button>
    </div>
    <nav class="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground" :aria-label="t('nav.section.budget')" data-tour="budget-links">
      <template v-for="(link, index) in LINKS" :key="link.key">
        <span v-if="index" aria-hidden="true">·</span>
        <Button as-child variant="link" class="h-auto px-0 text-sm font-normal text-muted-foreground hover:text-foreground">
          <RouterLink :to="link.to" :data-budget-link="link.key">{{ t(`budgetOne.links.${link.key}`) }}</RouterLink>
        </Button>
      </template>
      <span aria-hidden="true">·</span>
      <Button
        variant="link"
        class="h-auto px-0 text-sm font-normal text-muted-foreground hover:text-foreground"
        data-budget-link="tools"
        @click="openTools"
      >
        {{ t('budgetOne.links.tools') }}
      </Button>
    </nav>
    <div class="flex items-center gap-3">
      <BasisSwitch />
      <span v-if="isPhone" class="inline-flex size-4 shrink-0" data-basis-same-slot>
        <PropertyInfo v-if="basisSame" label="" label-class="hidden" :info="t('reportBasis.sameMonth')" data-basis-same />
      </span>
      <p v-else-if="basisSame" class="line-clamp-2 min-w-0 flex-1 text-xs text-muted-foreground" data-basis-same>
        {{ t('reportBasis.sameMonth') }}
      </p>
    </div>
    <p v-if="!props.shown.isCurrent.value" class="text-sm text-muted-foreground" data-budget-past>{{ t('budgetOne.pastNote') }}</p>
  </div>
</template>
