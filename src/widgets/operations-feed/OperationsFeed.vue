<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { Search } from 'lucide-vue-next'

import { PurchaseRow } from '@/entities/crypto-tx'
import { TransactionRow } from '@/entities/transaction'
import { Skeleton } from '@/shared/ui/skeleton'
import { useCryptoOpOpen } from '@/shared/lib/crypto-op-card'
import { provideTxContext } from '@/shared/lib/tx-context'
import { txFilterToQuery } from '@/shared/lib/tx-filter'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Scroller } from '@/shared/ui/scroller'
import { SectionState } from '@/shared/ui/section-state'

import { emptyFeedUser, feedUserCount, offeredFilters } from './lib/feed-filter'
import { openFeedCard, openFeedPurchase } from './model/open-card'
import { useFeedDays } from './model/use-feed-days'
import { useOperationsFeed } from './model/use-operations-feed'
import { FEED_PAD, FEED_SCROLL_FROM } from './operations-feed.constants'
import type { OperationsFeedProps } from './operations-feed.types'
import FeedFilters from './ui/FeedFilters.vue'
import FeedDayHead from './ui/FeedDayHead.vue'
import FeedHead from './ui/FeedHead.vue'
import FeedMore from './ui/FeedMore.vue'

/**
 * The one list of operations every page embeds (budget rework, W1). The host fixes the scope (`locked`: an account, a
 * category and its month, a person, a day), the user may narrow it further with the chips the host offers. The list
 * grows in place («Показать ещё»), past a screenful it scrolls inside the card; a row opens the operation card in
 * the host page's detail panel (a sheet on a phone) and ‹ › step through the feed's rows. The rows stand under their
 * days, each with the day's total (W1b); a feed that spans months names each month and its total. Under a figure that counts
 * card purchases (`purchases`) they stand among the rows and open the card of their operation in the same place. Nothing here
 * leaves the page: the journal is one quiet item under «⋯».
 */
const props = withDefaults(defineProps<OperationsFeedProps>(), {
  locked: () => ({}),
  filters: () => [],
  rows: 5,
  items: undefined,
  purchases: false,
  purchaseItems: () => [],
  pending: false,
  storeId: undefined,
  density: 'compact',
  totals: true,
  dated: true,
  dayLast: false,
  counted: false,
  emptyTitle: undefined,
  bare: false,
  fill: false,
  pad: 'card',
  marks: undefined,
  journal: true,
})
defineSlots<{ aside?(): unknown }>()
const { t } = useI18n()
const router = useRouter()
const idPrefix = useId()
const context = provideTxContext()

const purchaseCard = useCryptoOpOpen()
const feed = useOperationsFeed({
  scope: () => props.locked,
  rows: () => props.rows,
  items: () => props.items,
  purchases: () => props.purchases,
  purchaseItems: () => props.purchaseItems,
})
const offered = computed(() => (props.items ? [] : offeredFilters(props.locked, props.filters)))
const filtersOpen = ref(false)
const narrowed = computed(() => feedUserCount(feed.user.value))
const pad = computed(() => FEED_PAD[props.pad])
const rows = feed.shown
const skeletonRows = computed(() => Math.min(props.rows, 4))
const days = useFeedDays({
  on: () => props.totals,
  loaded: feed.loaded,
  shown: () => rows.value.length,
  total: feed.total,
  storeId: () => props.storeId ?? null,
  rootOf: context.rootOf,
})
/** Under day headers a row does not repeat its day; a one-day feed is one group without a header. */
const grouped = computed(() => days.list.value !== null)
const groups = computed(() =>
  (days.list.value ?? [{ date: '', rows: rows.value, total: null, month: null }]).map((day) => ({
    ...day,
    rows: day.rows.map((entry) => ({ entry, id: entry.id, mark: props.marks?.[entry.id] })),
  })),
)
/** ‹ › of a journal operation's card step through the journal's rows, the ones loaded after it opened too. */
const journalRows = computed(() => rows.value.flatMap((entry) => (entry.kind === 'tx' ? [entry.tx] : [])))
const readJournalRows = () => journalRows.value

