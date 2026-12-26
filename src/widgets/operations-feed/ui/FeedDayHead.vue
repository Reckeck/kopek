<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money, MoneySums } from '@/entities/currency'
import { dayHeading } from '@/entities/transaction'
import { formatMoney, formatMonthKey } from '@/shared/lib/format'

import { type FeedTotal, totalSums } from '../lib/feed-days'

/**
 * A day of the feed: «Сегодня, 7 декабря» and what the day came to (in minus out, moves between own accounts left
 * out): in the base currency, or — when the day moved money in other currencies too — one sum per currency in its own
 * units, the base currency first; past two of them «+N» and the title names all. `month`: the header of a month in a feed that spans several. The sum's place is kept while
 * the rate is on its way or the day is not loaded to its end, so the header never changes height.
 */
const props = defineProps<{ date: string; total: FeedTotal | null; currency: string | null; month?: boolean }>()
const { t } = useI18n()

const label = computed(() => {
  if (!props.month) return dayHeading(props.date, { today: t('ui.today'), yesterday: t('ui.yesterday') })
  const name = formatMonthKey(props.date, { month: 'long', year: 'numeric' })
  return name.charAt(0).toUpperCase() + name.slice(1)
})

const sums = computed(() => (props.total && props.currency ? totalSums(props.total, props.currency) : null))
const totalTitle = computed(() => {
  if (props.total?.partial && !sums.value) return t('operationsFeed.totalPartial')
  if (sums.value) {
    const all = sums.value.map((sum) => formatMoney(sum.amount, { currency: sum.currency, decimals: 0, signed: true }))
    return `${t(props.month ? 'operationsFeed.monthTotalCurrencies' : 'operationsFeed.dayTotalCurrencies')}: ${all.join(' · ')}`
  }
  return t(props.month ? 'operationsFeed.monthTotal' : 'operationsFeed.dayTotal')
})
</script>

<template>
  <div
    :class="['flex h-8 items-center justify-between gap-3 text-xs', props.month ? 'bg-muted/50 font-medium text-foreground' : 'text-muted-foreground']"
    :data-feed-month="props.month ? props.date : undefined"
    :data-feed-day="props.month ? undefined : props.date"
  >
    <span class="min-w-0 truncate">{{ label }}</span>
    <span
      v-if="props.total && props.currency"
      class="flex shrink-0 items-baseline gap-1.5 whitespace-nowrap tabular-nums"
      :title="totalTitle"
      data-feed-total
    >
      <MoneySums v-if="sums" :sums="sums" />
      <template v-else>
        <Money :amount="props.total.amount" :currency="props.currency" :decimals="0" signed tiny :convert="false" /><template v-if="props.total.partial">*</template>
      </template>
    </span>
  </div>
</template>
