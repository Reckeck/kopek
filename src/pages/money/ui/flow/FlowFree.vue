<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Rows3 } from 'lucide-vue-next'

import { PaceBar } from '@/widgets/budget-sheets'
import { Money } from '@/entities/currency'
import { lastDay } from '@/shared/lib/drill'
import { formatDayMonth } from '@/shared/lib/format'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

import { fillPct, todayPct } from '../../lib/flow-view'
import BasisWas from '../BasisWas.vue'

/**
 * The month's one headline (budget rework W3, Q1 / Q3): what is free for flexible spending until the month's end and
 * per day, whether the spending keeps the even pace, the pool as a bar "spent of pool" with today's mark, and one
 * sentence on where the month ends at this pace. No chart here. «План месяца» opens the plan.
 */
const props = defineProps<{ flow: MonthFlow }>()
const emit = defineEmits<{ plan: [] }>()
const { t } = useI18n()

const free = computed(() => props.flow.free)
const money = computed(() => props.flow.currency)
const end = computed(() => formatDayMonth(`${lastDay(props.flow.month)}T12:00:00`))
const title = computed(() => {
  if (free.value.pool === null) return t('monthFlow.free.spentTitle')
  return props.flow.running ? t('monthFlow.free.until', { date: end.value }) : t('monthFlow.free.closed')
})
const left = computed(() => (free.value.left === null ? null : Number(free.value.left)))
const pace = computed(() => (free.value.pace_delta === null ? null : Number(free.value.pace_delta)))
const paceShown = computed(() => pace.value !== null && Math.abs(pace.value) >= 1)
const today = computed(() => todayPct(props.flow))
const fill = computed(() => fillPct(free.value.spent, free.value.pool))
const over = computed(() => left.value !== null && left.value < 0)
/** What the month keeps (or lacks) if the flexible spending goes on as it does. */
const endRest = computed(() =>
  free.value.forecast === null || free.value.pool === null ? null : Number(free.value.pool) - Number(free.value.forecast),
)
</script>

<template>
  <Card class="min-w-0" data-flow-free data-tour="budget-figures">
    <div class="grid min-w-0 gap-2 md:grid-cols-[minmax(0,1fr)_auto]">
      <div class="relative grid min-w-0 gap-1">
        <BasisWas class="top-0 left-0" :amount="free.left ?? free.spent" :currency="money" />
        <p class="text-sm text-muted-foreground">{{ title }}</p>
        <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <p class="figure" :class="over && 'text-destructive'" data-free-left>
            <Money :amount="free.left ?? free.spent" :currency="money" :decimals="0" />
          </p>
          <p v-if="free.per_day !== null && !over" class="text-sm text-muted-foreground" data-free-per-day>
            <Money :amount="free.per_day" :currency="money" :decimals="0" /> {{ t('monthFlow.free.perDay') }}
          </p>
          <Badge v-if="paceShown && pace !== null" :variant="pace < 0 ? 'destructive' : 'success'" data-free-pace>
            {{ t(pace < 0 ? 'monthFlow.free.faster' : 'monthFlow.free.onPace') }}
            <Money class="ml-1" :amount="Math.abs(pace)" :currency="money" :decimals="0" />
          </Badge>
        </div>
      </div>
      <Button variant="outline" class="order-last justify-self-end md:order-none md:self-start" data-bar="plan" data-tour="flow-plan" @click="emit('plan')">
        <Rows3 class="text-muted-foreground" />{{ t('budgetTabs.action.plan') }}
      </Button>
      <div class="grid min-w-0 gap-2 md:col-span-2">
      <template v-if="free.pool !== null">
        <PaceBar :value="fill" :tone="over ? 'destructive' : 'primary'" :pace="today" :label="title" data-free-bar />
        <div class="flex flex-wrap justify-between gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
          <i18n-t keypath="monthFlow.free.spentOf" tag="span" data-free-spent>
            <template #spent><Money :amount="free.spent" :currency="money" :decimals="0" bare /></template>
            <template #pool><Money :amount="free.pool" :currency="money" :decimals="0" /></template>
          </i18n-t>
          <span v-if="props.flow.running" data-free-today>
            {{ t('monthFlow.free.today', { day: props.flow.days_elapsed, total: props.flow.days_total }) }}
          </span>
        </div>
        <i18n-t
          v-if="endRest !== null"
          :keypath="endRest < 0 ? 'monthFlow.free.endShort' : 'monthFlow.free.endRest'"
          tag="p"
          class="text-sm"
          :class="endRest < 0 ? 'text-destructive' : 'text-muted-foreground'"
          data-free-forecast
        >
          <template #forecast><Money :amount="free.forecast" :currency="money" :decimals="0" /></template>
          <template #amount><Money :amount="Math.abs(endRest)" :currency="money" :decimals="0" /></template>
        </i18n-t>
      </template>
      <p v-else class="text-sm text-muted-foreground" data-free-no-pool>{{ t('monthFlow.free.noPool') }}</p>
      </div>
    </div>
  </Card>
</template>
