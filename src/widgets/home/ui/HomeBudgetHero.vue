<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Interactive } from '@/shared/ui/interactive'

import { HERO_TONE_CLASS, heroBurn, heroNoIncome, heroState, SET_INCOME_TO } from '../lib/hero-tone'
import type { HomeData } from '../model/use-home'
import { useHomeAreas } from '../model/use-home-areas'
import HomePaceChart from './HomePaceChart.vue'

/**
 * The phone's first block: today's share of the month's pool, its burn-down, the way to the budget. Every figure
 * and the tone come from the month flow, so the card says what the Budget page's headline says.
 * Board 460443: radius 24, padding 20, gap 4, amount 48/52 Medium, pill on the card colour; amber «впритык» (399160)
 * and red «перерасход» (399395). A running month without income is a grey card that asks for one.
 */
const props = defineProps<{ home: HomeData }>()
const { t } = useI18n()

const areas = useHomeAreas()
/** The figure leads to the month: its headline is the same pool. */
const figureTo = { name: 'money' }
/** The day's allowance only adds what the month flow does not carry: the bills waited for, the amounts without a rate. */
const daily = computed(() => props.home.daily.data.value)
const state = computed(() => heroState(props.home.monthFlow.data.value, props.home.month))
const burn = computed(() => heroBurn(props.home.monthFlow.data.value, props.home.month))
const noIncome = computed(() => heroNoIncome(props.home.monthFlow.data.value, props.home.month))
const tone = computed(() => HERO_TONE_CLASS[state.value?.tone ?? 'pace'])
const until = computed(() => (state.value ? formatDayMonth(`${state.value.until}T12:00:00`) : ''))
</script>

<template>
  <Card flush class="rounded-xl border-transparent p-5" :class="noIncome ? 'bg-muted' : tone.card" data-tour="home-figures" data-home-hero
    :data-hero-tone="noIncome ? 'none' : state?.tone"
  >
    <div class="grid gap-1">
      <div class="flex items-center justify-between gap-2">
        <p class="text-sm font-medium text-muted-foreground">{{ t('home.figures.leftToday') }}</p>
        <Badge v-if="state" variant="outline" class="border-transparent bg-card px-2 font-medium" :class="tone.pill" data-home-hero-pill>
          <i18n-t v-if="state.tone === 'short'" keypath="homeScreen.hero.shortPill" tag="span">
            <template #amount><Money :amount="state.shortfall" :currency="state.currency" :decimals="0" /></template>
          </i18n-t>
          <template v-else>{{ t(state.tone === 'tight' ? 'homeScreen.hero.tight' : 'homeScreen.summary.onPace') }}</template>
        </Badge>
      </div>
      <!-- The figure leads to the month's pace, as the same tile on a computer (LINKS-AUDIT, Home). -->
      <Interactive v-if="state" as-child kind="text" underline class="underline-offset-4">
        <RouterLink :to="figureTo" class="text-hero block w-fit max-w-full" data-home-hero-figure>
          <Money :amount="state.today" :currency="state.currency" :decimals="0" />
        </RouterLink>
      </Interactive>
      <template v-else-if="noIncome">
        <p class="text-lg font-medium" data-home-hero-no-income>{{ t('homeScreen.hero.noIncome') }}</p>
      </template>
      <p v-else class="text-hero">—</p>
      <i18n-t v-if="state?.tone === 'short'" keypath="homeScreen.hero.shortLine" tag="p" class="text-sm text-muted-foreground" data-home-total>
        <template #date>{{ until }}</template>
        <template #amount><Money :amount="state.shortfall" :currency="state.currency" :decimals="0" /></template>
      </i18n-t>
      <p v-else-if="state" class="text-sm text-muted-foreground">
        <i18n-t keypath="homeScreen.summary.totalUntil" tag="span" data-home-total>
          <template #date>{{ until }}</template>
          <template #amount><Money :amount="state.left" :currency="state.currency" :decimals="0" /></template>
        </i18n-t>
        <template v-if="daily && Number(daily.waiting_bills) > 0">
          · <Money :amount="daily.waiting_bills" :currency="daily.currency" :decimals="0" />
          <span data-home-waiting-bills>{{ t('expected.waitingBills') }}</span>
        </template>
      </p>
      <Alert v-if="daily && daily.skipped_no_rate > 0" variant="warning" class="mt-2" data-budget-no-rate>
        <AlertDescription>{{ t('dailyBudget.noRate', { count: daily.skipped_no_rate }) }}</AlertDescription>
      </Alert>
      <HomePaceChart v-if="areas.advanced && burn && burn.days.length > 1" class="mt-2" :days="burn.days" :today="burn.today" :label="t('homeScreen.hero.burn')"
        :ring="tone.ring"
      />
      <div class="flex items-center gap-3 pt-2 text-sm" :class="noIncome ? 'justify-between' : 'justify-end'">
        <Button v-if="noIncome" as-child variant="outline" class="bg-card">
          <RouterLink :to="SET_INCOME_TO" data-home-set-income>{{ t('homeScreen.hero.setIncome') }}</RouterLink>
        </Button>
        <RouterLink :to="{ name: 'money' }" class="-my-2.5 flex shrink-0 items-center gap-0.5 py-2.5 font-medium">
          {{ t('homeScreen.links.budget') }}<ChevronRight class="size-4" />
        </RouterLink>
      </div>
    </div>
  </Card>
</template>
