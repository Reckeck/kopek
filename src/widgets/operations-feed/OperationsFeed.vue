<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { Search } from 'lucide-vue-next'

import { TransactionRow } from '@/entities/transaction'
import { txId } from '@/shared/lib/transactions'
import { provideTxContext } from '@/shared/lib/tx-context'
import { txFilterToQuery } from '@/shared/lib/tx-filter'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { Scroller } from '@/shared/ui/scroller'
import { SectionState } from '@/shared/ui/section-state'

import { emptyFeedUser, feedUserCount, offeredFilters } from './lib/feed-filter'
import { openFeedCard } from './model/open-card'
import { useOperationsFeed } from './model/use-operations-feed'
import { FEED_PAD, FEED_SCROLL_FROM } from './operations-feed.constants'
import type { OperationsFeedProps } from './operations-feed.types'
import FeedFilters from './ui/FeedFilters.vue'
import FeedHead from './ui/FeedHead.vue'
import FeedMore from './ui/FeedMore.vue'

/**
 * The one list of operations every page embeds (budget rework, W1). The host fixes the scope (`locked`: an account, a
 * category and its month, a person, a day), the user may narrow it further with the chips the host offers. The list
 * grows in place («Показать ещё»), past a screenful it scrolls inside the card; a row opens the operation card in
 * the host page's detail panel (a sheet on a phone) and ‹ › step through the feed's rows. Nothing here leaves the
 * page: the journal is one quiet item under «⋯».
 */
const props = withDefaults(defineProps<OperationsFeedProps>(), {
  locked: () => ({}),
  filters: () => [],
  rows: 5,
  items: undefined,
  pending: false,
  storeId: undefined,
  density: 'compact',
  dated: true,
  dayLast: false,
  counted: false,
  emptyTitle: undefined,
  bare: false,
  pad: 'card',
  marks: undefined,
  journal: true,
})
defineSlots<{ aside?(): unknown }>()
const { t } = useI18n()
const router = useRouter()
const idPrefix = useId()
provideTxContext()

const feed = useOperationsFeed({ scope: () => props.locked, rows: () => props.rows, items: () => props.items })
const offered = computed(() => (props.items ? [] : offeredFilters(props.locked, props.filters)))
const filtersOpen = ref(false)
const narrowed = computed(() => feedUserCount(feed.user.value))
const pad = computed(() => FEED_PAD[props.pad])
const rows = feed.shown

function toJournal() {
  void router.push({ name: 'money-operations', query: txFilterToQuery(feed.filter.value) })
}
</script>

<template>
  <component :is="props.bare ? 'section' : Card" :flush="props.bare ? undefined : true" :class="['min-w-0', !props.bare && 'overflow-hidden']" data-operations-feed>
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
      :rows="Math.min(props.rows, 4)"
      compact
      @retry="feed.retry"
    >
      <template v-if="narrowed" #empty>
        <Button variant="outline" class="touch-min" data-feed-reset @click="feed.user.value = emptyFeedUser()">{{ t('period.reset') }}</Button>
      </template>
      <!-- The scrollbar's room is kept only once the rows scroll: a short feed's rows reach the card's edge. -->
      <Scroller
        :gutter="rows.length > FEED_SCROLL_FROM"
        :class="['divide-y divide-border', rows.length > FEED_SCROLL_FROM && 'max-h-[60dvh] overscroll-contain']"
        data-feed-rows
      >
        <TransactionRow
          v-for="tx in rows"
          :key="txId(tx)"
          :class="['min-w-0', pad]"
          :tx="tx"
          :store-id="props.storeId"
          :density="props.density"
          :dated="props.dated"
          :day-last="props.dayLast"
          :mark="props.marks?.[txId(tx)]"
          openable
          data-feed-row
          @open="openFeedCard(router, $event, rows)"
        />
      </Scroller>
      <FeedMore v-if="feed.next.value > 0" :next="feed.next.value" :shown="rows.length" :total="feed.total.value" :loading="feed.loadingMore.value" @more="feed.more" />
    </SectionState>
  </component>
</template>