function toJournal() {
  void router.push({ name: 'money-operations', query: txFilterToQuery(feed.filter.value) })
}
</script>

<template>
  <component
    :is="props.bare ? 'section' : Card"
    :flush="props.bare ? undefined : true"
    :class="['min-w-0', !props.bare && 'overflow-hidden', props.fill && 'flex min-h-0 flex-1 flex-col']"
    data-operations-feed
  >
    <FeedHead
      v-model:open="filtersOpen"
      :title="props.title"
      :count="props.counted ? feed.total.value : null"
      :filterable="offered.length > 0"
      :active="narrowed"
      :journal="props.journal"
      :pad="pad"
      @journal="toJournal"
    >
      <template v-if="$slots.aside" #aside><slot name="aside" /></template>
    </FeedHead>
    <FeedFilters v-if="filtersOpen && offered.length" v-model="feed.user.value" :class="pad" :locked="props.locked" :offered="offered" :id-prefix="idPrefix" />
    <SectionState
      :loading="feed.pending.value || props.pending"
      :error="feed.error.value"
      :empty="!rows.length"
      :empty-title="narrowed ? t('filter.empty') : (props.emptyTitle ?? t('tx.empty'))"
      :empty-icon="narrowed ? Search : undefined"
      skeleton="operations"
      :rows="skeletonRows"
      compact
      @retry="feed.retry"
    >
      <!-- As tall as what replaces it: a day header, then the rows. -->
      <template v-if="props.totals" #loading>
        <div class="flex flex-col gap-2">
          <Skeleton class="h-8 w-full" />
          <Skeleton v-for="row in skeletonRows" :key="row" class="h-16 w-full md:h-13" />
        </div>
      </template>
      <template v-if="narrowed" #empty>
        <Button variant="outline" class="touch-min" data-feed-reset @click="feed.user.value = emptyFeedUser()">{{ t('period.reset') }}</Button>
      </template>
      <!-- The scrollbar's room is kept only once the rows scroll: a short feed's rows reach the card's edge. -->
      <Scroller
        :gutter="props.fill || rows.length > FEED_SCROLL_FROM"
        :class="['divide-y divide-border', props.fill ? 'min-h-0 flex-1 overscroll-contain' : rows.length > FEED_SCROLL_FROM && 'max-h-[60dvh] overscroll-contain']"
        data-feed-rows
      >
        <template v-for="day in groups" :key="day.date">
          <FeedDayHead v-if="day.month" :class="pad" month :date="day.month.key" :total="day.month.total" :currency="days.currency.value" />
          <FeedDayHead v-if="grouped" :class="pad" :date="day.date" :total="day.total" :currency="days.currency.value" />
          <template v-for="row in day.rows" :key="row.id">
            <TransactionRow
              v-if="row.entry.kind === 'tx'"
              :class="['min-w-0', pad]"
              :tx="row.entry.tx"
              :store-id="props.storeId"
              :density="props.density"
              :dated="!grouped && props.dated"
              :day-last="!grouped && props.dayLast"
              :mark="row.mark"
              openable
              data-feed-row
              @open="openFeedCard(router, $event, readJournalRows)"
            />
            <PurchaseRow
              v-else
              :class="['min-w-0', pad]"
              :purchase="row.entry.purchase"
              :density="props.density"
              :dated="!grouped && props.dated"
              :day-last="!grouped && props.dayLast"
              :current="purchaseCard.openId.value === row.id"
              data-feed-row
              @open="openFeedPurchase(purchaseCard.open, $event)"
            />
          </template>
        </template>
      </Scroller>
      <FeedMore v-if="feed.next.value > 0" :next="feed.next.value" :shown="rows.length" :total="feed.total.value" :loading="feed.loadingMore.value" @more="feed.more" />
    </SectionState>
  </component>
</template>
