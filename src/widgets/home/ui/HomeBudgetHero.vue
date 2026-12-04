<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Badge } from '@/shared/ui/badge'
import { Card } from '@/shared/ui/card'
import { Interactive } from '@/shared/ui/interactive'

import { HERO_TONE_CLASS, heroState } from '../lib/hero-tone'
import type { HomeData } from '../model/use-home'
import { useHomeAreas } from '../model/use-home-areas'
import HomePaceChart from './HomePaceChart.vue'

/**
 * The phone's first block: what can be spent today, the month's burn-down, the way to the budget.
 * Board 460443: radius 24, padding 20, gap 4, amount 48/52 Medium, pill on the card colour; amber «впритык» (399160)
 * and red «не хватит» (399395) when the month runs short.
 */
const props = defineProps<{ home: HomeData }>()
const { t } = useI18n()

const areas = useHomeAreas()
/** The month's pace is the advanced level's: at the simple level the figure leads to the budget. */
const figureTo = computed(() => ({ name: areas.value.advanced ? 'money-pace' : 'money' }))
const daily = computed(() => props.home.daily.data.value)
const carry = computed(() => Number(daily.value?.carry ?? 0))
const month = computed(() => props.home.calendar.data.value)
const burn = computed(() => (month.value?.days ?? []).map((day) => ({ date: day.date, left: Number(day.left ?? 0) })))
const monthEnd = computed(() => month.value?.days.at(-1)?.date ?? null)
const state = computed(() => (daily.value ? heroState(daily.value, burn.value, props.home.today) : null))
/** What the pool holds now; when red, where it ends the month («Осталось −5 700 ₽ до 30 ноября», board 399395). */
const leftNow = computed(() =>
  state.value?.tone === 'short'
    ? -state.value.shortfall
    : (month.value?.days.find((day) => day.date === props.home.today)?.left ?? null),
)
const tone = computed(() => HERO_TONE_CLASS[state.value?.tone ?? 'pace'])
/** «до 20 ноября»: the next income in until-income mode, the month's end otherwise. */
const shortUntil = computed(() => formatDayMonth(daily.value?.next_income ?? monthEnd.value))
const endNote = computed(() =>
  state.value?.runsOut ? t('homeScreen.hero.runsOut', { day: Number(state.value.runsOut.slice(8)) }) : undefined,
)
</script>

<template>
  <Card flush class="rounded-xl border-transparent p-5" :class="tone.card" data-tour="home-figures" data-home-hero>
    <div class="grid gap-1">
      <div class="flex items-center justify-between gap-2">
        <p class="text-sm font-medium text-muted-foreground">{{ t('home.figures.leftToday') }}</p>
        <Badge v-if="state" variant="outline" class="border-transparent bg-card px-2 font-medium" :class="tone.pill" data-home-hero-pill>
          <i18n-t v-if="state.tone === 'short'" keypath="homeScreen.hero.shortPill" tag="span">
            <template #amount><Money :amount="state.shortfall" :currency="daily?.currency" :decimals="0" /></template>
          </i18n-t>
          <template v-else>{{ t(state.tone === 'tight' ? 'homeScreen.hero.tight' : 'homeScreen.summary.onPace') }}</template>
        </Badge>
      </div>
      <!-- The figure leads to the month's pace, as the same tile on a computer (LINKS-AUDIT, Home). -->
      <Interactive v-if="daily && state" as-child kind="text" underline class="underline-offset-4">
        <RouterLink :to="figureTo" class="text-hero block w-fit max-w-full" data-home-hero-figure>
          <Money :amount="state.today" :currency="daily.currency" :decimals="0" />
        </RouterLink>
      </Interactive>
      <p v-else class="text-hero">—</p>
      <i18n-t v-if="daily && state?.tone === 'short'" keypath="homeScreen.hero.shortLine" tag="p" class="text-sm text-muted-foreground">
        <template #date>{{ shortUntil }}</template>
        <template #amount><Money :amount="state.shortfall" :currency="daily.currency" :decimals="0" /></template>
      </i18n-t>
      <p v-else-if="daily" class="text-sm text-muted-foreground">
        <Money :amount="daily.per_day" :currency="daily.currency" :decimals="0" /> {{ t('homeScreen.summary.perDay') }}
        <template v-if="carry > 0">
          + <Money :amount="carry" :currency="daily.currency" :decimals="0" /> {{ t('homeScreen.summary.carryPlus') }}
        </template>
        <template v-else-if="carry < 0">
          − <Money :amount="-carry" :currency="daily.currency" :decimals="0" /> {{ t('homeScreen.summary.carryMinus') }}
        </template>
        <!-- BQ6 «ждём счёт»: a bill of this period paid later is already out of today's figure. -->
        <template v-if="Number(daily.waiting_bills) > 0">
          · <Money :amount="daily.waiting_bills" :currency="daily.currency" :decimals="0" />
          <span data-home-waiting-bills>{{ t('expected.waitingBills') }}</span>
        </template>
      </p>
      <Alert v-if="daily && daily.skipped_no_rate > 0" variant="warning" class="mt-2" data-budget-no-rate>
        <AlertDescription>{{ t('dailyBudget.noRate', { count: daily.skipped_no_rate }) }}</AlertDescription>
      </Alert>
      <HomePaceChart v-if="areas.advanced && burn.length > 1" class="mt-2" :days="burn" :today="props.home.today" :label="t('homeScreen.hero.burn')"
        :ring="tone.ring"
        :end-note="endNote"
      />
      <div class="flex items-center justify-between gap-2 pt-2 text-sm">
        <span v-if="leftNow !== null && monthEnd" class="min-w-0 truncate">
          {{ t('homeScreen.hero.left') }} <Money :amount="leftNow" :currency="month?.currency" :decimals="0" />
          {{ t('homeScreen.hero.until', { date: formatDayMonth(monthEnd) }) }}
        </span>
        <RouterLink :to="{ name: 'money' }" class="-my-2.5 ml-auto flex shrink-0 items-center gap-0.5 py-2.5 font-medium">
          {{ t('homeScreen.links.budget') }}<ChevronRight class="size-4" />
        </RouterLink>
      </div>
    </div>
  </Card>
</template>
