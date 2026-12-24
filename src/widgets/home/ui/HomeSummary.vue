<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { type LocationQuery, useRoute } from 'vue-router'

import { Money } from '@/entities/currency'
import { formatDayMonthRange } from '@/shared/lib/date-range'
import { formatDayMonth } from '@/shared/lib/format'
import { useAreas } from '@/shared/lib/areas'
import { upcomingLocation } from '@/shared/lib/upcoming-link'
import { Skeleton } from '@/shared/ui/skeleton'

import { belowFloor } from '../lib/forecast'
import { HERO_TONE_CLASS, heroNoIncome, heroState, SET_INCOME_TO } from '../lib/hero-tone'
import type { HomeData } from '../model/use-home'
import HomeTile from './HomeTile.vue'

/** The four tiles over the columns (board 459404: padding 20, line gap 2, Figure 28/34 Medium): left today, capital, next payment, the month's low point. */
const props = defineProps<{ home: HomeData }>()
const { t, locale } = useI18n()
const route = useRoute()
const areas = useAreas()
const advanced = computed(() => areas.on.value.advanced)
/** Until the settings arrive the row keeps four places, the fourth a skeleton, so nothing moves when they do (rule 17). */
const simple = computed(() => areas.known.value && !advanced.value)

/** The same figures and the same green / amber / red as the phone's hero (boards 1049287, 1049541): the month flow's. */
const state = computed(() => heroState(props.home.monthFlow.data.value, props.home.month))
const noIncome = computed(() => heroNoIncome(props.home.monthFlow.data.value, props.home.month))
/** On pace the tile is a card like the others; only a tight or short day tints it, because the colour then says something. */
const todayTint = computed(() => (state.value && state.value.tone !== 'pace' ? HERO_TONE_CLASS[state.value.tone].card : ''))
const until = computed(() => (state.value ? formatDayMonth(`${state.value.until}T12:00:00`) : ''))
const capital = computed(() => props.home.capital.value)
const change = computed(() => {
  const value = capital.value
  if (!value?.base) return null
  return Number(value.value) - Number(value.base)
})
const currency = computed(() => props.home.summary.data.value?.currency)
const next = computed(() => props.home.nextPayment.value)
/** The next payment leads to its item (a regular payment, a reminder, a loan's account), as its row of «Ближайшие 7 дней». */
const nextTo = computed(() => {
  if (next.value?.to) return next.value.to
  const location = next.value?.item ? upcomingLocation(next.value.item, route.query) : null
  const named = location && typeof location === 'object' && 'name' in location ? location : null
  return named && !areas.shown(named.name, named.query as LocationQuery | undefined) ? null : location
})
/** The forecast's low point and the month's pace are the advanced level's: three figures remain, no hole in the row. */
const paceTo = { name: 'money' }
const low = computed(() => props.home.forecast.value?.min ?? null)
const lowBelowZero = computed(() => (low.value?.balance ?? 0) < 0)
const floor = computed(() => props.home.floor.value)
/** Days under «Предупредить, если ниже»: the tile says «ниже 20 000 ₽ · 1–4 декабря» instead of the low. */
const under = computed(() => (props.home.forecast.value ? belowFloor(props.home.forecast.value, floor.value) : null))
</script>

