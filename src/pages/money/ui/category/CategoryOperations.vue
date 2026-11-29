<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { TransactionRow } from '@/entities/transaction'
import { useIsPhone } from '@/shared/lib/phone'
import { openTxDetails } from '@/shared/lib/tx-details'
import { txId } from '@/shared/lib/transactions'
import { provideTxContext } from '@/shared/lib/tx-context'
import { txFilterToQuery } from '@/shared/lib/tx-filter'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import type { CategoryView } from '../../model/use-category-view'
import BudgetCardHeader from '../BudgetCardHeader.vue'

/**
 * «Операции» of the category's month (boards 475463, 476072): the latest of them, the place and the day under each —
 * two on a phone, three on a desktop; a row opens its card, «Все 12 ›» the journal filtered to the category and month.
 */
const props = defineProps<{ view: CategoryView }>()
const { t } = useI18n()
const isPhone = useIsPhone()
provideTxContext()

const items = computed(() => props.view.operations.data.value?.items ?? [])
const total = computed(() => props.view.operations.data.value?.total ?? 0)
const shown = computed(() => items.value.slice(0, isPhone.value ? 2 : 3))
const all = computed(() => ({ name: 'transactions', query: txFilterToQuery(props.view.filter.value) }))
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="category-operations" data-category-operations>
    <BudgetCardHeader :title="t('budgetCategory.operations')" :link="t('budgetCategory.all', { count: total })" :to="all" />
    <SectionState
      :loading="props.view.operations.isPending.value"
      :error="props.view.operations.error.value"
      :empty="!items.length"
      :empty-title="t('budgetCategory.noOperations')"
      skeleton="operations"
      :rows="isPhone ? 2 : 3"
      compact
      @retry="props.view.operations.refetch()"
    >
      <div class="divide-y divide-border">
        <TransactionRow
          v-for="tx in shown"
          :key="txId(tx)"
          class="min-w-0 px-4"
          :tx="tx"
          density="compact"
          day-last
          openable
          @open="openTxDetails"
        />
      </div>
    </SectionState>
  </Card>
</template>
