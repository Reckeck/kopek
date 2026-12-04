<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { type RouteLocationRaw, RouterLink } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'
import type { UseQueryReturnType } from '@tanstack/vue-query'

import { TransactionRow } from '@/entities/transaction'
import { openTxDetails } from '@/shared/lib/tx-details'
import { txId } from '@/shared/lib/transactions'
import { provideTxContext } from '@/shared/lib/tx-context'
import { accountTxFilter, txFilterToQuery } from '@/shared/lib/tx-filter'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'
import { interactiveVariants } from '@/shared/ui/interactive'

import AccountCardHead from './AccountCardHead.vue'
import { Scroller } from '@/shared/ui/scroller'

/**
 * «Операции» of the account (board 386151, Card): its latest operations as the card's short rows (`сегодня · Пятёрочка`),
 * each opens the operation card; «Все» opens the journal on the account — or `allTo` (the balance history's statement).
 */
const props = defineProps<{ storeId: string; query: UseQueryReturnType<TxPage, Error>; property?: boolean; allTo?: RouteLocationRaw }>()
const { t } = useI18n()
provideTxContext()

/**
 * At most 100 rows (owner, 29.11): a month of a busy account was 500 rows long and pushed the rest of the page out of
 * reach. Past a screenful the rows scroll inside the card; past 100 the last line says how many there are and «Все ›»
 * opens the rest in the journal.
 */
const MAX_ROWS = 100
const SCROLL_FROM = 10
const items = computed(() => (props.query.data.value?.items ?? []).slice(0, MAX_ROWS))
const total = computed(() => props.query.data.value?.total ?? 0)
const all = computed(() => props.allTo ?? { name: 'transactions', query: txFilterToQuery(accountTxFilter(props.storeId, props.property ?? false)) })
</script>

<template>
  <Card flush class="overflow-hidden" data-account-card="operations">
    <AccountCardHead :title="t('accountScreen.operations.title')" :link="t('accountScreen.operations.all')" :to="all" />
    <SectionState
      :loading="props.query.isPending.value"
      :error="props.query.error.value"
      :empty="!items.length"
      :empty-title="t('accountScreen.operations.empty')"
      :rows="4"
      @retry="props.query.refetch()"
    >
      <Scroller
        :class="['divide-y divide-border', items.length > SCROLL_FROM && 'max-h-[60dvh] overscroll-contain']"
        data-account-operations-rows
      >
        <TransactionRow
          v-for="tx in items"
          :key="txId(tx)"
          class="min-w-0 px-4"
          :tx="tx"
          :store-id="props.storeId"
          density="compact"
          openable
          @open="openTxDetails"
        />
      </Scroller>
      <RouterLink
        v-if="total > items.length"
        :to="all"
        class="flex min-h-11 items-center justify-between gap-3 border-t border-border px-4 text-sm text-muted-foreground" :class="interactiveVariants({ kind: 'row' })"
        data-account-operations-more
      >
        <span>{{ t('accountScreen.operations.shown', { shown: items.length, total }) }}</span>
        <span class="inline-flex items-center gap-0.5 font-medium">{{ t('accountScreen.operations.all') }}<ChevronRight class="size-4" /></span>
      </RouterLink>
    </SectionState>
  </Card>
</template>