<template>
  <!-- Four in a row only where each tile keeps its figure on one line (content ≥ 56rem); 2×2 below. -->
  <div class="grid grid-cols-2 gap-3 lg:gap-6" :class="simple ? '@4xl:grid-cols-3' : '@4xl:grid-cols-4'" data-tour="home-figures">
    <HomeTile :to="noIncome ? SET_INCOME_TO : paceTo" class="p-5" :class="todayTint" data-home-tile="today"
      :data-hero-tone="noIncome ? 'none' : state?.tone"
    >
      <div class="grid gap-0.5">
        <p class="text-sm text-muted-foreground">{{ t('home.figures.leftToday') }}</p>
        <p class="figure" data-home-today-figure>
          <Money v-if="state" :amount="state.today" :currency="state.currency" :decimals="0" />
          <template v-else>—</template>
        </p>
        <i18n-t v-if="state?.tone === 'short'" keypath="homeScreen.hero.shortPill" tag="p" class="truncate text-sm font-medium text-destructive" data-home-total>
          <template #amount><Money :amount="state.shortfall" :currency="state.currency" :decimals="0" /></template>
        </i18n-t>
        <template v-else-if="noIncome">
          <p class="truncate text-sm font-medium" data-home-hero-no-income>{{ t('homeScreen.hero.noIncome') }}</p>
          <p class="truncate text-sm font-medium text-primary" data-home-set-income>{{ t('homeScreen.hero.setIncome') }}</p>
        </template>
        <i18n-t v-else-if="state" keypath="homeScreen.summary.totalUntil" tag="p" class="truncate text-sm font-medium text-muted-foreground" data-home-total>
          <template #date>{{ until }}</template>
          <template #amount><Money :amount="state.left" :currency="state.currency" :decimals="0" /></template>
        </i18n-t>
      </div>
    </HomeTile>
    <HomeTile :to="{ name: 'money-wealth' }" class="p-5" data-home-tile="capital">
      <div class="grid gap-0.5">
        <p class="text-sm text-muted-foreground">{{ t('home.figures.capital') }}</p>
        <p class="figure">
          <Money v-if="capital" :amount="capital.value" :currency="currency" :decimals="0" />
          <template v-else>—</template>
        </p>
        <p v-if="change !== null" class="flex min-w-0 items-baseline gap-1 text-sm font-medium">
          <Money :amount="change" :currency="currency" :decimals="0" colored />
          <span class="truncate" :class="change >= 0 ? 'text-success' : 'text-destructive'">{{ t('homeScreen.summary.perMonth') }}</span>
        </p>
      </div>
    </HomeTile>
    <HomeTile :to="nextTo" class="p-5" :class="simple && 'col-span-2 @4xl:col-span-1'" data-home-tile="next">
      <div class="grid gap-0.5">
        <p class="text-sm text-muted-foreground">{{ t('homeScreen.summary.next') }}</p>
        <p class="figure">
          <template v-if="next && next.amount !== null">≈ <Money :amount="next.amount" :currency="next.currency ?? undefined" :decimals="0" /></template>
          <template v-else-if="next">—</template>
          <template v-else>{{ t('homeScreen.summary.none') }}</template>
        </p>
        <p class="truncate text-sm font-medium" :class="next?.overdue ? 'text-destructive' : 'text-muted-foreground'" data-home-next-line>
          <template v-if="next">{{ next.title }} · {{ t(next.overdue ? 'homeScreen.summary.overdue' : 'homeScreen.summary.until', { date: formatDayMonth(next.date) }) }}</template>
          <template v-else>{{ t('homeScreen.summary.noPayments') }}</template>
        </p>
      </div>
    </HomeTile>
    <HomeTile v-if="advanced" :to="paceTo" class="p-5" data-home-tile="low">
      <div class="grid gap-0.5">
        <p class="text-sm text-muted-foreground">{{ t('homeScreen.summary.low') }}</p>
        <p class="figure">
          <Money v-if="low" :amount="low.balance" :currency="currency" :decimals="0" />
          <template v-else>{{ t('homeScreen.summary.none') }}</template>
        </p>
        <template v-if="under && floor !== null">
          <p class="truncate text-sm font-medium text-destructive">
            <i18n-t keypath="homeScreen.summary.below">
              <template #floor><Money :amount="floor" :currency="currency" :decimals="0" /></template>
            </i18n-t>
          </p>
          <p class="truncate text-sm font-medium text-muted-foreground">{{ formatDayMonthRange(under, locale) }}</p>
        </template>
        <p v-else-if="low" :class="['truncate text-sm font-medium', lowBelowZero ? 'text-destructive' : 'text-muted-foreground']">
          {{ formatDayMonth(low.date) }}
        </p>
      </div>
    </HomeTile>
    <Skeleton v-else-if="!areas.known.value" class="min-h-24 rounded-xl" data-home-tile-pending />
  </div>
</template>
