<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { dayHeading } from '@/entities/transaction'
import { formatMonthKey } from '@/shared/lib/format'

import type { FeedTotal } from '../lib/feed-days'

/**
 * A day of the feed: «Сегодня, 7 декабря» and what the day came to in the base currency (in minus out, moves between
 * own accounts left out). `month`: the header of a month in a feed that spans several. The sum's place is kept while
 * the rate is on its way or the day is not loaded to its end, so the header never changes height.
 */
const props = defineProps<{ date: string; total: FeedTotal | null; currency: string | null; month?: boolean }>()
const { t } = useI18n()

const label = computed(() => {
  if (!props.month) return dayHeading(props.date, { today: t('ui.today'), yesterday: t('ui.yesterday') })
  const name = formatMonthKey(props.date, { month: 'long', year: 'numeric' })
  return name.charAt(0).toUpperCase() + name.slice(1)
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
      class="shrink-0 tabular-nums"
      :title="t(props.total.partial ? 'operationsFeed.totalPartial' : props.month ? 'operationsFeed.monthTotal' : 'operationsFeed.dayTotal')"
      data-feed-total
    >
      <Money :amount="props.total.amount" :currency="props.currency" :decimals="0" signed :convert="false" /><template v-if="props.total.partial">*</template>
    </span>
  </div>
</template>
