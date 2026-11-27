<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'
import type { UseQueryReturnType } from '@tanstack/vue-query'

import { TransactionRow } from '@/entities/transaction'
import { openTxDetails } from '@/shared/lib/tx-details'
import { txId } from '@/shared/lib/transactions'
import { provideTxContext } from '@/shared/lib/tx-context'
import { storeTxFilter, txFilterToQuery } from '@/shared/lib/tx-filter'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import AccountCardHead from './AccountCardHead.vue'

/**
 * «Операции» of the account (board 386151, Card): its latest operations as the card's short rows (`сегодня · Пятёрочка`),
 * each opens the operation card; «Все» opens the journal on the account — or `allTo` (the balance history's statement).
 */
const props = defineProps<{ storeId: string; query: UseQueryReturnType<TxPage, Error>; allTo?: RouteLocationRaw }>()
const { t } = useI18n()
provideTxContext()

const items = computed(() => props.query.data.value?.items ?? [])
const all = computed(() => props.allTo ?? { name: 'transactions', query: txFilterToQuery(storeTxFilter(props.storeId)) })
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
      <div class="divide-y divide-border">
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
      </div>
    </SectionState>
  </Card>
</template>
