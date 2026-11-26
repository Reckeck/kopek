<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'

import type { HomeData } from '../model/use-home'

/** The four tiles over the columns (board 459404): left today, capital, next payment, the month's low point. */
const props = defineProps<{ home: HomeData }>()
const { t } = useI18n()

const daily = computed(() => props.home.daily.data.value)
const capital = computed(() => props.home.capital.value)
const change = computed(() => {
  const value = capital.value
  if (!value?.base) return null
  return Number(value.value) - Number(value.base)
})
const currency = computed(() => props.home.summary.data.value?.currency)
const next = computed(() => props.home.nextPayment.value)
const low = computed(() => props.home.forecast.value?.min ?? null)
const lowBelowZero = computed(() => (low.value?.balance ?? 0) < 0)
</script>

<template>
  <div class="grid grid-cols-2 gap-3 lg:grid-cols-4" data-tour="home-figures">
    <Card class="grid gap-1 border-transparent bg-success-soft p-4" data-home-tile="today">
      <p class="text-sm text-muted-foreground">{{ t('home.figures.leftToday') }}</p>
      <p class="text-2xl font-semibold tabular-nums">
        <Money v-if="daily" :amount="daily.left_today" :currency="daily.currency" :decimals="0" />
        <template v-else>—</template>
      </p>
      <p v-if="daily" class="truncate text-sm text-muted-foreground">
        {{ t('homeScreen.summary.pace') }} ·
        <Money :amount="daily.per_day" :currency="daily.currency" :decimals="0" />
        {{ t('homeScreen.summary.perDay') }}
      </p>
    </Card>
    <Card class="grid gap-1 p-4" data-home-tile="capital">
      <p class="text-sm text-muted-foreground">{{ t('home.figures.capital') }}</p>
      <p class="text-2xl font-semibold tabular-nums">
        <Money v-if="capital" :amount="capital.value" :currency="currency" :decimals="0" />
        <template v-else>—</template>
      </p>
      <p v-if="change !== null" class="truncate text-sm">
        <Money :amount="change" :currency="currency" :decimals="0" colored />
        <span :class="change >= 0 ? 'text-success' : 'text-destructive'"> {{ t('homeScreen.summary.perMonth') }}</span>
      </p>
    </Card>
    <Card class="grid gap-1 p-4" data-home-tile="next">
      <p class="text-sm text-muted-foreground">{{ t('homeScreen.summary.next') }}</p>
      <p class="text-2xl font-semibold tabular-nums">
        <template v-if="next">≈ <Money :amount="Math.abs(Number(next.amount))" :decimals="0" /></template>
        <template v-else>—</template>
      </p>
      <p class="truncate text-sm text-muted-foreground">
        <template v-if="next">{{ next.title }} · {{ t('homeScreen.summary.until', { date: formatDayMonth(next.date) }) }}</template>
        <template v-else>{{ t('homeScreen.summary.noPayments') }}</template>
      </p>
    </Card>
    <Card class="grid gap-1 p-4" data-home-tile="low">
      <p class="text-sm text-muted-foreground">{{ t('homeScreen.summary.low') }}</p>
      <p class="text-2xl font-semibold tabular-nums">
        <Money v-if="low" :amount="low.balance" :decimals="0" />
        <template v-else>—</template>
      </p>
      <p v-if="low" :class="['truncate text-sm', lowBelowZero ? 'text-destructive' : 'text-muted-foreground']">
        {{ formatDayMonth(low.date) }}
      </p>
    </Card>
  </div>
</template>
