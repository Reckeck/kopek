<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'

import { currentMonth } from '@/shared/lib/period'
import { useIsPhone } from '@/shared/lib/phone'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import { screenOf, type BudgetScreen } from '../lib/month-view'
import { monthTitle } from '../lib/month-title'

/**
 * The row over the Budget screens (boards 439638, 439865; phone 439319, 439483): the «Месяц / План» switch
 * and the month. On the phone the month comes first and the switch sits at the right.
 * The month is always the running one: the limits' status and the pace exist only for «now», so the arrows stay off.
 */
const { t } = useI18n()
const route = useRoute()
/** `dense`: the phone row also holds the plan's «⋯», so the arrows take the smallest icon box (24 px, the touch hit area stays 40 px). */
const props = defineProps<{ dense?: boolean }>()
const isPhone = useIsPhone()
/** The board's 44 px round month arrows; 24 px where the phone row shares its width with «⋯». */
const arrowSize = computed(() => (isPhone.value && props.dense ? 'icon-xs' : 'icon-lg'))

const SCREENS: readonly { screen: BudgetScreen; to: string }[] = [
  { screen: 'month', to: 'money' },
  { screen: 'plan', to: 'money-plan' },
]
const open = computed(() => screenOf(typeof route.name === 'string' ? route.name : null))
const title = computed(() => monthTitle(currentMonth()))
</script>

<template>
  <div class="flex items-center justify-between gap-1 md:justify-start md:gap-4" data-budget-switch>
    <nav class="flex w-37.5 shrink-0 gap-1 rounded-md bg-muted p-1 md:order-first md:w-55" :aria-label="t('nav.section.budget')">
      <RouterLink
        v-for="item in SCREENS"
        :key="item.screen"
        :to="{ name: item.to }"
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
    <div v-if="open" class="order-first flex min-w-0 items-center md:order-last" data-budget-month>
      <Button variant="ghost" :size="arrowSize" class="shrink-0" disabled :aria-label="t('budgetScreen.prevMonth')"><ChevronLeft class="size-5" /></Button>
      <p class="min-w-0 truncate text-base font-medium">{{ title }}</p>
      <Button variant="ghost" :size="arrowSize" class="shrink-0" disabled :aria-label="t('budgetScreen.nextMonth')"><ChevronRight class="size-5" /></Button>
    </div>
  </div>
</template>
