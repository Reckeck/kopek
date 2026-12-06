<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { Money } from '@/entities/currency'
import { formatWeekday } from '@/shared/lib/format'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import { heatLevel, priciestDay, weekOffset } from '../../lib/budget-page'
import BudgetBlock from './BudgetBlock.vue'

/**
 * «Траты по дням»: the month as a calendar, a day as warm as it was dear against the dearest one; days still ahead are
 * pale, a scheduled payment is a dot, today is outlined. A day opens that day in the operations calendar.
 */
const props = defineProps<{ overview: BudgetOverview }>()
const { t } = useI18n()
const router = useRouter()

const lived = computed(() => props.overview.burn.length)
const total = computed(() => props.overview.days.length)
const running = computed(() => lived.value > 0 && lived.value < total.value)
const dearest = computed(() => priciestDay(props.overview.days, lived.value))
const max = computed(() => Number(dearest.value?.spent ?? 0))
const WEEKDAYS = computed(() => Array.from({ length: 7 }, (_unused, index) => formatWeekday(new Date(2024, 0, 1 + index), 'short')))
const LEVEL = ['bg-muted', 'bg-warning/20', 'bg-warning/40', 'bg-warning/60', 'bg-warning/90'] as const
const dateOf = (day: number) => `${props.overview.month}-${String(day).padStart(2, '0')}`
const open = (day: number) =>
  void router.push({ name: 'money-operations', query: { view: 'calendar', day: dateOf(day), month: props.overview.month } })
</script>

<template>
  <BudgetBlock :title="t('budgetPage.days.title')" class="h-full" data-budget-days data-tour="budget-days">
    <template #action>
      <p v-if="dearest" class="text-xs text-muted-foreground">
        <i18n-t keypath="budgetPage.days.dearest" tag="span">
          <template #day>{{ dearest.day }}</template>
          <template #amount><Money :amount="dearest.spent" :currency="props.overview.currency" :decimals="0" /></template>
        </i18n-t>
      </p>
    </template>
    <div class="grid grid-cols-7 gap-1.5">
      <span v-for="weekday in WEEKDAYS" :key="weekday" class="text-center text-2xs text-muted-foreground">{{ weekday }}</span>
      <span v-for="blank in weekOffset(props.overview.month)" :key="`blank-${blank}`" aria-hidden="true" />
      <Button
        v-for="day in props.overview.days"
        :key="day.day"
        variant="bare"
        :class="
          cn(
            'relative aspect-square h-auto min-w-0 flex-col rounded-md p-0 text-xs font-normal',
            day.day > lived ? 'bg-muted/40 text-muted-foreground' : LEVEL[heatLevel(day.spent, max)],
            running && day.day === lived && 'ring-2 ring-foreground',
          )
        "
        :data-day="day.day"
        :data-today="running && day.day === lived ? '' : undefined"
        :aria-label="t('budgetPage.days.day', { day: day.day })"
        @click="open(day.day)"
      >
        {{ day.day }}
        <span v-if="day.scheduled" class="absolute right-1 bottom-1 size-1.5 rounded-full bg-warning" data-day-scheduled aria-hidden="true" />
      </Button>
    </div>
    <p class="flex items-center gap-1.5 text-xs text-muted-foreground"><span class="size-1.5 rounded-full bg-warning" aria-hidden="true" />{{ t('budgetPage.days.scheduled') }}</p>
  </BudgetBlock>
</template>
