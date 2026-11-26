<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Badge } from '@/shared/ui/badge'
import { Card } from '@/shared/ui/card'
import { Sparkline } from '@/shared/ui/sparkline'

import type { HomeData } from '../model/use-home'

/** The phone's first block (board 460443): what can be spent today, the month's burn-down, the way to the budget. */
const props = defineProps<{ home: HomeData }>()
const { t } = useI18n()

const daily = computed(() => props.home.daily.data.value)
const carry = computed(() => Number(daily.value?.carry ?? 0))
const onPace = computed(() => Number(daily.value?.left_today ?? 0) >= 0)
const month = computed(() => props.home.calendar.data.value)
const burn = computed(() => (month.value?.days ?? []).map((day) => day.left ?? 0))
const monthEnd = computed(() => month.value?.days.at(-1)?.date ?? null)
const leftNow = computed(() => month.value?.days.find((day) => day.date === props.home.today)?.left ?? null)
</script>

<template>
  <Card class="grid gap-2 border-transparent bg-success-soft p-4" data-tour="home-figures" data-home-hero>
    <div class="flex items-center justify-between gap-2">
      <p class="text-sm text-muted-foreground">{{ t('home.figures.leftToday') }}</p>
      <Badge :variant="onPace ? 'success' : 'warning'">{{ t(onPace ? 'homeScreen.summary.onPace' : 'homeScreen.summary.offPace') }}</Badge>
    </div>
    <p class="text-3xl font-semibold tabular-nums">
      <Money v-if="daily" :amount="daily.left_today" :currency="daily.currency" :decimals="0" />
      <template v-else>—</template>
    </p>
    <p v-if="daily" class="text-sm text-muted-foreground">
      <Money :amount="daily.per_day" :currency="daily.currency" :decimals="0" /> {{ t('homeScreen.summary.perDay') }}
      <template v-if="carry > 0">
        + <Money :amount="carry" :currency="daily.currency" :decimals="0" /> {{ t('homeScreen.summary.carryPlus') }}
      </template>
      <template v-else-if="carry < 0">
        − <Money :amount="-carry" :currency="daily.currency" :decimals="0" /> {{ t('homeScreen.summary.carryMinus') }}
      </template>
    </p>
    <Sparkline v-if="burn.length > 1" class="h-12 w-full" :values="burn" area :label="t('homeScreen.hero.burn')" />
    <div class="flex items-center justify-between gap-2 text-sm">
      <span v-if="leftNow !== null && monthEnd" class="min-w-0 truncate text-muted-foreground">
        {{ t('homeScreen.hero.left') }} <Money :amount="leftNow" :currency="month?.currency" :decimals="0" />
        {{ t('homeScreen.hero.until', { date: formatDayMonth(monthEnd) }) }}
      </span>
      <RouterLink :to="{ name: 'money-month' }" class="ml-auto flex shrink-0 items-center gap-0.5 font-medium text-muted-foreground touch-min">
        {{ t('homeScreen.links.budget') }}<ChevronRight class="size-4" />
      </RouterLink>
    </div>
  </Card>
</template>
