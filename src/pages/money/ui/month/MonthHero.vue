<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Rows3 } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { lastDay } from '@/shared/lib/drill'
import { formatDayMonth } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

import { monthHero } from '../../lib/month-hero'
import type { MonthPhase } from '../../lib/month-phase'
import BasisWas from '../BasisWas.vue'

/**
 * M1, the month's headline: a running month leads with «N в день» and the sum left for non-mandatory spending until
 * its end; a closed month with what is left or overspent; a future month with what is available; a month without
 * income with what is spent. «План месяца» opens the plan.
 */
const props = defineProps<{ flow: MonthFlow; phase: MonthPhase }>()
const emit = defineEmits<{ plan: [] }>()
const { t } = useI18n()

const hero = computed(() => monthHero(props.flow.free, props.phase))
const money = computed(() => props.flow.currency)
const end = computed(() => formatDayMonth(`${lastDay(props.flow.month)}T12:00:00`))
</script>

<template>
  <Card class="min-w-0" data-month-hero :data-hero-kind="hero.kind" data-tour="budget-figures">
    <div class="flex min-w-0 flex-wrap items-start justify-between gap-3">
      <div class="relative grid min-w-0 gap-1">
        <BasisWas class="top-0 left-0" :amount="hero.amount" :currency="money" />
        <p class="text-sm text-muted-foreground" data-hero-title>{{ t(`monthBudget.hero.${hero.kind}`, { date: end }) }}</p>
        <i18n-t v-if="hero.kind === 'perDay'" keypath="monthBudget.hero.daily" tag="p" class="figure" data-hero-figure>
          <template #amount><Money :amount="hero.amount" :currency="money" :decimals="0" /></template>
        </i18n-t>
        <p v-else class="figure" :class="hero.kind === 'over' && 'text-destructive'" data-hero-figure>
          <Money :amount="hero.amount" :currency="money" :decimals="0" />
        </p>
        <i18n-t v-if="hero.total !== null" keypath="monthBudget.hero.total" tag="p" class="text-sm text-muted-foreground" data-hero-total>
          <template #amount><Money :amount="hero.total" :currency="money" :decimals="0" /></template>
        </i18n-t>
      </div>
      <Button variant="outline" data-bar="plan" data-tour="flow-plan" @click="emit('plan')">
        <Rows3 class="text-muted-foreground" />{{ t('budgetTabs.action.plan') }}
      </Button>
    </div>
  </Card>
</template>
